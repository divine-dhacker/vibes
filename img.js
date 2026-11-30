// Vercel serverless function  →  /api/img?r=<roomId>&m=<messageId>
// Serves a chat photo so it can be shown inside a push notification.
// (Notification images must be a URL; photos in the app are stored inline in Firestore.)
const admin=require('firebase-admin');
if(!admin.apps.length)admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore(),AID='ghostroom-v4-influence',BASE=`artifacts/${AID}/public/data`;
const ID=/^[A-Za-z0-9_-]{4,64}$/;
module.exports=async(req,res)=>{
  try{
    const{r,m}=req.query||{};
    if(!ID.test(r||'')||!ID.test(m||''))return res.status(400).end();
    const s=await db.doc(`${BASE}/rooms/${r}/messages/${m}`).get();
    const d=s.exists?s.data():null;
    // ghost messages and burned messages are never exposed
    if(!d||d.type!=='image'||d.isGhost||d.status==='burned'||typeof d.imageData!=='string')return res.status(404).end();
    const mt=/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(d.imageData);
    if(!mt)return res.status(404).end();
    res.setHeader('Content-Type',mt[1]);
    res.setHeader('Cache-Control','public, max-age=600');
    res.setHeader('X-Content-Type-Options','nosniff');
    return res.status(200).send(Buffer.from(mt[2],'base64'));
  }catch(e){console.error(e);return res.status(500).end();}
};
