importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js');
// appId MUST be the Web App ID from Firebase console > Project settings > Your apps (format 1:123:web:abc). Same value as index.html.
firebase.initializeApp({apiKey:"AIzaSyCEUDD0iB4iGFSDoC0a3wCXF8PT098Su3w",authDomain:"anonymous-messaging-f93c0.firebaseapp.com",projectId:"anonymous-messaging-f93c0",storageBucket:"anonymous-messaging-f93c0.firebasestorage.app",messagingSenderId:"990716606250",appId:"1:990716606250:web:a82a15347cc5980aa01053"});
const messaging=firebase.messaging();
// The server sends data-only messages, so this is the single place a notification is shown.
messaging.onBackgroundMessage(p=>{
  const d=p.data||{};
  return self.registration.showNotification(d.title||'Message Incognito',{body:d.body||'New message',tag:d.roomId||'msg',renotify:true,data:{roomId:d.roomId||''}});
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url='/#'+(e.notification.data&&e.notification.data.roomId||'');
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{
    for(const c of l){if('focus' in c){if(c.navigate)c.navigate(url);return c.focus();}}
    return clients.openWindow(url);
  }));
});
