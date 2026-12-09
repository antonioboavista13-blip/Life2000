self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('push',event=>{
 let msg={};try{msg=event.data?.json()||{};}catch{}
 const root=new URL('../',self.registration.scope);
 event.waitUntil(self.registration.showNotification('ZERO · Utilizadores',{
  body:msg.body||'Tens um novo pedido de acesso à ZERO.',
  tag:'zero-access-request',
  icon:new URL('icon.PNG',root).href
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL('../?utilizadores=1',self.registration.scope).href;
 event.waitUntil((async()=>{
  for(const client of await clients.matchAll({type:'window',includeUncontrolled:true})){
   const current=new URL(client.url),dest=new URL(target);
   if(current.origin===dest.origin&&current.pathname===dest.pathname){
    if(await client.navigate(target)){await client.focus();return;}
   }
  }
  await clients.openWindow(target);
 })());
});
