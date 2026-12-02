// Shared helpers for the serverless functions (files starting with _ are not exposed as routes).
const admin=require('firebase-admin');
if(!admin.apps.length)admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore(),AID='ghostroom-v4-influence',BASE=`artifacts/${AID}/public/data`;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const UN=/^[a-z0-9][a-z0-9_.]{1,18}[a-z0-9]$/;
async function profileByUsername(name){
  name=String(name||'').toLowerCase();
  if(!UN.test(name))return null;
  const u=await db.doc(`${BASE}/usernames/${name}`).get();
  if(!u.exists)return null;
  const p=await db.doc(`${BASE}/profiles/${u.get('uid')}`).get();
  return p.exists?p.data():null;
}
module.exports={admin,db,AID,BASE,esc,profileByUsername,UN};
