// /api/cleanup — daily clean-up so the database never fills with dead rooms (this is what keeps things fast as
// the number of users grows). Deletes rooms (and their messages) whose lifetime ended more than an hour ago,
// plus old link requests. Runs from vercel.json "crons". Safe to run more often if your plan allows it.
const {db,BASE}=require('./_lib');
module.exports=async(req,res)=>{
  if(process.env.CRON_SECRET&&req.headers.authorization!==`Bearer ${process.env.CRON_SECRET}`)return res.status(401).end();
  const now=Date.now();let rooms=0,reqs=0;
  try{
    const snap=await db.collection(`${BASE}/rooms`).where('expiresAt','<',now-3600000).limit(200).get();
    for(const d of snap.docs){await db.recursiveDelete(d.ref);rooms++;}
    const rq=await db.collection('connectionRequests').where('createdAt','<',now-7*86400000).limit(300).get();
    const b=db.batch();rq.docs.forEach(d=>{b.delete(d.ref);reqs++;});if(reqs)await b.commit();
    return res.json({rooms,requests:reqs,more:snap.size===200});
  }catch(e){console.error(e);return res.status(500).json({error:e.code||'error'});}
};
