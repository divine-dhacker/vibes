// /u/<username>  →  rewritten to /api/u?name=<username>   (see vercel.json)
// Gives WhatsApp / Instagram / Snapchat / iMessage a proper link preview (name + photo), then sends the
// person into the app on the right page.
const {esc,profileByUsername,UN}=require('./_lib');
module.exports=async(req,res)=>{
  const name=String((req.query&&req.query.name)||'').toLowerCase();
  let p=null;
  try{p=await profileByUsername(name);}catch(e){console.error(e);}
  const host=req.headers['x-forwarded-host']||req.headers.host;
  const base=`https://${host}`;
  const valid=UN.test(name);
  const title=p?`Message ${p.name} anonymously on MsgIn`:'MsgIn: say anything, anonymously';
  const desc=p?`Say anything. @${p.username} won’t know it’s you. Tap to start talking.`:'Anonymous chats. Share your link, start talking.';
  const image=p&&p.showPhoto!==false?`${base}/api/avatar?u=${encodeURIComponent(name)}`:`${base}/icon-512.png`;
  const url=`${base}/u/${encodeURIComponent(name)}`;
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=3600');
  res.status(200).send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="MsgIn">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:image" content="${esc(image)}">
<meta name="theme-color" content="#050505"><link rel="icon" href="/favicon.ico">
<style>body{margin:0;background:#050505;color:#aaa;font:15px system-ui,sans-serif;display:grid;place-items:center;height:100vh}</style>
<script>location.replace('/#u/${valid?esc(name):''}')</script></head>
<body><noscript><a href="/#u/${valid?esc(name):''}" style="color:#ec4899">Open MsgIn</a></noscript></body></html>`);
};
