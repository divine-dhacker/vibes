importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js');
// appId MUST be the Web App ID from Firebase console > Project settings > Your apps. Same value as index.html.
firebase.initializeApp({apiKey:"AIzaSyCEUDD0iB4iGFSDoC0a3wCXF8PT098Su3w",authDomain:"anonymous-messaging-f93c0.firebaseapp.com",projectId:"anonymous-messaging-f93c0",storageBucket:"anonymous-messaging-f93c0.firebasestorage.app",messagingSenderId:"990716606250",appId:"1:990716606250:web:a82a15347cc5980aa01053"});
const messaging=firebase.messaging();

const ICON='/icon-192.png',BADGE='/badge-72.png';

// Take over immediately so every phone picks up a new version of this file.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Present so Chrome treats the site as installable. It does not touch any request.
self.addEventListener('fetch',()=>{});

// Builds one notification. Several messages from the same room collapse into a single
// notification ("3 new messages") and only the first one in a burst makes noise.
async function show(d){
  d=d||{};
  const tag=d.roomId||'msg';
  const prev=(await self.registration.getNotifications({tag}))[0];
  const pd=(prev&&prev.data)||{};
  const count=prev?(pd.count||1)+1:1;
  const recentlyBuzzed=!!prev&&Date.now()-(pd.ts||0)<25000;
  const quiet=d.silent==='1'||recentlyBuzzed;
  const kind=d.kind||'msg';
  let title=d.title||'Message Incognito';
  let body=d.body||'New message';
  if(count>1&&kind!=='mention')body=count+' new messages · '+body;
  const o={
    body,icon:ICON,badge:BADGE,tag,
    renotify:!quiet,silent:quiet,
    timestamp:Date.now(),
    actions:[{action:'open',title:'Open chat'},{action:'mute',title:'Mute 1h'}],
    data:{roomId:d.roomId||'',count,ts:Date.now(),kind,uid:d.uid||'',sig:d.sig||''}
  };
  if(d.image)o.image=d.image;
  if(!quiet)o.vibrate=[120,60,120]; // never combined with silent (the browser rejects that)
  await self.registration.showNotification(title,o);
  try{
    const all=await self.registration.getNotifications();
    if(self.navigator&&self.navigator.setAppBadge)await self.navigator.setAppBadge(all.length);
  }catch(e){}
}

// The server sends data-only messages, so this is the single place a notification is shown.
messaging.onBackgroundMessage(p=>show(p.data||{}));

// The page can ask for the same notification (used when the site is open but not focused).
self.addEventListener('message',e=>{
  if(e.data&&e.data.type==='show'){e.waitUntil(show(e.data.data));}
});

async function muteRoom(d,minutes){
  try{
    const r=await fetch('/api/notify',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op:'mute',uid:d.uid,sig:d.sig,roomId:d.roomId,minutes})});
    if(!r.ok)throw new Error('mute '+r.status);
    await self.registration.showNotification('Room muted for 1 hour',{body:'You can change this in Notifications inside the app.',icon:ICON,badge:BADGE,tag:'mute-'+d.roomId,silent:true,data:{roomId:d.roomId}});
    await new Promise(r=>setTimeout(r,3500));
    (await self.registration.getNotifications({tag:'mute-'+d.roomId})).forEach(n=>n.close());
  }catch(err){
    await self.registration.showNotification('Could not mute',{body:'Open the app and use Notifications to mute this room.',icon:ICON,badge:BADGE,tag:'mute-fail',silent:true});
  }
}

async function openApp(roomId){
  const url='/'+(roomId?'#'+roomId:'');
  const list=await clients.matchAll({type:'window',includeUncontrolled:true});
  for(const c of list){
    if('focus' in c){
      c.postMessage({type:'open-room',roomId}); // page switches rooms without a reload
      return c.focus();
    }
  }
  return clients.openWindow(url);
}

self.addEventListener('notificationclick',e=>{
  const n=e.notification,d=n.data||{};
  n.close();
  if(e.action==='mute'){e.waitUntil(muteRoom(d,60));return;}
  e.waitUntil((async()=>{
    await openApp(d.roomId||'');
    try{if(self.navigator&&self.navigator.clearAppBadge)await self.navigator.clearAppBadge();}catch(_){}
  })());
});
