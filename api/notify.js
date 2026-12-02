// Vercel serverless function  →  /api/notify
// Env var FIREBASE_SERVICE_ACCOUNT = the service-account JSON (one line).
//
// POST { roomId, title, message, msgId?, kind?, mentions?, excludeToken? }  (Authorization: Bearer <Firebase ID token>)
// POST { op:'test' }                                                         sends a test push to the caller
// POST { op:'mute', uid, sig, roomId, minutes }                              used by the notification's "Mute 1h" button
//
// Built for many users:
//  • people who are looking at the room right now are skipped (one query, not one read per person), so a live
//    conversation does not fire a notification for every line. This is also what keeps Chrome from deciding a site
//    is noisy.
//  • private link chats go straight to the other person, with no search over every subscriber.
//  • group rooms are capped and sent in batches of 500 (the Firebase limit).
const crypto=require('crypto');
const {admin,db,BASE}=require('./_lib');
const SA=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
const TOKENS=`${BASE}/fcmTokens`;
const ID=/^[A-Za-z0-9_-]{4,64}$/;
const ACTIVE_MS=45000,MAX_GROUP=1000;
const sign=uid=>crypto.createHmac('sha256',SA.private_key).update(String(uid)).digest('hex').slice(0,32);
const okSig=(uid,sig)=>{try{const a=Buffer.from(sign(uid)),b=Buffer.from(String(sig));return a.length===b.length&&crypto.timingSafeEqual(a,b);}catch(e){return false;}};
const DEAD=/registration-token-not-registered|invalid-registration-token/;

async function mute(b,res){
  const minutes=Math.max(1,Math.min(1440,parseInt(b.minutes,10)||60));
  if(!ID.test(b.uid||'')||!ID.test(b.roomId||'')||!okSig(b.uid,b.sig))return res.status(403).json({error:'bad signature'});
  await db.doc(`${TOKENS}/${b.uid}`).set({mutes:{[b.roomId]:Date.now()+minutes*60000}},{merge:true});
  return res.json({ok:true,minutes});
}

async function test(me,res){
  const s=await db.doc(`${TOKENS}/${me.uid}`).get();
  const x=s.exists?s.data():null;
  if(!x||!x.token)return res.status(404).json({error:'no-token'});
  try{
    await admin.messaging().send({token:x.token,
      data:{title:'✅ MsgIn alerts are working',body:'Messages will show up here, even with the screen off.',kind:'test',uid:me.uid,sig:sign(me.uid)},
      webpush:{headers:{Urgency:'high',TTL:'300'}}});
    return res.json({sent:1});
  }catch(e){
    if(DEAD.test(e.code||''))return res.status(410).json({error:'stale-token'});
    throw e;
  }
}

async function send(me,b,req,res){
  const{roomId,title,message,excludeToken,msgId}=b;
  if(typeof roomId!=='string'||!ID.test(roomId)||typeof message!=='string')return res.status(400).json({error:'bad request'});
  const[roomSnap,presSnap]=await Promise.all([
    db.doc(`${BASE}/rooms/${roomId}`).get(),
    db.doc(`${BASE}/rooms/${roomId}/presence/${me.uid}`).get()
  ]);
  const room=roomSnap.exists?roomSnap.data():{};
  const isLink=room.kind==='link';
  const member=isLink?(room.ownerId===me.uid||room.guestId===me.uid):presSnap.exists;
  if(!member)return res.status(403).json({error:'not in room'});

  const kind=b.kind==='join'?'join':'msg';
  const mentions=new Set((Array.isArray(b.mentions)?b.mentions:[]).filter(x=>typeof x==='string'&&ID.test(x)).slice(0,10));
  let body=message.slice(0,140),image='';

  // Look at the real message so the client can't smuggle in a link, and so ghost messages stay hidden.
  if(typeof msgId==='string'&&ID.test(msgId)){
    const m=await db.doc(`${BASE}/rooms/${roomId}/messages/${msgId}`).get();
    if(m.exists&&m.get('uid')===me.uid){
      const md=m.data();
      if(md.isGhost){body='👻 Ghost message · open to reveal';}
      else if(md.type==='voice'){body='🎤 Voice message';}
      else if(md.type==='sticker'&&/^https:\/\//.test(md.stickerUrl||'')&&md.stickerUrl.length<1000){image=md.stickerUrl;body='Sent a sticker 🎉';}
      else if(md.type==='image'&&typeof md.imageData==='string'){
        const host=req.headers['x-forwarded-host']||req.headers.host;
        image=`https://${host}/api/img?r=${roomId}&m=${msgId}`;body='📷 Sent a photo';
      }
    }
  }

  // who is looking at this room right now?
  const live=new Set();
  const pq=await db.collection(`${BASE}/rooms/${roomId}/presence`).where('ts','>',Date.now()-ACTIVE_MS).limit(500).get();
  pq.forEach(d=>{if(d.get('vis')!==false)live.add(d.id);});

  // recipients
  let docs;
  if(isLink){
    const other=room.ownerId===me.uid?room.guestId:room.ownerId;
    if(!other||!ID.test(other))return res.json({sent:0});
    const s=await db.doc(`${TOKENS}/${other}`).get();
    docs=s.exists?[s]:[];
  }else{
    const snap=await db.collection(TOKENS).where('rooms','array-contains',roomId).limit(MAX_GROUP).get();
    docs=snap.docs;
  }
  const now=Date.now();
  docs=docs.filter(d=>{
    const x=d.data();
    if(d.id===me.uid||!x.token||x.token===excludeToken)return false;
    const isMention=mentions.has(d.id);
    if(live.has(d.id)&&!isMention)return false;                  // already reading it
    const muted=((x.mutes||{})[roomId]||0)>now;
    return !muted||isMention;
  });
  if(!docs.length)return res.json({sent:0,live:live.size});

  const sender=String(title||'').replace(/\s*👻\s*$/,'').slice(0,60)||'Someone';
  const msgs=docs.map(d=>{
    const x=d.data(),p=x.prefs||{},isMention=mentions.has(d.id);
    const reqForOwner=isLink&&room.status==='pending'&&d.id===room.ownerId;
    const data={
      title:reqForOwner?'👻 New anonymous message':isMention?`${sender} mentioned you 👻`:String(title||'MsgIn').slice(0,80),
      body,roomId,kind:isMention?'mention':kind,uid:d.id,sig:sign(d.id)
    };
    if(p.silent)data.silent='1';
    if(image&&p.images!==false)data.image=image;
    return{token:x.token,data,webpush:{headers:{Urgency:'high',TTL:'3600'}}};
  });

  let ok=0,fail=0;
  for(let i=0;i<msgs.length;i+=500){
    const part=msgs.slice(i,i+500),r=await admin.messaging().sendEach(part);
    ok+=r.successCount;fail+=r.failureCount;
    await Promise.all(r.responses.map((x,j)=>{
      const code=(x.error&&x.error.code)||'';
      if(!x.success&&DEAD.test(code))return docs[i+j].ref.update({token:admin.firestore.FieldValue.delete()}).catch(()=>{});
      if(!x.success)console.warn('push failed:',code);
      return null;
    }));
  }
  return res.json({sent:ok,failed:fail,live:live.size});
}

module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).end();
  const b=req.body||{};
  try{
    if(b.op==='mute')return await mute(b,res);
    const me=await admin.auth().verifyIdToken((req.headers.authorization||'').replace('Bearer ',''));
    if(b.op==='test')return await test(me,res);
    return await send(me,b,req,res);
  }catch(e){console.error(e);res.status(String(e.code).startsWith('auth/')?401:500).json({error:e.code||'error'});}
};
