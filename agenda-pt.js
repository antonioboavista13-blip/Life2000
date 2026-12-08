(() => {
 'use strict';
 const site='https://zero-pt-antonio.levelcormorant8.chatgpt.site';
 const tokenKey='zero_pt_agenda_token_v1', noticeKey='zero_pt_push_on';
 const $=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
 const format=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 let rows=[],panel,timer,epoch=0,request=0,idleRequest,reg,key;
 function value(k){try{return localStorage.getItem(k)||''}catch{return ''}}
 function set(k,v){if(v)localStorage.setItem(k,v);else localStorage.removeItem(k)}
 function pendingRows(){const now=Date.now();return rows.filter(r=>r.status==='pending'&&r.starts_at>now)}
 function pendingCount(pending=pendingRows()){return new Set(pending.map(r=>r.monthly_id||r.id)).size}
 function drawBadges(count){
  for(const badge of document.querySelectorAll('.zero-pt-badge')){
   badge.hidden=count===0;
   badge.textContent=count?String(count):'';
   if(count)badge.setAttribute('aria-label',count===1?'1 pedido de PT pendente':count+' pedidos de PT pendentes');
   else badge.removeAttribute('aria-label');
  }
 }
 function asEvent(r){const [date,time]=format.format(new Date(r.starts_at)).split(' ');return {id:'online_pt_'+r.id,onlinePT:true,title:'PT · '+r.name,date,time,on:date,duration:Math.round((r.ends_at-r.starts_at)/60000),category:'PT',detail:r.status==='pending'?'Pedido pendente':'Confirmado online'}}
 async function api(path,body){
  const token=value(tokenKey);
  const headers=body?{'Content-Type':'application/json'}:{};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(site+'/api/agenda/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(9000)});
  const d=await r.json();
  if(!r.ok){const e=new Error(d.error||'Não foi possível concluir.');e.status=r.status;throw e}
  return d;
 }
 function mount(container,renderCalendar,findConflicts) {
  clearInterval(timer);const version=++epoch;
  panel=$('section');panel.className='subpanel';panel.id='zero-pedidos-pt';panel.tabIndex=-1;container.append(panel);
  const box=panel;
  let busy=false;const values=new Map();
  const title=$('h3','Pedidos de PT');const state=$('p');state.setAttribute('role','status');
  const controls=$('div');controls.className='actionbar';
  const list=$('div'),smsArea=$('div');box.append(title,state,smsArea,list,controls);
  function showSMS(draft,heading='SMS pronto para enviar'){
   smsArea.replaceChildren();
   if(!draft||!/^\+?\d{7,15}$/.test(draft.number)||typeof draft.text!=='string')return false;
   const card=$('section');card.className='subpanel zero-pt-sms';
   card.append($('h4',heading),$('p','Para: '+draft.number));
   const preview=$('textarea');preview.value=draft.text;preview.readOnly=true;
   preview.rows=3;preview.setAttribute('aria-label','Mensagem a enviar ao cliente');
   const link=$('a','Abrir nas Mensagens');
   const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
   // iOS uses &body= while some other clients follow the standard ?body=.
   link.href='sms:'+draft.number+(apple?'&body=':'?body=')+encodeURIComponent(draft.text);
   link.className='zero-pt-open-sms';
   card.append(link,preview);
   button('Copiar texto',async()=>{try{await navigator.clipboard.writeText(draft.text);state.textContent='Texto copiado. Podes colá-lo nas Mensagens.'}catch{preview.focus();preview.select();state.textContent='Texto selecionado. Copia-o e cola-o nas Mensagens.'}},card);
   button('Fechar rascunho',()=>smsArea.replaceChildren(),card);
   card.append($('small','Revê a mensagem no iPhone e toca em Enviar. O ZERO não envia nada automaticamente.'));
   smsArea.append(card);
   // iOS opens its composer from the owner's tap, never from an automatic redirect.
   if(box.getClientRects().length){
    link.focus({preventScroll:true});
    card.scrollIntoView({block:'start'});
   }
   return true;
  }
  function button(label,fn,wrap=controls){
   const b=$('button',label);b.type='button';b.className='secondary';
   b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){if(version===epoch)state.textContent=e.message||'Não foi possível concluir.'}finally{b.disabled=false}};
   wrap.append(b);return b;
  }
  function draw(){
   if(version!==epoch||!box.isConnected)return;
   list.replaceChildren();
   const pending=pendingRows();
   const count=pendingCount(pending);
   drawBadges(count);
   if(pending.length&&container.firstElementChild!==box)container.prepend(box);
   title.textContent='Pedidos de PT'+(count?' · '+count+' pendente'+(count===1?'':'s'):'');
   if(!pending.length&&value(tokenKey))list.append($('p','Sem pedidos pendentes.'));
   const groups=new Map();
   for(const r of rows)if(r.status==='pending'&&r.monthly_id){
    if(!groups.has(r.monthly_id))groups.set(r.monthly_id,[]);
    groups.get(r.monthly_id).push(r);
   }
   for(const group of groups.values())if(group.some(r=>r.starts_at>Date.now()))drawMonthly(group);
   for(const r of pending){
    if(r.monthly_id)continue;
    const e=asEvent(r), card=$('div');card.className='subpanel';
    card.append($('b',e.title),$('p',e.date.split('-').reverse().join('/')+' às '+e.time+' · '+e.duration+' min'));
    for(const [label,decision] of [['Aceitar','accept'],['Recusar','refuse']])button(label,async()=>{
     if(busy)return;
     const conflicts=decision==='accept'?findConflicts(e):[];
     const question=decision==='accept'?(conflicts.length?'Já tens um compromisso a esta hora. Confirmar mesmo assim?':'Confirmar esta aula de PT?'):'Recusar este pedido de PT?';
     if(!confirm(question))return;
     busy=true;smsArea.replaceChildren();
     try{
      const result=await api('decide',{id:r.id,decision,prepareSms:true});
      await refresh();
      if(version!==epoch||!box.isConnected||!value(tokenKey))return;
      const drafted=showSMS(result.sms,decision==='accept'?'Aula confirmada · SMS pronto':'Pedido recusado · SMS pronto');
      state.textContent=(decision==='accept'?'Aula confirmada. ':'Pedido recusado. ')+(drafted?'SMS preparado abaixo. Ainda não foi enviado.':'Sem número válido para preparar o SMS.');
     }
     finally{busy=false}
    },card);
    list.append(card);
   }
   renderCalendar();
  }
  function drawMonthly(group){
   const first=group[0], price=first.monthly_price;
   const card=$('div');card.className='subpanel';
   card.append($('b','Pedido mensal · '+first.name),$('p',group.length+' aulas · '+(price?money(price)+' no total':'Preço a combinar')));
   const dates=$('ul');
   for(const r of group){const e=asEvent(r);dates.append($('li',e.date.split('-').reverse().join('/')+' às '+e.time))}
   card.append(dates);
   const amount=$('input');amount.type='number';amount.inputMode='decimal';amount.min='0.01';amount.max='10000';amount.step='0.01';amount.placeholder='Valor total (€)';amount.setAttribute('aria-label','Valor total mensal em euros');amount.value=values.get(first.monthly_id)??(price?String(price/100):'');
   amount.oninput=()=>values.set(first.monthly_id,amount.value);card.append(amount);
   let quoted=price;
   async function monthly(action,extra){
    if(busy)return;
    busy=true;smsArea.replaceChildren();
    try{
     const result=await api('monthly',{id:first.monthly_id,action,...extra});
     if(action==='quote'){quoted=result.price_cents;accept.disabled=false}
     else {values.delete(first.monthly_id);await refresh()}
     if(version!==epoch||!box.isConnected||!value(tokenKey))return;
     const drafted=showSMS(result.sms,action==='quote'?'SMS com o preço pronto':action==='accept'?'Aulas confirmadas · SMS pronto':'Pedido recusado · SMS pronto');
     state.textContent=(action==='quote'?'Preço preparado. O pedido continua pendente.':action==='accept'?'Aulas confirmadas.':'Pedido recusado.')+(drafted?' Revê o SMS antes de enviar.':'');
    }finally{busy=false}
   }
   function money(c){return new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(c/100)}
   button('Preparar SMS com o preço',()=>monthly('quote',{price_cents:Math.round(Number(amount.value)*100)}),card);
   const accept=button('Confirmar aulas',async()=>{
    const conflicts=group.reduce((n,r)=>n+(findConflicts(asEvent(r)).length?1:0),0);
    if(!confirm((conflicts?'Tens compromissos sobrepostos em '+conflicts+' datas. ':'')+'O aluno concordou com o total de '+money(quoted)+'?'))return;
    await monthly('accept',{agreed:true,price_cents:quoted});
   },card);accept.disabled=!price;
   button('Recusar pedido',async()=>{if(confirm('Recusar todas as aulas deste pedido mensal?'))await monthly('refuse')},card);
   list.append(card);
  }
  async function refresh(){
   if(!value(tokenKey)||version!==epoch||!box.isConnected)return;
   const seq=++request, token=value(tokenKey);
   const current=()=>version===epoch&&seq===request&&box.isConnected&&token===value(tokenKey);
   try{const items=await api('requests');if(!current())return;rows=items;state.textContent='';draw()}
   catch(e){if(!current())return;if(e.status===401){rows=[];set(tokenKey,'');set(noticeKey,'');setup();draw()}state.textContent=e.message}
  }
  async function setupPush(versionAtStart){
   if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))return;
   [reg,{publicKey:key}]=await Promise.all([navigator.serviceWorker.register('./zero-pt-sw.js').then(()=>navigator.serviceWorker.ready),api('push-key')]);
   if(version!==epoch||versionAtStart!==version||!box.isConnected||!value(tokenKey))return;
   button('Ativar avisos no iPhone',async()=>{
    if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted')throw Error('Permite os avisos do ZERO para receber notificações.');
    let sub=await reg.pushManager.getSubscription();
    if(!sub){
     const keyBytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
     sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes});
    }
    await api('push',{subscription:sub.toJSON()});
    set(noticeKey,'1');state.textContent='Avisos ligados. Usa «Testar aviso» para confirmares neste iPhone.';
   });
   button('Testar aviso',async()=>{await api('push-test',{});state.textContent='Teste enviado ao dispositivo. Verifica as notificações.'});
  }
  function setup(){
   controls.replaceChildren();smsArea.replaceChildren();
   if(value(tokenKey)){
    button('Atualizar pedidos',refresh);
    button('Desligar',async()=>{if(!confirm('Desligar as Marcações PT deste ZERO?'))return;await api('disconnect',{});++request;set(tokenKey,'');set(noticeKey,'');rows=[];setup();draw();state.textContent='Marcações desligadas.'});
    state.textContent='A carregar pedidos…';
    const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent);
    if(isIOS&&navigator.standalone!==true&&!matchMedia('(display-mode: standalone)').matches) {
     controls.append($('p','Para receber avisos no iPhone, abre o ZERO pelo ícone do ecrã principal.'));
    } else setupPush(version).catch(()=>{});
   }else{
    const guide=$('p','Abre a gestão privada das Marcações PT, gera um código e cola-o aqui. O código dura 10 minutos.');
    const link=$('a','Obter código na gestão privada');link.href=site+'/admin';link.target='_blank';link.rel='noopener';
    const input=$('input');input.placeholder='Código de ligação';input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label','Código de ligação');
    controls.append(guide,link,input);
    button('Ligar Marcações PT',async()=>{const {token}=await api('pair',{code:input.value.trim()});set(tokenKey,token);setup();await refresh()});
   }
  }
  setup();if(pendingRows().length&&value(tokenKey))container.prepend(box);refresh();
  timer=setInterval(()=>{if(!box.isConnected){clearInterval(timer);return}if(!document.hidden&&!busy)refresh()},25000);
 }
 window.zeroPTAgenda={mount,events:()=>rows.filter(r=>r.status==='booked'||(r.status==='pending'&&r.starts_at>Date.now())).map(asEvent)};
 // Keep the Agenda shortcut up to date even on the home screen.
 async function refreshShortcuts(){
  if(document.hidden||panel?.isConnected||idleRequest)return;
  const token=value(tokenKey);
  if(!token){rows=[];drawBadges(0);return}
  const seq=++request;
  const current=()=>seq===request&&!panel?.isConnected&&token===value(tokenKey);
  idleRequest=true;
  try{
   const items=await api('requests');
   if(current()){rows=items;drawBadges(pendingCount())}
  }catch(e){
   if(current()&&e.status===401){rows=[];drawBadges(0)}
   else if(current())drawBadges(pendingCount());
  }finally{idleRequest=false}
 }
 function refreshVisible(){
  if(document.hidden)return;
  if(panel?.isConnected){const b=[...panel.querySelectorAll('button')].find(x=>x.textContent==='Atualizar pedidos');b?.click()}
  else refreshShortcuts();
 }
 window.addEventListener('focus',refreshVisible);
 document.addEventListener('visibilitychange',refreshVisible);
 setInterval(refreshShortcuts,25000);
 function openInbox(){
  show('agenda');
  const box=document.getElementById('zero-pedidos-pt');
  if(!box)return;
  // Keep the target at the top even while the first request list is loading.
  box.parentElement.prepend(box);
  box.focus({preventScroll:true});
  box.scrollIntoView({block:'start'});
 }
 document.getElementById('zero-pt-inbox')?.addEventListener('click',openInbox);
 if(new URLSearchParams(location.search).get('agenda')==='pt')openInbox();
 else refreshShortcuts();
})();
