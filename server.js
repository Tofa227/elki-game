'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const VER=Date.now(); // по нему страницы понимают, что сервер обновился
const PORT=+process.env.PORT||8777, PUBLIC_URL=(process.env.PUBLIC_URL||'').replace(/\/$/,'');
const SPEED=+process.env.SPEED||1; // для тестов
const DIR=__dirname, USED=path.join(DIR,'used.json');
const pick=a=>a[crypto.randomInt(a.length)];
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};

// ---------- вопросы ----------
const BONUS={'Мир Санрио':1.5}; // множитель очков для набора
const packs={};
for(const file of ['questions.txt','my-questions.txt']){let cur=file==='questions.txt'?'Разное':'Свои вопросы',txt;
 try{txt=fs.readFileSync(path.join(DIR,file),'utf8')}catch(e){continue}
 for(const l of txt.split(/\r?\n/)){
  const s=l.trim(); if(!s||s[0]==='#')continue;
  const h=s.match(/^\[(.+)\]$/); if(h){cur=h[1];continue}
  const [q,a,p]=s.split('|').map(x=>x.trim());
  if(!q||!a){console.log('Пропустил строку:',s);continue}
  (packs[cur]=packs[cur]||[]).push({q,a:a.split(';').map(x=>x.trim()).filter(Boolean),p:(+p||200)*(BONUS[cur]||1),cat:cur});
 }}
// картинки: файлы лежат в my-pics, в GitHub не попадают
const {BRAINROT,NAMES}=require('./names.js'), PICS=path.join(DIR,'my-pics'), PLIST=path.join(PICS,'list.json');
let pics=[]; try{pics=JSON.parse(fs.readFileSync(PLIST,'utf8'))}catch(e){}
for(const x of pics)if(x.cat==='Хелло Китти')x.cat='Мир Санрио'; // набор переименован
const OWN=path.join(DIR,'pics'); let own=[]; try{own=JSON.parse(fs.readFileSync(path.join(OWN,'list.json'),'utf8'))}catch(e){} // набор «Гибриды», идёт с игрой
const HYBRID='Гибриды',REBUS='Ребусы';
const split=t=>t.split(';').map(x=>x.trim()).filter(Boolean);
function loadPics(){
  for(const n in packs){packs[n]=packs[n].filter(q=>!q.img);if(!packs[n].length)delete packs[n]}
  for(const x of [...own,...pics])(packs[x.cat]=packs[x.cat]||[]).push({id:x.f,img:x.f,cat:x.cat,p:200*(BONUS[x.cat]||1),
    q:x.cat===BRAINROT?'Как зовут этого персонажа?':x.cat===HYBRID?'Что это за гибрид? Назови одним словом.':x.cat===REBUS?'Разгадай ребус. Какое слово получилось?':'Кто или что на картинке?',how:x.how,by:x.by,mine:pics.includes(x),a:split(NAMES.find(n=>split(n)[0]===x.name)||x.name)});
}
const uid=q=>q.id||q.q;
let used=new Set(); try{used=new Set(JSON.parse(fs.readFileSync(USED,'utf8')))}catch(e){}
const saveUsed=()=>fs.writeFile(USED,JSON.stringify([...used]),()=>{});

// ---------- проверка ответа ----------
const norm=s=>String(s).toLowerCase().replace(/ё/g,'е').replace(/[іїй]/g,'и').replace(/є/g,'е').replace(/ґ/g,'г')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zа-я0-9]+/g,' ').trim();
const FILL=new Set('это наверное ну а в на из и по кажется думаю точно может быть мне the it is'.split(' '));
function lev(a,b){let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}return p[b.length]}
// похожие, но разные слова: их нельзя принимать за опечатку
const KNOWN=new Set('ирак замбия словения австрия нигер нигерия ливия исландия гвинея эстония ирландия маврикий мавритания'.split(' '));
for(const q of Object.values(packs).flat())for(const v of q.a)for(const w of norm(v).split(' '))KNOWN.add(w);
loadPics(); // после KNOWN: выдуманные имена не должны мешать опечаткам
function near(w,t){ // w — слово игрока, t — эталон
  if(w===t)return true; if(/\d/.test(t)||t.length<4||KNOWN.has(w))return false;
  return lev(w,t)<=(t.length>=8?2:1);
}
function judge(ans,variants,loose,how){
  const n=norm(ans); if(!n)return false;
  if(how){ // гибрид: «ананас» вместо «бананас» — это часть слова, а не опечатка
    const w=n.replace(/ /g,''),best=Math.min(...variants.map(v=>lev(w,norm(v).replace(/ /g,''))));
    if(best&&how.split('+').some(x=>lev(w,norm(x))<=best))return false;
  }
  // имена персонажей каждый пишет по-своему: разрешаем ошибку в каждой пятой букве
  if(loose&&variants.some(v=>{const t=norm(v).replace(/ /g,'');return t.length>5&&lev(n.replace(/ /g,''),t)<=t.length/5}))return true;
  let words=n.split(' ').filter(w=>!FILL.has(w)); if(!words.length)words=n.split(' ');
  return variants.some(v=>{const t=norm(v); if(near(n.replace(/ /g,''),t.replace(/ /g,'')))return true;
    if(words.length>6)return false;
    return t.split(' ').every(x=>words.some(w=>near(w,x)))});
}
module.exports={judge};

// ---------- реплики ведущего ----------
// что читать вслух: у иностранных фраз транскрипцию, у ответа «рус / укр» первую часть
const voiceQ=q=>q.replace(/«[^»]*» \((.+?)\)/g,'$1'), voiceA=a=>a.split(' / ')[0];
const {J,CAT}=require('./jokes.js'), decks={};
// тянем из перемешанной колоды: шутка не повторится, пока не кончатся остальные
function draw(key,arr){if(!arr.length)return '';let d=decks[key];if(!d||!d.length){d=decks[key]=shuffle([...arr]);if(d.length>1&&d[d.length-1]===decks['~'+key])d.unshift(d.pop())}return decks['~'+key]=d.pop()}
const fill=(t,p,n)=>t.replace(/%p/g,p?p.name:'').replace(/%n/g,n);
const say=(k,p,n)=>fill(draw(k+G.tone,J[k][G.tone]),p,n);


// ---------- игра ----------
const T={pic:60,more:300,ask:40,answer:25,wrong:7,vote:15,result:9,intro:7,best:25};
const players=new Map(); // token -> игрок
const G={phase:'lobby',packs:Object.keys(packs),count:15,tone:'spicy',queue:[],i:-1,q:null,timer:null,end:0,line:'',voice:'',speak:0,paused:null,tried:new Set(),who:null,ans:'',ok:null,delta:0,votes:{},disputed:false,left:0,funny:[],best:null,awards:[]};
const tvs=new Set();
let voiceBy=null; // игрок, чей телефон озвучивает ведущего
const list=()=>[...players.values()];
// телефон, пропавший из Wi-Fi, не закрывает соединение, поэтому смотрим ещё и на сигналы раз в 5 секунд
const online=p=>p.conns.size>0&&(!p.seen||Date.now()-p.seen<20000);
let host=null; // кому передали роль; если его нет на связи, ведёт первый из тех, кто онлайн
const admin=()=>host&&online(host)&&list().includes(host)?host:list().find(online)||null;
const talk=min=>Math.max(min,G.voice.length/11+3); // длинную шутку дослушиваем
function setTimer(sec,fn){clearTimeout(G.timer);G.fn=fn;const ms=sec*1000*SPEED;G.end=Date.now()+ms;G.total=ms;G.timer=fn?setTimeout(()=>{G.timer=null;fn();push()},ms):null}
function speak(t,voice){G.line=t;G.voice=voice||t;G.speak++}
function base(p,a){
  const v=voiceBy&&online(voiceBy)?voiceBy:null;
  return {ver:VER,line:G.line,voice:G.voice,speak:G.speak,url:PUBLIC_URL,count:G.count,tone:G.tone,n:G.i+1,of:G.queue.length,
   admin:a&&a.name,voiceId:v&&v.id,voiceName:v&&v.name,
   players:list().map(x=>({id:x.id,name:x.name,score:x.score,on:online(x),out:!G.paused&&G.tried.has(x.id)})),
   me:p?{id:p.id,name:p.name,score:p.score,admin:a===p,out:G.tried.has(p.id),voted:G.votes[p.id]!==undefined?String(G.votes[p.id]):null}:null};
}
function pub(p){
  const q=G.q,reveal=['result','final','best'].includes(G.phase)||G.phase==='vote', a=admin();
  if(G.paused)return Object.assign(base(p,a),{phase:'pause',pausedMs:Date.now()-G.paused.at,left:0,total:1,packs:[],q:null,who:null,whoId:null,funny:[],votes:{},awards:[]});
  return Object.assign(base(p,a),{phase:G.phase,left:Math.max(0,G.end-Date.now()),total:G.total||1,
   packs:Object.keys(packs).map(n=>({n,c:packs[n].length,on:G.packs.includes(n),x:BONUS[n]})),
   q:q&&{q:q.q,p:q.p,cat:q.cat,x:BONUS[q.cat],a:reveal?q.a[0]:null,img:q.img||null,how:reveal&&q.how||null,by:q.by||null},
   who:G.who&&G.who.name,whoId:G.who&&G.who.id,ans:G.ans,ok:G.ok,delta:G.delta,disputed:G.disputed,
   voted:Object.keys(G.votes).length,funny:G.phase==='best'||G.phase==='final'?G.funny:[],best:G.best,awards:G.awards});
}
const send=(res,o)=>res.write('data: '+JSON.stringify(o)+'\n\n');
function push(){for(const r of tvs)send(r,pub(null));for(const p of players.values())for(const r of p.conns)send(r,pub(p))}

function start(){
  let pool=[]; for(const n of G.packs)pool.push(...(packs[n]||[]));
  if(!pool.length)return;
  let fresh=pool.filter(q=>!used.has(uid(q)));
  if(fresh.length<G.count){pool.forEach(q=>used.delete(uid(q)));fresh=pool}
  // сначала фото, которые загрузили сами, потом всё остальное
  G.queue=[...shuffle(fresh.filter(q=>q.mine)),...shuffle(fresh.filter(q=>!q.mine))].slice(0,G.count);G.i=-1;G.q=null;G.funny=[];G.best=null;G.awards=[];
  for(const p of list())Object.assign(p,{score:0,right:0,wrong:0,streak:0,maxStreak:0,buzz:0,badRow:0});
  G.phase='intro';speak(say('hello'));setTimer(talk(T.intro),next);
}
function next(){
  G.i++; if(G.i>=G.queue.length)return finish();
  G.q=G.queue[G.i];used.add(uid(G.q));saveUsed();
  Object.assign(G,{phase:'question',tried:new Set(),who:null,ans:'',ok:null,delta:0,votes:{},disputed:false});
  speak(G.q.q,voiceQ(G.q.q));G.asked=Date.now();setTimer(G.q.img?T.pic:20+G.q.q.length/12,timeUp);
}
// у картинок ведущий решает, дать ли ещё пять минут
function timeUp(){
  if(!G.q.img||!admin())return nobody();
  Object.assign(G,{phase:'extend',who:null,ans:'',ok:null,delta:0});
  speak('Время вышло, ответа нет. Ведущий, даём ещё пять минут?');setTimer(T.ask,nobody);
}
function extend(yes){
  if(G.phase!=='extend')return;
  if(!yes)return nobody();
  Object.assign(G,{phase:'question',tried:new Set()});G.asked=Date.now();
  speak('Плюс пять минут! Жать снова могут все.');setTimer(T.more,timeUp);
}
function nobody(){G.phase='result';G.who=null;G.ok=null;G.ans='';G.delta=0;speak(say('none')+' Правильный ответ: '+voiceA(G.q.a[0])+'.'+(G.q.how&&G.q.cat===HYBRID?' '+G.q.how.replace('+','плюс')+'.':''));setTimer(talk(T.result),next)}
function buzz(p){
  if(G.phase!=='question'||G.tried.has(p.id))return;
  G.left=Math.max(6000*SPEED,G.end-Date.now());G.who=p;p.buzz++;G.quick=Date.now()-G.asked<2500;G.phase='answer';G.ans='';
  speak(p.name+'!');setTimer(T.answer,()=>wrong(true));
}
function apply(p,d,right){p.score+=d;G.delta=d;if(right){p.right++;p.streak++;p.maxStreak=Math.max(p.maxStreak,p.streak)}else{p.wrong++;p.prev=p.streak;p.streak=0}}
function correct(){
  apply(G.who,G.q.p,true);G.ok=true;G.phase='result';
  const p=G.who,s=p.streak;p.badRow=0;
  speak(s>=3&&s%3===0?say('streak',p,s):p.score>=0&&p.score-G.delta<0?say('back',p):G.quick&&crypto.randomInt(2)?say('fast',p):say('good',p));
  setTimer(talk(T.result),next);
}
function wrong(slow){
  apply(G.who,-G.q.p/2,false);G.ok=false;G.tried.add(G.who.id);G.phase='wrong';
  if(!slow&&G.ans.length>1)G.funny.push({k:uid(G.q),q:G.q.q,a:G.ans,name:G.who.name,pid:G.who.id});
  const p=G.who,c=CAT[G.q.cat],r=crypto.randomInt(100);p.badRow=(p.badRow||0)+1;
  speak(slow?say('slow',p):p.badRow>=3&&r<60?say('loser',p):p.score<=-400&&r<45?say('minus',p):
    c&&G.tone==='spicy'&&r<40?fill(draw('c'+G.q.cat,c),p):say('bad',p));
  setTimer(talk(T.wrong),reopen);
}
function reopen(){
  if(!list().some(p=>online(p)&&!G.tried.has(p.id)))return timeUp();
  Object.assign(G,{phase:'question',who:null,ans:'',ok:null,delta:0});clearTimeout(G.timer);
  setTimer(G.left/1000/SPEED,timeUp);
}
function dispute(p){
  if(G.disputed||!G.who||!G.ans)return;
  if(!(G.phase==='wrong'&&G.who===p)&&!(G.phase==='result'&&G.ok&&G.who!==p))return;
  G.disputed=true;G.phase='vote';G.votes={};
  speak('Спор! '+G.who.name+' говорит: '+G.ans+'. У меня записано: '+voiceA(G.q.a[0])+'. Засчитываем? Голосуем!');
  setTimer(T.vote,endVote);
}
function endVote(){
  const v=Object.values(G.votes),yes=v.filter(x=>x==='yes').length,no=v.length-yes,was=G.ok,p=G.who;
  const now=yes===no?was:yes>no;
  if(now!==was){
    p.score-=G.delta;
    if(was){p.right--;p.streak=Math.max(0,p.streak-1)}else{p.wrong--;p.streak=p.prev||0;G.funny=G.funny.filter(f=>!(f.pid===p.id&&f.k===uid(G.q)))}
    apply(p,now?G.q.p:-G.q.p/2,now);
  }
  G.ok=now;G.phase='result';speak(say(now?'yes':'no',p));setTimer(talk(T.result),next);
}
function finish(){
  G.q=null;G.votes={};G.funny=shuffle(G.funny).slice(0,6);
  if(G.funny.length>1){G.phase='best';speak('А теперь выбираем ответ вечера! Голосуйте на телефонах.');setTimer(T.best,final)}else final();
}
function final(){
  if(G.phase==='best'){const c={};for(const v of Object.values(G.votes))c[v]=(c[v]||0)+1;
    const top=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];if(top)G.best=G.funny[+top[0]]}
  const top=(k,t,min)=>{const m=Math.max(0,...list().map(p=>p[k]));if(m<min)return;G.awards.push({t,names:list().filter(p=>p[k]===m).map(p=>p.name).join(', '),v:m})};
  G.awards=[];top('maxStreak','Лучшая серия',2);top('buzz','Быстрый палец',1);top('wrong','Самый смелый',1);
  G.phase='final';clearTimeout(G.timer);G.end=0;
  const o=list().sort((a,b)=>b.score-a.score),w=o[0],l=o[o.length-1];
  speak((w?'Победитель вечера — '+w.name+'! ':'')+(o.length>2&&l.score<w.score?say('last',l)+' ':'')+'С Новым годом!');
}
// ---------- перекур ----------
function pause(){
  if(G.paused||['lobby','final'].includes(G.phase))return;
  G.paused={at:Date.now(),left:Math.max(0,G.end-Date.now())/1000/SPEED,fn:G.fn};clearTimeout(G.timer);
  speak(say('pause'));
  G.paused.chat=setInterval(()=>{const t=say('smoke');if(t){speak(t);push()}},75000*SPEED);
}
function unpause(){const p=G.paused;if(!p)return null;clearInterval(p.chat);G.paused=null;return p}
function resume(){
  const p=unpause();if(!p)return;
  let t=say('resume');
  if(G.phase==='question'){speak(t+' Вопрос: '+G.q.q,t+' Вопрос: '+voiceQ(G.q.q));G.asked=Date.now()}
  else if(G.phase==='answer')speak(t+' Отвечает '+G.who.name+'!');
  else speak(t);
  // время на возвращение и на реплику; не меньше 15 секунд на вопрос или ответ
  setTimer(G.voice.length/11+Math.max(p.left,['question','answer','vote','best','extend'].includes(G.phase)?15:2),p.fn);
}
function lobby(){unpause();clearTimeout(G.timer);Object.assign(G,{phase:'lobby',q:null,who:null,end:0,line:'',votes:{},tried:new Set()});for(const [t,p] of players)if(!online(p))players.delete(t)}

function leave(p){
  for(const[t,x]of players)if(x===p)players.delete(t);
  if(voiceBy===p)voiceBy=null; if(host===p)host=null;
  delete G.votes[p.id];G.tried.delete(p.id);
  for(const r of p.conns){r.write('event: gone\ndata: 1\n\n');r.end()} p.conns.clear();
  if(!players.size)return lobby();
  if(G.phase==='answer'&&G.who===p){ // отвечающий ушёл: вопрос снова открыт для остальных
    if(G.paused){Object.assign(G,{phase:'question',who:null,ans:''});Object.assign(G.paused,{left:G.left/1000/SPEED,fn:timeUp})}else reopen();
  }else if(!G.paused)checkVotes();
}
function checkVotes(){
  if(G.phase!=='vote'&&G.phase!=='best')return;
  const on=list().filter(online);
  if(on.length&&on.every(x=>G.votes[x.id]!==undefined))G.phase==='vote'?endVote():final();
}
function act(p,m){
  const isAdmin=admin()===p;
  if(G.paused&&!['resume','lobby','voice','leave','host'].includes(m.t))return;
  switch(m.t){
   case 'leave':leave(p);break;
   case 'host':{const x=isAdmin&&list().find(y=>y.id===m.id&&online(y));if(x)host=x;break}
   case 'pause':if(isAdmin)pause();break;
   case 'resume':if(isAdmin)resume();break;
   case 'buzz':buzz(p);break;
   case 'voice':if(m.on)voiceBy=p;else if(voiceBy===p)voiceBy=null;break;
   case 'answer':if(G.phase==='answer'&&G.who===p){const a=String(m.a||'').trim().slice(0,60);if(!a)return;G.ans=a;judge(a,G.q.a,!!G.q.img,G.q.cat===HYBRID&&G.q.how)?correct():wrong(false)}break;
   case 'dispute':dispute(p);break;
   case 'vote':
     if(G.phase==='vote'&&['yes','no'].includes(m.v))G.votes[p.id]=m.v;
     else if(G.phase==='best'&&G.funny[m.v]&&G.funny[m.v].pid!==p.id)G.votes[p.id]=+m.v;
     else return;
     checkVotes();
     break;
   case 'set':if(!isAdmin||G.phase!=='lobby')return;
     if(Array.isArray(m.packs))G.packs=m.packs.filter(n=>packs[n]);
     if([10,15,25,40,100].includes(m.count))G.count=m.count;
     if(['kind','spicy','none'].includes(m.tone))G.tone=m.tone;break;
   case 'start':if(isAdmin&&(G.phase==='lobby'||G.phase==='final'))start();break;
   case 'more':if(isAdmin)extend(m.v===true);break;
   case 'skip':if(!isAdmin)return;
     if(G.phase==='question')nobody();else if(G.phase==='result'||G.phase==='intro')next();break;
   case 'lobby':if(isAdmin)lobby();break;
  }
  push();
}

// ---------- картинки ----------
function savePics(){fs.mkdirSync(PICS,{recursive:true});fs.writeFileSync(PLIST+'.tmp',JSON.stringify(pics));fs.renameSync(PLIST+'.tmp',PLIST);
  const had=new Set(Object.keys(packs));loadPics();
  for(const n of Object.keys(packs))if(!had.has(n))G.packs.push(n);
  G.packs=G.packs.filter(n=>packs[n]);push()}
function picsApi(m){
  if(m.t==='add'){
    const name=String(m.name||'').replace(/[\s|]+/g,' ').trim().slice(0,120),cat=String(m.cat||'').replace(/[\s|\[\]]+/g,' ').trim().slice(0,40);
    const d=Buffer.from(String(m.data||''),'base64');
    if(!split(name).length||!cat)return[400,{e:'Нужны имя и набор'}];
    if(pics.length>=300)return[400,{e:'Уже 300 картинок, удали лишние'}];
    if(d.length<100||d[0]!==0xff||d[1]!==0xd8||d[2]!==0xff)return[400,{e:'Это не картинка'}];
    const f=crypto.randomBytes(8).toString('hex')+'.jpg'; // имя файла не выдаёт ответ
    fs.mkdirSync(PICS,{recursive:true});fs.writeFileSync(path.join(PICS,f),d);
    pics.push({f,name,cat});savePics();return[200,{}];
  }
  if(m.t==='del'){const i=pics.findIndex(x=>x.f===m.f);if(i>=0){const[x]=pics.splice(i,1);fs.rmSync(path.join(PICS,x.f),{force:true});savePics()}return[200,{}]}
  return[200,{pics,cats:Object.keys(packs),hybrid:HYBRID,rebus:REBUS,brainrot:BRAINROT,names:NAMES.map(n=>split(n)[0])}];
}

// ---------- http ----------
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(req.method==='POST'){
    const max=u.pathname==='/pics'?3e6:5000;
    let b='';req.setEncoding('utf8');req.on('data',d=>{b+=d;if(b.length>max)req.destroy()});
    req.on('end',()=>{let m;try{m=JSON.parse(b)}catch(e){m=null}
      const out=(c,o)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
      if(!m||typeof m!=='object')return out(400,{});
      if(u.pathname==='/pics'){
        if(!req.headers['x-elki'])return out(403,{}); // чужой сайт такой заголовок не пришлёт
        try{return out(...picsApi(m))}catch(e){console.log(e);return out(500,{e:'Не смог сохранить на сервере'})}
      }
      if(u.pathname==='/join'){
        const name=String(m.name||'').replace(/\s+/g,' ').trim().slice(0,20);
        if(!name)return out(400,{e:'Напиши имя'});
        if(players.size>=20)return out(400,{e:'За столом уже 20 игроков'});
        if(list().some(p=>p.name.toLowerCase()===name.toLowerCase()))return out(400,{e:'Такое имя уже занято'});
        const token=crypto.randomUUID();
        players.set(token,{id:crypto.randomBytes(4).toString('hex'),name,score:0,right:0,wrong:0,streak:0,maxStreak:0,buzz:0,conns:new Set()});
        push();return out(200,{token});
      }
      const p=players.get(m.token);if(!p)return out(401,{});
      if(m.t==='ping'){const was=online(p);p.seen=Date.now();if(!was)push();return out(200,{})}
      if(p.seen)p.seen=Date.now();
      act(p,m);out(200,{});
    });return;
  }
  if(u.pathname==='/events'){
    const tv=u.searchParams.has('tv'),p=players.get(u.searchParams.get('token'));
    if(!tv&&!p){res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('event: gone\ndata: 1\n\n');return res.end()}
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','X-Accel-Buffering':'no'});
    const set=tv?tvs:p.conns;set.add(res);if(p&&!tv&&p.seen)p.seen=Date.now();push();
    req.on('close',()=>{set.delete(res);push();
      if(p&&!online(p))setTimeout(()=>{if(!online(p)&&G.phase==='lobby'){for(const[t,x]of players)if(x===p)players.delete(t);push()}},60000)});
    return;
  }
  const pm=u.pathname.match(/^\/pic\/([0-9a-f]{16}\.jpg)$/);
  if(pm)return fs.readFile(path.join(own.some(x=>x.f===pm[1])?OWN:PICS,pm[1]),(e,d)=>{if(e){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'max-age=86400'});res.end(d)});
  const f={'/':'phone.html','/pics':'pics.html','/tv':'tv.html','/qr.js':'qr.js','/voice.js':'voice.js'}[u.pathname];
  if(!f){res.writeHead(404);return res.end('404')}
  fs.readFile(path.join(DIR,'public',f),(e,d)=>{if(e){res.writeHead(500);return res.end()}res.writeHead(200,{'Content-Type':MIME[path.extname(f)],'Cache-Control':'no-cache'});res.end(d)});
});
if(require.main===module){
  setInterval(()=>{for(const r of tvs)r.write(':\n\n');for(const p of players.values())for(const r of p.conns)r.write(':\n\n')},15000);
  let last='';setInterval(()=>{const k=list().map(p=>p.id+online(p)).join();if(k!==last){last=k;push();if(!G.paused)checkVotes()}},3000);
  srv.listen(PORT,()=>console.log('Ёлки-Кнопки на порту '+PORT+', вопросов: '+Object.values(packs).flat().length));
  for(const s of['SIGTERM','SIGINT'])process.on(s,()=>process.exit(0));
}
