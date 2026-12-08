self.addEventListener('push',event=>{
 let p={};try{p=event.data?.json()||{}}catch{}
 event.waitUntil(self.registration.showNotification('ZERO · Agenda',{body:p.body||'Recebeste um novo pedido de aula de PT.',tag:'zero-pedido-pt',icon:'./icon.PNG',data:{path:'?agenda=pt'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(clients.openWindow(new URL('?agenda=pt',self.registration.scope).href));
});
