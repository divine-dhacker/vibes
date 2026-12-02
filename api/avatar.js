// /api/avatar?u=<username> — profile picture as a normal image URL (used for link previews).
const {profileByUsername}=require('./_lib');
module.exports=async(req,res)=>{
  try{
    const p=await profileByUsername(req.query&&req.query.u);
    res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=3600');
    if(p&&p.showPhoto!==false){
      const mt=/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(p.avatarData||'');
      if(mt){res.setHeader('Content-Type',mt[1]);res.setHeader('X-Content-Type-Options','nosniff');return res.status(200).send(Buffer.from(mt[2],'base64'));}
      if(/^https:\/\//.test(p.avatarUrl||''))return res.redirect(302,p.avatarUrl);
    }
    return res.redirect(302,'/icon-512.png');
  }catch(e){console.error(e);return res.redirect(302,'/icon-512.png');}
};
