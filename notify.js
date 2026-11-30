// Vercel-style serverless function. Env var FIREBASE_SERVICE_ACCOUNT = the service-account JSON (one line).
const admin=require('firebase-admin');
if(!admin.apps.length)admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore(),AID='ghostroom-v4-influence',BASE=`artifacts/${AID}/public/data`;
module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).end();
  try{
    const me=await admin.auth().verifyIdToken((req.headers.authorization||'').replace('Bearer ',''));
    const{roomId,title,message,excludeToken}=req.body||{};
    if(typeof roomId!=='string'||typeof message!=='string')return res.status(400).json({error:'bad request'});
    const inRoom=await db.doc(`${BASE}/rooms/${roomId}/presence/${me.uid}`).get();
    if(!inRoom.exists)return res.status(403).json({error:'not in room'});
    const snap=await db.collection(`${BASE}/fcmTokens`).where('rooms','array-contains',roomId).get();
    const docs=snap.docs.filter(d=>d.id!==me.uid&&d.data().token&&d.data().token!==excludeToken);
    if(!docs.length)return res.json({sent:0});
    const r=await admin.messaging().sendEachForMulticast({
      tokens:docs.map(d=>d.data().token),
      data:{title:String(title||'Message Incognito').slice(0,80),body:message.slice(0,140),roomId},
      webpush:{headers:{Urgency:'high',TTL:'3600'}}
    });
    await Promise.all(r.responses.map((x,i)=>!x.success&&/not-registered|invalid-registration|invalid-argument/.test(x.error&&x.error.code||'')?docs[i].ref.update({token:admin.firestore.FieldValue.delete()}):null));
    res.json({sent:r.successCount,failed:r.failureCount});
  }catch(e){console.error(e);res.status(String(e.code).startsWith('auth/')?401:500).json({error:e.code||'error'});}
};
