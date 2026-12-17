'use strict';

const phone = document.getElementById('phone');
const scenario = document.getElementById('scenario');
const live = document.getElementById('announcement');
const titles = {
 G01:'Выбор роли', G02:'Меню родителя',G03:'Меню ребёнка',
 P01:'Главная',P02:'Главная без подписки',P04:'Срок подписки завершён',
 P05:'Личный кабинет',P06:'Дети',P07:'Удалить профиль Артёма?',P08:'Ссылка для ребёнка',P09:'Подписка',
 P10:'Платёжный сервис',P11:'Местоположение детей',P12:'Список задач',P13:'Новая задача',P14:'Редактирование задачи',
 P15:'Отслеживание задач',P16:'Оплата не завершена',P17:'Результат проверки',P18:'Удалить задачу?',
 C01:'Подключение к семье',C02:'Проверь ссылку',C03:'Попроси родителя помочь',C04:'Личный кабинет',
 C05:'Мои задачи',C06:'Экран задачи',C07:'Ждём проверку',C08:'Нужно доделать задачу',C09:'Мои баллы',
 C10:'Улучшение монстра',C11:'Монстр улучшен',C12:'Баллы не потрачены'
};
const dialogHeight={P04:296,P07:368,P18:392,C03:312};
const deleteTaskNotice='Задача исчезнет из обоих списков.\nНачисленные баллы сохранятся.';
const gated=new Set(['P11','P12','P13','P14','P15','P17']);
const parentTabs=new Set(['P01','P02','P05','P06','P08','P09','P11','P12','P13','P14','P15','P16','P17']);
const childTabs=new Set(['C04','C05','C06','C07','C08','C09','C10','C11','C12']);
const taskForms=new Set(['P13','P14']);
const invitePrefix='kidvest.local/join/';
const upgradeCost=60;
const pointPlural=new Intl.PluralRules('ru');

function initial(mode) {
 return {page:'G01',role:null,history:[],overlay:null,dialogOpener:null,menuOrigin:null,subscription:
  ['none','payment-error'].includes(mode)?'none':mode==='expired'?'expired':'active',
  expireOnAccess:mode==='expire-on-access',
  trialPaymentFailure:mode==='payment-error',offlineAt:mode==='offline'?'entry':mode==='offline-save'?'save':null,
  childExists:true,linked:mode==='linked',seq:8,invite:invitePrefix+'ART8',inviteNotice:'',input:'',
  errors:0,points:mode==='low-balance'?40:80,level:1,plan:'month',planOrigin:'P05',selected:1,
  reviewTab:'pending',lastReview:null,lastCredit:null,form:{},busy:false,nextTaskId:3,
  tasks:[
    {id:1,title:'Убрать игрушки',reward:20,due:'Сегодня',status:'open',description:'Сложи игрушки в коробку и убери их с пола.'},
    {id:2,title:'Полить цветок',reward:10,due:'Завтра',status:'open',description:'Полей цветок и поставь лейку на место.'}
  ]};
}

let state;
let session=0;
let bannerTimeout;
const home=()=>state.subscription==='active'?'P01':'P02';
const childHome=()=>state.linked?'C04':'C01';
const task=()=>state.tasks.find(t=>t.id===state.selected);
const activeTasks=()=>state.childExists?state.tasks:[];
const pending=()=>activeTasks().filter(t=>t.status==='pending');
const openTasks=()=>activeTasks().filter(t=>['open','returned'].includes(t.status));
const amount=()=>state.plan==='year'?1490:149;
const period=()=>state.plan==='year'?'1 год':'1 месяц';
const pointAmount=n=>n+' '+({one:'балл',few:'балла',many:'баллов'}[pointPlural.select(n)]||'баллов');

function box(el,x,y,w,h){
 Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
 return el;
}
function element(tag,classes,text){
 const e=document.createElement(tag);
 e.className=classes;
 if(text!==undefined)e.textContent=text;
 return e;
}
function button(root,label,action,x,y,w=342,h=56,kind='hit'){
 const b=box(element('button',kind,label),x,y,w,h);
 b.type='button';b.setAttribute('aria-label',label);b.onclick=action;
 root.append(b);return b;
}
function hit(root,label,action,y,primary=false,x=24,w=342,h=56){
 return button(root,label,action,x,y,w,h,primary?'hit primary':'hit');
}
function control(root,label,action,y,primary=false,x=24,w=342,h=56){
 return button(root,label,action,x,y,w,h,primary?'control primary':'control');
}
function patch(root,text,x,y,w,h,style='',bg){
 const p=box(element('div','patch '+style,text),x,y,w,h);
 if(bg)p.style.background=bg;
 root.append(p);return p;
}
function cover(root,x,y,w,h){return patch(root,'',x,y,w,h);}
function input(root,label,value,change,y,opts={}){
 const e=opts.options?element('select','field'):element('input','field');
 if(opts.options) for(const item of opts.options){const o=document.createElement('option');o.textContent=item;e.append(o);}
 else {
  e.type='text';e.placeholder=opts.placeholder||'';e.readOnly=Boolean(opts.readOnly);
  if(opts.numeric)e.inputMode='numeric';
  if(opts.max)e.maxLength=opts.max;
  e.autocomplete='off';e.spellcheck=false;
  e.autocapitalize='off';
 }
 e.value=value;e.setAttribute('aria-label',label);
 e.disabled=Boolean(opts.disabled);
 if(opts.describedBy)e.setAttribute('aria-describedby',opts.describedBy);
 e.oninput=()=>{
  change(e.value);
  if(opts.error!==true)e.removeAttribute('aria-invalid');
 };
 if(opts.error)e.setAttribute('aria-invalid','true');
 if(opts.enter)e.onkeydown=evt=>{if(evt.key==='Enter')opts.enter();};
 root.append(box(e,24,y,342,56));return e;
}
function announce(message,actions=[],loading=false){
 clearTimeout(bannerTimeout);
 phone.querySelector('.toast')?.remove();
 live.textContent=message;
 const toast=element('div','toast');toast.setAttribute('role','status');
 if(loading)toast.append(element('span','spin'));
 toast.append(document.createTextNode(message));
 for(const [text,action] of actions){const b=element('button','',text);b.onclick=action;toast.append(b);}
 phone.append(toast);
 if(!actions.length&&!loading)bannerTimeout=setTimeout(()=>toast.remove(),2700);
}
function clearNotice(){clearTimeout(bannerTimeout);phone.querySelector('.toast')?.remove();}
function currentControl(){
 const active=document.activeElement;
 if(!phone.contains(active))return null;
 return active.getAttribute('aria-label')||null;
}
function restoreControl(label,fallback=true){
 const area=phone.querySelector('.sheet')||phone.querySelector('.layer:not(.exit)');
 if(!area)return;
 const control=label&&[...area.querySelectorAll('button,input,select')].find(el=>
  el.getAttribute('aria-label')===label&&!el.disabled);
 (control||(fallback&&area.querySelector('h2,button')))?.focus?.({preventScroll:true});
}
function waitFor(message,done,{operation,retry}={}){
 if(state.busy)return;
 state.busy=true;
 const focused=currentControl();
 const layer=phone.querySelector('.layer:not(.exit)');
 if(layer)layer.inert=true;
 phone.setAttribute('aria-busy','true');
 const token=session;
 announce(message,[],true);
 setTimeout(()=>{
  if(token!==session)return;
  state.busy=false;phone.removeAttribute('aria-busy');clearNotice();
  if(layer)layer.inert=false;
  if(operation&&state.offlineAt===operation){
   state.offlineAt=null;
   announce('Не удалось соединиться. Введённые данные сохранены.',[
     ['Повторить',retry||(()=>waitFor(message,done))],
     ['Отмена',()=>{clearNotice();restoreControl(focused);}]
   ]);
   phone.querySelector('.toast button')?.focus({preventScroll:true});
   return;
  }
  restoreControl(focused);
  done();
 },420);
}
function go(page,animation='slide',replace=false){
 if(state.busy)return;
 clearNotice();
 if(gated.has(page)&&state.expireOnAccess){
  state.expireOnAccess=false;
  state.subscription='expired';
 }
 if(gated.has(page)&&state.subscription!=='active'){
  if(state.subscription==='expired'){
   state.page='P02';
   state.history=['G01'];
   return openDialog('P04');
  }
  if(state.page!=='P02')returnTo('P02');
  else render();
  announce('Для этого раздела нужна подписка.');
  return;
 }
 if(childTabs.has(page)&&!state.linked)page='C01';
 if(replace)while(state.history.at(-1)===page)state.history.pop();
 if(page===state.page){state.overlay=null;render();return;}
 // A task form is transient. Closing its menu can still return to it.
 if(!replace&&(!taskForms.has(state.page)||page==='G02'))state.history.push(state.page);
 if(page==='P15')state.reviewTab='pending';
 state.page=page;state.overlay=null;state.dialogOpener=null;render(animation);
}
function returnTo(page){
 const prior=state.history.lastIndexOf(page);
 if(prior>=0)state.history.length=prior;
 go(page,'fade',true);
}
function openDialog(id){
 state.dialogOpener=currentControl();
 state.overlay=id;clearNotice();render();
}
function closeDialog(){
 const opener=state.dialogOpener;
 state.overlay=null;state.dialogOpener=null;render();restoreControl(opener);
}
function roleChoice(){
 state.overlay=null;state.dialogOpener=null;state.role=null;state.menuOrigin=null;state.history=[];state.page='G01';clearNotice();render('fade');
}
function choose(role){
 state.role=role;state.history=['G01'];state.overlay=null;
 waitFor(role==='parent'?'Проверяем подписку…':'Проверяем подключение…',()=>{
  state.page=role==='parent'?home():childHome();
  render('fade');
  if(role==='parent'&&state.subscription==='expired')openDialog('P04');
 },{operation:'entry',retry:()=>choose(role)});
}
function back(){
 if(state.busy)return;
 if(state.overlay){if(state.overlay==='C03')newLinkInput();else closeDialog();return;}
 if(state.page==='G02'||state.page==='G03'){closeMenu();return;}
 if(state.page==='C02'){returnTo('C01');return;}
 if(state.page==='P16'){returnTo('P02');return;}
 if(state.page==='P10'){cancelPayment();return;}
 if(state.page==='P09'){exitPlan();return;}
 if(taskForms.has(state.page)){returnTo('P12');return;}
 while(state.history.at(-1)===state.page)state.history.pop();
 let destination=state.history.pop()||(state.role==='parent'?home():childHome());
 if(destination==='G01'){roleChoice();return;}
 if(['P01','P02'].includes(destination))destination=home();
 go(destination,'fade',true);
}
function menu(){
 if(state.page==='G01'||state.page==='P10'||state.busy)return;
 state.menuOrigin=state.page;
 go(state.role==='parent'?'G02':'G03','fade');
}
function closeMenu(){const origin=state.menuOrigin;state.menuOrigin=null;state.history.pop();go(origin||(state.role==='parent'?home():childHome()),'fade',true);}
function menuGo(id){
 if(id==='G01'){roleChoice();return;}
 state.history.pop();state.page=state.menuOrigin||(state.role==='parent'?home():childHome());state.menuOrigin=null;go(id);
}
function plan(){
 state.planOrigin=state.page;
 state.overlay=null;
 go('P09');
}
function exitPlan(){
 const origin=state.planOrigin;
 returnTo(origin);
}
function payment(){
 waitFor('Подтверждаем тестовый платёж…',()=>{
  if(state.trialPaymentFailure){
   state.trialPaymentFailure=false;
   state.subscription='none';state.history=['G01','P02'];go('P16','fade',true);
  }else{
   state.subscription='active';state.history=['G01'];go('P01','fade',true);
   announce('Тестовый платёж подтверждён. Доступ активен.');
  }
 });
}
function cancelPayment(){returnTo('P09');}
function createInvite(first){
 state.seq+=1;state.invite=invitePrefix+'ART'+state.seq;state.errors=0;
 state.inviteNotice=first?'Приглашение готово к отправке.':'Новая ссылка готова. Предыдущая больше не работает.';
 if(first)go('P08','slide');else {render();live.textContent=state.inviteNotice;}
}
async function copyInvite(){
 const token=session;
 const invite=state.invite;
 const stillCurrent=()=>token===session&&state.page==='P08'&&state.invite===invite;
 try{
  await navigator.clipboard.writeText(invite);
  if(stillCurrent()){
   state.inviteNotice='Ссылка скопирована. Приглашение осталось прежним.';
   render();
   live.textContent=state.inviteNotice;
  }
 }catch{
  if(!stillCurrent())return;
  const field=phone.querySelector('input[readonly]');
  field?.focus();field?.select();announce('Ссылка выделена. Скопируйте её.');
 }
}
function removeProfile(){
 state.childExists=false;state.linked=false;state.invite='';state.inviteNotice='';state.input='';state.errors=0;
 closeDialog();announce('Профиль ребёнка удалён.');
}
function canDeleteTask(){
 return state.role==='parent'&&state.page==='P14'&&
  state.subscription==='active'&&state.childExists&&Boolean(task());
}
function removeTask(){
 if(state.overlay!=='P18'||!canDeleteTask())return;
 state.tasks=state.tasks.filter(item=>item.id!==state.selected);
 state.selected=null;
 state.form={};
 state.history=state.history.filter(page=>!taskForms.has(page));
 returnTo('P12');
 announce('Задача удалена.');
}
function newLinkInput(){
 state.input='';state.errors=0;state.overlay=null;state.dialogOpener=null;
 returnTo('C01');phone.querySelector('input')?.focus({preventScroll:true});
}
function join(){
 const clean=state.input.trim().replace(/^https?:\/\//i,'').replace(/\/$/,'');
 if(!clean){announce('Вставь ссылку от родителя.');phone.querySelector('input')?.focus();return;}
 waitFor('Проверяем ссылку…',()=>{
  if(clean===state.invite){
   state.linked=true;state.childExists=true;state.errors=0;state.history=['G01'];go('C04','fade',true);
  }else{
   state.errors+=1;
   go('C02','fade',state.page==='C02');
   if(state.errors>=3)openDialog('C03');
  }
 });
}
function edit(id){
 const found=state.tasks.find(t=>t.id===id);
 state.selected=id;
 state.form=found?{title:found.title,reward:String(found.reward),due:found.due}:{title:'',reward:'20',due:'Сегодня'};
 go(found?'P14':'P13');
}
function taskEditNotice(selected){
 if(!selected)return 'Задача недоступна.';
 if(selected.status==='pending')return 'Редактирование доступно после возврата на доработку.';
 if(selected.status==='approved')return 'Задача уже подтверждена.';
 return '';
}
function saveTask(){
 const adding=state.page==='P13', selected=task();
 const notice=adding?'':taskEditNotice(selected);
 if(notice){announce(notice);return;}
 const title=state.form.title.trim(), raw=state.form.reward.trim();
 if(!state.childExists){announce('Сначала подключите ребёнка в разделе «Дети».');return;}
 if(!title){announce('Укажите название задачи.');phone.querySelector('[aria-label="Название задачи"]').setAttribute('aria-invalid','true');return;}
 if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>1000){announce('Введите целое число от 1 до 1000.');phone.querySelector('[aria-label="Награда, баллов"]').setAttribute('aria-invalid','true');return;}
 waitFor('Сохраняем задачу…',()=>{
  const values={title,reward:Number(raw),due:state.form.due};
  if(adding)state.tasks.push({...values,id:state.nextTaskId++,status:'open',description:'Выполни задачу и отправь результат родителю.'});
  else Object.assign(selected,values,selected.title===title?{}:{description:'Выполни задачу и отправь результат родителю.'});
  returnTo('P12');announce(adding?'Задача добавлена.':'Изменения сохранены.');
 },{operation:'save',retry:saveTask});
}
function openTask(id){
 state.selected=id;
 if(task().status==='pending'||task().status==='approved'||task().status==='returned')go('C07');
 else go('C06');
}
function sendTask(){
 const selected=task();if(!selected||!['open','returned'].includes(selected.status))return;
 waitFor('Отправляем результат…',()=>{selected.status='pending';go('C07','fade',true);announce('Задача отправлена на проверку.');});
}
function review(decision,selected){
 if(!selected||selected.status!=='pending')return;
 waitFor('Сохраняем решение…',()=>{
  if(selected.status!=='pending')return;
  selected.status=decision;
  state.lastReview=selected;
  if(decision==='approved'){
   state.points+=selected.reward;state.lastCredit=selected.reward;
  }
  go('P17','fade',true);
 });
}
function checkResult(){
 const selected=task();if(!selected)return;
 waitFor('Проверяем ответ…',()=>{
  if(selected.status==='approved'){
   state.lastCredit=selected.reward;
   go('C09','fade',true);
  }
  else if(selected.status==='returned')go('C08','fade',true);
  else announce('Родитель ещё не проверил задачу.');
 });
}
function upgrade(){
 if(state.level>=2){go('C11','fade',true);return;}
 waitFor('Проверяем баланс…',()=>{
  if(state.points<upgradeCost){go('C12','fade',true);return;}
  state.points-=upgradeCost;state.level=2;go('C11','fade',true);
 });
}

function header(root,id){
 if(id==='G01')return;
 hit(root,'Назад',back,35,false,11,58,58);
 if(id==='P10')return;
 if(id==='G02'||id==='G03')hit(root,'Закрыть меню',closeMenu,35,false,321,58,58);
 else hit(root,'Меню',menu,35,false,321,58,58);
}
function tabs(root,id){
 if(parentTabs.has(id)){
  hit(root,'Главная',()=>go(home()),750,false,9,119,60);
  hit(root,'Задачи',()=>go('P12'),750,false,136,119,60);
  hit(root,'Кабинет',()=>go('P05'),750,false,263,119,60);
 }else if(childTabs.has(id)){
  hit(root,'Кабинет',()=>go('C04'),750,false,9,119,60);
  hit(root,'Задачи',()=>go('C05'),750,false,136,119,60);
  hit(root,'Баллы',()=>go('C09'),750,false,263,119,60);
 }
}
function taskList(root,id){
 const parent=id==='P12';
 const y=parent?184:112;
 const tasks=activeTasks();
 const initial=tasks.length===2&&tasks[0].title==='Убрать игрушки'&&tasks[0].reward===20&&tasks[0].due==='Сегодня'&&tasks[1].title==='Полить цветок'&&tasks[1].reward===10&&tasks[1].due==='Завтра'&&tasks.every(t=>t.status==='open');
 if(initial){
  for(const [i,t] of tasks.entries()){
   const action=hit(root,parent?'Редактировать задачу':'Открыть задачу',()=>parent?edit(t.id):openTask(t.id),y+77+i*166,false,41,310,56);
   action.setAttribute('aria-description',t.title);
  }
  return;
 }
 cover(root,20,y-2,350,738-y);
 const list=box(element('div','list'),24,y,342,730-y);
 if(!tasks.length)list.append(element('p','',parent?'Задач пока нет.':'Пока нет заданий.'));
 for(const t of tasks){
  const c=element('article','task');c.append(element('strong','',t.title));
  const status={pending:'На проверке',approved:'Подтверждена',returned:'На доработке'}[t.status];
  c.append(element('p','',(parent?'Артём · ':'')+t.reward+' баллов · '+t.due+(status?' · '+status:'')));
  const b=element('button','',parent?'Редактировать задачу':'Открыть задачу');b.onclick=()=>parent?edit(t.id):openTask(t.id);
  b.setAttribute('aria-description',t.title);c.append(b);list.append(c);
 }
 root.append(list);
}
function trackTasks(root){
 const tab=state.reviewTab, queue=tab==='pending'?pending():openTasks();
 const selected=queue.find(t=>t.id===state.selected)||queue[0];
 control(root,'На проверке · '+pending().length,()=>{state.reviewTab='pending';render();},112,tab==='pending').setAttribute('aria-pressed',String(tab==='pending'));
 control(root,'Не выполнены · '+openTasks().length,()=>{state.reviewTab='open';render();},184,tab==='open').setAttribute('aria-pressed',String(tab==='open'));
 cover(root,20,242,350,331);
 patch(root,tab==='pending'?'Эти задачи ждут вашего решения.':'Эти задачи ещё не на проверке.',24,244,342,34,'small flow-hint');
 if(!selected){
  patch(root,tab==='pending'?'Нет задач на проверке.':'Нет невыполненных задач.',24,295,342,56,'badge');
  return;
 }
 const label=selected.status==='pending'?'Артём отправил на проверку':selected.status==='returned'?'Возвращена на выполнение':'Ожидает выполнения';
 if(queue.length>1){
  const name=tab==='pending'?'Задача на проверке':'Невыполненная задача';
  patch(root,name,24,284,342,24,'small');
  const chooser=element('select','field');
  chooser.setAttribute('aria-label',name);
  for(const t of queue){
   const option=element('option','',t.title+' · '+t.reward+' баллов');
   option.value=String(t.id);chooser.append(option);
  }
  chooser.value=String(selected.id);
  chooser.onchange=()=>{state.selected=Number(chooser.value);render();};
  root.append(box(chooser,24,308,342,56));
  patch(root,label,24,373,342,23,'small');
 }else{
  patch(root,selected.title,24,285,342,32,'head clipped','#fff').style.fontSize='17px';
  patch(root,label+'\nНаграда: '+pointAmount(selected.reward),24,319,342,54,'small','#fff');
 }
 if(tab==='pending'){
  patch(root,'Что сделать с задачей?',24,402,342,23,'small');
  control(root,'Да, начислить '+selected.reward+' баллов',()=>review('approved',selected),430,true);
  control(root,'Нет, вернуть на выполнение',()=>review('returned',selected),502);
 }
}
function balance(root,y,height,style='head'){
 return patch(root,'Доступно: '+state.points+' баллов',24,y,342,height,style);
}
function paintScreen(root,id){
 const h=(label,action,y,primary=false)=>hit(root,label,action,y,primary);
 const at=(page,animation)=>()=>go(page,animation);
 const backTo=page=>()=>returnTo(page);
 const lines=(labels,links,start=112)=>labels.forEach((label,i)=>h(label,links[i],start+72*i));
 const t=task();
 header(root,id);
 switch(id){
 case 'G01':
  hit(root,'Я родитель',()=>choose('parent'),437,true,41,310,48);hit(root,'Я ребёнок',()=>choose('child'),595,false,41,310,48);break;
 case 'P01':case 'P02':
  lines(['Личный кабинет','Местоположение детей','Список задач','Отслеживание задач'],[at('P05'),at('P11'),at('P12'),at('P15')],236);
  if(id==='P01'){
   const tasks=pending();patch(root,'На проверке: '+tasks.length+' задач',97,540,252,30,'head','#fff').style.fontSize='17px';
   patch(root,tasks.length?'Артём: '+tasks[0].title+' · '+tasks[0].reward+' баллов':'Нет задач, ожидающих решения',97,575,252,20,'small','#fff').style.fontSize='12px';
   hit(root,'Очередь проверки',at('P15'),524,false,24,342,86);
  }else h('Посмотреть подписку',plan,596,true);
  break;
 case 'G02':
  lines(['Главная','Личный кабинет','Местоположение детей','Список задач','Отслеживание задач','Выбор роли'],
   [home(),'P05','P11','P12','P15','G01'].map(k=>()=>menuGo(k)));break;
 case 'G03':
  if(state.linked)lines(['Личный кабинет','Мои задачи','Мои баллы','Выбор роли'],['C04','C05','C09','G01'].map(k=>()=>menuGo(k)));
  else{
   cover(root,16,106,358,294);control(root,'Подключение к семье',()=>menuGo('C01'),112);
   control(root,'Выбор роли',roleChoice,184);
  }break;
 case 'P05':
  lines(['Дети','Подписка'],[at('P06'),plan],200);
  if(!state.childExists)patch(root,'Нет детских профилей',97,390,240,26,'small','#fff');
  break;
 case 'P06':
  if(state.childExists)h('Удалить профиль Артёма',()=>openDialog('P07'),214);
  else {cover(root,20,108,350,170);patch(root,'Пока нет подключённых детей.',24,112,342,60,'badge');}
  h('Создать ссылку',()=>createInvite(true),338,true);break;
 case 'P08':
  input(root,'Ссылка для подключения',state.invite,()=>{},228,{readOnly:true});
  cover(root,20,294,350,280);
  control(root,'Скопировать ссылку',copyInvite,300,true);
  control(root,'Создать другую ссылку',()=>createInvite(false),372);
  patch(root,'Новая ссылка заменит предыдущую. Уже подключённый ребёнок останется в семье.',24,442,342,62,'small flow-hint');
  patch(root,state.inviteNotice,24,512,342,66,'badge');
  break;
 case 'P09':
  if(state.plan==='year'){
   cover(root,23,242,344,244);
   const month=control(root,'Месяц · 149 руб.',()=>{state.plan='month';render();},244,false,24,342,86);
   month.setAttribute('aria-pressed','false');
   control(root,'Год · 1490 руб.',()=>{},346,false,24,342,86).setAttribute('aria-pressed','true');
   patch(root,'Выбран период: '+period(),24,450,340,30,'head').style.fontSize='17px';
   patch(root,'К оплате: '+amount()+' руб.',24,490,340,28,'head').style.fontSize='17px';
  }else{
   hit(root,'Месяц · 149 руб.',()=>{},244,false,24,342,86).setAttribute('aria-pressed','true');
   hit(root,'Год · 1490 руб.',()=>{state.plan='year';render();},346,false,24,342,86).setAttribute('aria-pressed','false');
  }
  h('Перейти к оплате',at('P10','push'),528,true);h('Вернуться без оплаты',exitPlan,600);break;
 case 'P10':
  cover(root,22,148,346,88);
  patch(root,'Семейный доступ на '+period()+'\nСпособ оплаты: банковская карта',24,151,338,40,'small');
  patch(root,'Сумма: '+amount()+' руб.',24,195,342,37,'head');
  control(root,'Оплатить '+amount()+' ₽',payment,440,true).dataset.tip='Учебная оплата без списания';
  control(root,'Вернуться к выбору тарифа',cancelPayment,512);
  break;
 case 'P11':
  if(!state.childExists){
   cover(root,20,108,350,440);
   patch(root,'Местоположение недоступно. Подключите ребёнка в разделе «Дети».',24,112,342,72,'badge warn');
  }else h('Обновить местоположение',()=>waitFor('Обновляем местоположение…',()=>{
    patch(root,'Обновлено: только что',24,414,342,23,'small');announce('Демонстрационное местоположение обновлено.');
   }),482,true);break;
 case 'P12':
  h('Добавить задачу',()=>edit(null),112,true);taskList(root,id);break;
 case 'P13':case 'P14':{
  const notice=id==='P14'?taskEditNotice(t):'';
  const options=notice?{disabled:true,describedBy:'task-edit-notice'}:{};
  if(notice)patch(root,notice,24,92,342,20,'edit-notice').id=options.describedBy;
  input(root,'Название задачи',state.form.title,v=>{state.form.title=v;},140,{...options,placeholder:'Название задачи',max:80,enter:saveTask});
  input(root,'Ребёнок',state.childExists?'Артём':'Нет детей',()=>{},240,{...options,options:[state.childExists?'Артём':'Нет детей']});
  input(root,'Награда, баллов',state.form.reward,v=>{state.form.reward=v;},340,{...options,numeric:true,enter:saveTask});
  input(root,'Срок выполнения',state.form.due,v=>{state.form.due=v;},440,{...options,options:['Сегодня','Завтра']});
  if(notice){
   const save=control(root,'Сохранить изменения',saveTask,512,true);
   save.disabled=true;
   save.setAttribute('aria-describedby',options.describedBy);
  }else h(id==='P13'?'Добавить задачу':'Сохранить изменения',saveTask,512,true);
  h(id==='P13'?'Отменить добавление':'Отменить изменения',back,584);
  if(canDeleteTask())control(root,'Удалить задачу',()=>openDialog('P18'),656).classList.add('delete-action');
  break;
 }
 case 'P15':trackTasks(root);break;
 case 'P16':
  cover(root,20,104,350,446);
  patch(root,'Тестовый платёж отклонён. Деньги не списаны.',24,112,342,63,'badge error');
  patch(root,'Выбранный тариф: '+period()+' · '+amount()+' ₽',24,188,342,47,'small flow-hint');
  control(root,'Повторить оплату',at('P10','push'),250,true);
  control(root,'Выбрать другой тариф',plan,322);
  control(root,'Продолжить без подписки',backTo('P02'),394);
  break;
 case 'P17':{
  const result=state.lastReview;
  const waiting=pending().length;
  const noun=waiting%100>=11&&waiting%100<=14?'задач':waiting%10===1?'задача':
   waiting%10>=2&&waiting%10<=4?'задачи':'задач';
  if(result?.status==='returned'){
   const notice=box(element('p','delete-note'),24,112,342,64);
   const icon=element('img','delete-icon');icon.src='screens/delete-warning.svg';icon.alt='';
   notice.append(icon,element('span','','Задача возвращена на выполнение.\nБаллы не начислены.'));
   root.append(notice);
  }else patch(root,'Задача подтверждена. Артёму начислено '+(result?.reward||20)+' баллов.',70,119,282,46,'small','#e2f4e9').style.color='#1e6447';
  patch(root,'На проверке: '+waiting+' '+noun,24,194,342,38,'head');
  cover(root,23,315,344,58);
  h('К списку задач',backTo('P12'),244,true);
  break;
 }
 case 'C01':case 'C02':{
  const bad=id==='C02';
  if(!bad){
   cover(root,20,197,350,178);
   const img=box(element('img','patch'),147,200,96,96);img.src='screens/lucky.png';img.alt='Лакки';root.append(img);
   patch(root,'Ссылка от родителя',24,314,342,25,'small');
  }
  input(root,'Ссылка от родителя',state.input,v=>{state.input=v;},{C01:342,C02:220}[id],{
   placeholder:'Вставь ссылку',error:bad,enter:join
  });
  if(bad){
   patch(root,'Вставь действующую ссылку.',24,287,342,24,'small').style.color='#a12e39';
   patch(root,'Неверных попыток: '+state.errors+' из 3',24,322,342,25,'small');
   h('Проверить ещё раз',join,356,true);h('Вернуться к вводу ссылки',backTo('C01'),428);
  }else control(root,'Подключиться',join,414,true);
  break;
 }
 case 'C04':
  h('Мои задачи',at('C05'),364);
  if(state.points!==80)patch(root,'Мои баллы · '+state.points,80,452,214,23,'small','#fff').style.color='#172625';
  h('Мои баллы',at('C09'),436);break;
 case 'C05':taskList(root,id);break;
 case 'C06':
  if(!t){go('C05','fade',true);break;}
  patch(root,t.title,72,52,246,32,'head').style.cssText+=';font-size:17px;text-align:center';
  patch(root,'Награда: '+t.reward+' баллов',24,113,342,43,'head');
  patch(root,t.description,97,211,244,55,'small','#fff');
  patch(root,'Срок: '+t.due.toLowerCase(),24,286,342,25,'small');
  h('Я выполнил, отправить',sendTask,322,true);h('Вернуться к задачам',backTo('C05'),394);break;
 case 'C07':
  if(!t){go('C05','fade',true);break;}
  cover(root,20,100,350,340);
  patch(root,t.title,24,112,342,42,'head');
  if(t.status==='approved'){
   patch(root,'Задача принята. Начислено '+pointAmount(t.reward)+'.',24,170,342,84,'badge');
   control(root,'Посмотреть начисление',checkResult,272,true);
  }else if(t.status==='returned'){
   patch(root,'Нужно доделать. После этого отправь задачу снова.',24,170,342,84,'badge warn');
   control(root,'Открыть доработку',checkResult,272,true);
  }else{
   patch(root,'На проверке. Задача отправлена, родитель ещё не ответил.',24,170,342,84,'badge flow-pending');
   control(root,'Проверить ответ родителя',checkResult,272);
  }
  control(root,'К моим задачам',backTo('C05'),344);
  break;
 case 'C08':
  if(!t){go('C05','fade',true);break;}
  patch(root,t.title,24,183,342,43,'head');
  if(t.id!==1||t.title!=='Убрать игрушки')patch(root,t.description,97,280,244,50,'small','#fff');
  h('Я доделал, отправить снова',sendTask,346,true);h('К моим задачам',backTo('C05'),418);break;
 case 'C09':
  balance(root,112,86,'head').style.fontSize='32px';
  if(state.lastCredit!==20)patch(root,state.lastCredit?'+'+state.lastCredit+' баллов за задачу':'Баллы начисляются после проверки.',24,208,342,56,'badge');
  if(state.level===2)patch(root,'Уровень 2',24,478,342,28,'small');
  h('Потратить баллы',at('C10','push'),512,true);h('К задачам',backTo('C05'),584);break;
 case 'C10':
  balance(root,112,46);
  if(state.level===2)control(root,'Улучшение уже получено',()=>{},458,false).disabled=true;
  else h('Улучшить за '+pointAmount(upgradeCost),upgrade,458,true).dataset.tip='На улучшение нужно '+pointAmount(upgradeCost);
  h('Не тратить баллы',backTo('C09'),530);break;
 case 'C11':
  patch(root,'Осталось: '+state.points+' баллов',24,358,342,42,'head');
  h('Вернуться в кабинет',backTo('C04'),408,true);h('Посмотреть баллы',backTo('C09'),480);break;
 case 'C12':{
  const missing=upgradeCost-state.points;
  cover(root,20,103,350,159);
  patch(root,'Не хватает '+pointAmount(missing),24,112,342,60,'badge warn flow-shortfall');
  patch(root,'На балансе: '+pointAmount(state.points),24,190,342,33,'small flow-hint');
  patch(root,'Цена улучшения: '+pointAmount(upgradeCost),24,229,342,33,'small flow-hint');
  cover(root,23,470,344,132);
  control(root,'Вернуться к баллам',backTo('C09'),472,true);
  break;
 }
 }
 tabs(root,id);
}

function modal(id){
 const overlay=element('div','overlay'), sheet=element('div','sheet');
 sheet.style.height=dialogHeight[id]+'px';
 sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-label',titles[id]);
 if(id!=='P18'&&id!=='C03'){
  const art=element('img','art');art.src='screens/'+id+'.png';art.alt='';sheet.append(art);
 }
 const close=id==='C03'?newLinkInput:closeDialog;
 if(id==='P18'){
  const dismiss=button(sheet,'Закрыть',closeDialog,318,16,48,48,'control close delete-close');
  const closeIcon=element('img','delete-icon');closeIcon.src='screens/delete-close.svg';closeIcon.alt='';
  dismiss.replaceChildren(closeIcon);
  const title=box(element('h2','delete-title',titles[id]),24,72,342,32);
  const name=box(element('p','delete-name',task().title),24,112,342,24);
  const note=box(element('p','delete-note'),24,144,342,64);
  const warning=element('img','delete-icon');warning.src='screens/delete-warning.svg';warning.alt='';
  note.append(warning,element('span','',deleteTaskNotice));
  note.id='delete-task-notice';name.id='delete-task-name';
  sheet.setAttribute('aria-describedby',name.id+' '+note.id);
  sheet.append(title,name,note,box(element('span','delete-gesture'),141,377,108,4));
  control(sheet,'Удалить задачу',removeTask,224,true).classList.add('delete-action');
  control(sheet,'Оставить задачу',closeDialog,296).classList.add('delete-action');
 }else if(id!=='C03'){
  patch(sheet,'',312,0,61,38,'','#fff');
  button(sheet,'Закрыть',close,318,4,48,40,'control close').textContent='×';
 }
 if(id==='P04'){
  hit(sheet,'Продлить подписку',plan,128,true);hit(sheet,'Пока без подписки',closeDialog,200);
 }else if(id==='P07'){
  hit(sheet,'Удалить профиль',removeProfile,200,true);hit(sheet,'Оставить профиль',closeDialog,272);
 }else if(id==='C03'){
  const title=box(element('h2','delete-title',titles[id]),24,40,342,64);
  title.tabIndex=-1;
  const help=box(element('p','flow-modal-help','Попроси родителя прислать действующее приглашение. Когда получишь его, вернись к вводу.'),24,112,342,74);
  help.id='join-help';sheet.setAttribute('aria-describedby',help.id);
  sheet.append(title,help);
  control(sheet,'Ввести новую ссылку',newLinkInput,214,true);
 }
 sheet.onkeydown=event=>{
  if(event.key==='Escape'){event.preventDefault();close();}
  if(event.key==='Tab'){
   const buttons=sheet.querySelectorAll('button'), first=buttons[0], last=buttons[buttons.length-1];
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
   if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
 };
 overlay.append(sheet);return overlay;
}
function alignPhone(){
 if(window.innerWidth<=770){
  phone.parentElement.scrollIntoView({block:'start',behavior:'instant'});
 }
}
function render(animation=''){
 const id=state.page;
 const prior=phone.querySelector('.layer:not(.exit)');
 const focused=currentControl();
 const title=id==='C07'&&task()?.status!=='pending'?'Ответ родителя':titles[id];
 const root=element('section','layer '+animation);root.dataset.screen=id;root.setAttribute('aria-label',title);
 const image=element('img','art');image.src='screens/'+id+'.png';image.alt='';root.append(image);
 const heading=element('h2','visually-hidden',title);heading.tabIndex=-1;root.append(heading);
 paintScreen(root,id);
 if(id==='C07'&&title!==titles[id])patch(root,title,70,49,250,32,'section-title');
 if(state.overlay)root.inert=true;
 if(animation==='push'&&prior&&!state.overlay){
  prior.inert=true;prior.className='layer exit';phone.replaceChildren(prior,root);
  prior.addEventListener('animationend',()=>prior.remove(),{once:true});
 }else phone.replaceChildren(root);
 if(state.overlay){
  phone.append(modal(state.overlay));alignPhone();restoreControl(focused);
 }else if(prior?.dataset.screen===id){
  restoreControl(focused);
 }else if(prior){
  alignPhone();
  heading.focus({preventScroll:true});
 }
 phone.dataset.screen=id;
}
function fit(){
 const mobile=window.innerWidth<=770;
 const width=Math.min(390,window.innerWidth-(mobile?16:48));
 const scale=mobile?width/390:Math.min(1,width/390,(window.innerHeight-48)/844);
 Object.assign(phone.parentElement.style,{width:390*scale+'px',height:844*scale+'px'});
 phone.style.transform='scale('+scale+')';
}
function restart(){
 session+=1;state=initial(scenario.value);phone.removeAttribute('aria-busy');clearNotice();live.textContent='';render('fade');
}
const query=new URLSearchParams(location.search).get('scenario');
if([...scenario.options].some(o=>o.value===query))scenario.value=query;
function startNewSession(){restart();alignPhone();}
scenario.onchange=startNewSession;
document.getElementById('restart').onclick=startNewSession;
window.addEventListener('resize',fit);
Object.keys(titles).filter(id=>!['P18','C03'].includes(id)).forEach(id=>{const image=new Image();image.src='screens/'+id+'.png';});
restart();fit();
