/* Study Hub, GK track. Started by the loader in index.html each time this track is opened; REALM is that run. */
HUB.app('gk',function(REALM){
const document=REALM.doc,localStorage=REALM.ls,setTimeout=REALM.setTimeout,clearTimeout=REALM.clearTimeout,setInterval=REALM.setInterval,requestAnimationFrame=REALM.raf,addEventListener=REALM.onWin,removeEventListener=REALM.offWin,MutationObserver=REALM.MO;
const TOPICS=REALM.data('topics');
const BUILTIN=REALM.data('builtin');
const DOCS=[{name:'How to Think',v:'--g0'},{name:'World Geography',v:'--g1'},{name:'Indian History',v:'--g2'},{name:'World History',v:'--g3'},{name:'Constitution & Government',v:'--g4'},{name:'Economy & Money',v:'--g5'},{name:'Science in Daily Life',v:'--g6'},{name:'Health, Mind & Environment',v:'--g7'},{name:'Technology & Modern World',v:'--g8'},{name:'Culture & World Affairs',v:'--g9'}];
const SETS=[
 {n:1,name:'Application',concept:0,scenario:20,focus:'applying the ideas in realistic scenarios: go-lives, incidents, audits, partner integrations, choosing what to check or do next, and connecting several ideas (test levels 3–5).'},
 {n:2,name:'Key ideas',concept:14,scenario:6,focus:'the main ideas, terms and facts of the chapter: what each one means, why it matters and how to tell similar ideas apart (test levels 1–3).'},
 {n:3,name:'New situations',concept:0,scenario:20,focus:'fresh realistic situations that the other sets have not used, where the reader has to work out what is going on and what to do next (test levels 3–5).'},
 {n:4,name:'Tricky cases',concept:8,scenario:12,focus:'common mistakes, exceptions, limits and look-alike cases from the chapter, where the first answer that comes to mind is wrong (test levels 4–5).'},
 {n:5,name:'Full revision',concept:10,scenario:10,focus:'a balanced revision of the whole chapter from its first section to its last, so that every part is tested at least once (test levels 2–4).'}];
const L='ABCD';
const $=s=>document.querySelector(s);
function el(tag,attrs,...kids){const e=document.createElement(tag);
  if(attrs)for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;
    if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else if(k==='style')e.setAttribute('style',v);else e.setAttribute(k,v===true?'':v);}
  for(const k of kids.flat()){if(k==null||k===false)continue;e.append(k.nodeType?k:document.createTextNode(String(k)));}return e;}
function rich(text){const f=document.createDocumentFragment();let prevBold='';String(text).replace(/¦/g,'|').split(/(\[\[b\]\].*?\[\[\/b\]\]|`[^`]+`)/).forEach(p=>{
  if(/^`[^`]+`$/.test(p)){f.append(el('code',{text:p.slice(1,-1)}));prevBold='';return;}
  const m=p.match(/^\[\[b\]\](.*)\[\[\/b\]\]$/); if(m){const st=el('strong');m[1].split(/(`[^`]+`)/).forEach(x=>{if(x)st.append(/^`[^`]+`$/.test(x)?el('code',{text:x.slice(1,-1)}):x);});f.append(st);prevBold=m[1];return;}
  if(p){if(prevBold&&/[,:;.!?]$/.test(prevBold)&&/^[A-Za-z0-9₹(“"]/.test(p))p=' '+p;f.append(document.createTextNode(p));}prevBold='';});return f;}
const plain=t=>String(t).replace(/\[\[\/?b\]\]/g,'').replace(/`([^`]+)`/g,'$1').replace(/¦/g,'|').replace(/\u2424/g,' ');
const setKey=(tid,n)=>tid+'_s'+n;

// storage
const store={sets:{},attempts:[],setsCol:null,attCol:null};
const lsGet=(k,d)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}};
let lsWarn=0;const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){if(Date.now()-lsWarn>60000){lsWarn=Date.now();setTimeout(()=>tell('Storage is full','Your last change could not be saved. Make a backup, then remove pictures from imported notes.'),50);}}};
store.sets=lsGet('gq-sets',{});store.attempts=lsGet('gq-attempts',[]);
const getSet=k=>store.sets[k]||BUILTIN[k]||null;
async function saveSet(k,o){store.sets[k]=o;lsSet('gq-sets',store.sets);if(store.setsCol){try{await store.setsCol.doc(k).set(o);}catch(e){}}}
async function saveAttempt(a){store.attempts.push(a);lsSet('gq-attempts',store.attempts);if(store.attCol){try{await store.attCol.doc('a'+a.ts).set(a);}catch(e){}}}
let sample=null,downloads=null;
async function initRuntime(){
  /* Sign-in and sync start once the first screen is up, unless this screen needs them or they are loaded already. */
  if(window.FIREBASE_CONFIG){if(HUB.fbs||['account','signin','backup','settings'].includes(view))initFirebase();
    else if('requestIdleCallback'in window)requestIdleCallback(()=>{if(!REALM.dead)initFirebase();},{timeout:1200});else setTimeout(initFirebase,400);return;}
  if(!window.claude||!window.claude.use)return;
  claude.use('sample').then(s=>{sample=s;if(view!=='quiz')render();});
  claude.use('downloads').then(d=>{downloads=d;});
  try{const[db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
    if(db&&user){const uid=await user.id(); if(!uid)return;
      await syncBase(db.doc('data/users/'+uid+'/mcq'));}
  }catch(e){}
}
/* What the sync can change on screen. Compared before and after, so the screen is redrawn only if it did. */
const syncSig=()=>{try{return JSON.stringify([PS.updated,store.attempts.length,store.sets,store.notes]);}catch(e){return String(Math.random());}};
/* A full sync of this track finished a short while ago, on this device, for this account: say when. */
const SYNC_FRESH=5*60e3;function syncFresh(){const k=lsGet('hub-full-'+REALM.space,null),n=Date.now();return FB.user&&k&&k.u===FB.user.uid&&navigator.onLine&&n>=k.at&&n-k.at<SYNC_FRESH?+k.at:0;}
async function syncBase(base,quick){
  try{ store.setsCol=base.collection('sets'); store.attCol=base.collection('attempts'); store.notesCol=base.collection('notes'); store.planCol=base.collection('plan');
      /* quick: called when a track opens. If it synced minutes ago, connect it for saving and skip reading everything again.
         The account screen keeps showing the time of the last sync. */
      const fresh=quick?syncFresh():0;if(fresh){store.customCol=base.collection('custom');store.metaCol=base.collection('meta');store.intvCol=base.collection('interview');return fresh;}
      const sig0=syncSig(); syncCustom(base); syncMeta(base); syncIntv(base);
      if(FB.user)await ssAll();else try{const pd=await store.planCol.doc('state').get();const v=pd&&pd.exists?pd.data():(pd&&pd.data?pd.data():null);
        if(v&&(v.updated||'')>(PS.updated||'')){Object.assign(PS,v);LAYC={};lsSet('gk-plan',PS);}else if(PS.updated){store.planCol.doc('state').set(PS).catch(()=>{});}
        renderNav();}catch(e){}
      const timer=new Promise((_,r)=>setTimeout(()=>r(new Error('t')),10000));
      const[ss,as]=await Promise.race([Promise.all([store.setsCol.limit(1000).get(),store.attCol.limit(1000).get()]),timer]);
      ss.docs.forEach(d=>{const v=d.data();if(v&&v.questions)store.sets[d.id]=v;});
      try{const ns=await store.notesCol.limit(1000).get(); ns.docs.forEach(d=>{const v=d.data();const loc=store.notes[d.id];if(v&&(!loc||(v.updated||'')>(loc.updated||'')))store.notes[d.id]=v;});
        for(const[k,v]of Object.entries(store.notes)){const rd=ns.docs.find(d=>d.id===k),rv=rd&&rd.data();if(!rv||(v.updated||'')>(rv.updated||'')){try{await store.notesCol.doc(k).set(v);}catch(e){}}} lsSet('gk-notes',store.notes);}catch(e){}
      const seen=new Set(store.attempts.map(a=>a.ts)); as.docs.forEach(d=>{const v=d.data();if(v&&!seen.has(v.ts))store.attempts.push(v);});
      for(const[k,v]of Object.entries(store.sets)){if(!ss.docs.some(d=>d.id===k)){try{await store.setsCol.doc(k).set(v);}catch(e){}}}
      for(const a of store.attempts){if(!as.docs.some(d=>d.id==='a'+a.ts)){try{await store.attCol.doc('a'+a.ts).set(a);}catch(e){}}}
      lsSet('gq-sets',store.sets);lsSet('gq-attempts',store.attempts);if(FB.user)lsSet('hub-full-'+REALM.space,{u:FB.user.uid,at:Date.now()});if(syncSig()!==sig0){renderList();if(view!=='quiz')render();}
  }catch(e){console.warn('Sync failed',e);throw e;}
}
// ---------- Firebase (GitHub / self-hosted version)
const FB={};
async function initFirebase(){
  const B=REALM.base+'vendor/firebase/';
  try{
    const[appM,A,F]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-firestore.js')]);
    const app=appM.initializeApp(window.FIREBASE_CONFIG);Object.assign(FB,{A,F,auth:A.getAuth(app),fs:HUB.fbs||(HUB.fbs=fbStore(F,app)),ready:true});
    renderAuth();
    REALM.authWatch(A,FB.auth,async u=>{FB.user=u;renderAuth();
      if(u){FB.syncing=true;renderAuth();try{ssStart(u.uid);const was=await syncBase(fbBase(u.uid),true);if(FB.user!==u||REALM.dead)return;if(!was)FB.synced=syncedNow();}catch(e){if(FB.user!==u||REALM.dead)return;if(fbOffline(e))toast('Offline · your progress is saved on this device and will sync later');else HUB.syncProblem(e,tell,toast);}FB.syncing=false;renderAuth();}
      else{ssStop();store.setsCol=store.attCol=store.notesCol=store.planCol=store.customCol=store.metaCol=store.intvCol=null;}});
  }catch(e){console.error(e);FB.error=true;renderAuth();}
}
const fbClean=v=>JSON.parse(JSON.stringify(v));
// Firestore limits document size (1 MB) and indexed fields per document, so big ones are stored as text in parts.
const FB_MAX=100000,FB_PART=300000;
function fbWrite(w,r,v){const{F}=FB;v=fbClean(v);const s=JSON.stringify(v);if(s.length<FB_MAX){w.set(r,v);return;}
  const n=Math.ceil(s.length/FB_PART);for(let i=0;i<n;i++)w.set(F.doc(r,'parts',String(i)),{s:s.slice(i*FB_PART,(i+1)*FB_PART)});
  w.set(r,{__parts:n,updated:v.updated||'',rev:v.rev||0});}
async function fbPut(r,v){const b=FB.F.writeBatch(FB.fs);fbWrite(b,r,v);return b.commit();}
async function fbRead(snap,get){const{F}=FB;get=get||F.getDoc;const v=snap.data();if(!v||!v.__parts)return v;
  const ps=await Promise.all(Array.from({length:v.__parts},(_,i)=>get(F.doc(snap.ref,'parts',String(i)))));
  if(ps.some(p=>!p.exists()))return null;try{return JSON.parse(ps.map(p=>p.data().s).join(''));}catch(e){return null;}}
function fbBase(uid){const{F,fs}=FB;return{collection(name){const path=['gkhub',uid,name];
  return{doc(id){const r=F.doc(fs,...path,id);return{set:v=>fbSet(fbPut(r,v)),get:async()=>{const s=await F.getDoc(r);const v=s.exists()?await fbRead(s):null;return{exists:!!v,data:()=>v};}};},
    limit(){return{get:async()=>{const s=await F.getDocs(F.collection(fs,...path));return{docs:await Promise.all(s.docs.map(async d=>{const v=await fbRead(d);return{id:d.id,data:()=>v};}))};}};}};}};}
// theme
const SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
function setThemeColor(c){try{nativeStatusBar(c);}catch(e){}let m=document.querySelector('meta[name="theme-color"]');if(!m){m=document.createElement('meta');m.name='theme-color';document.head.append(m);}document.querySelectorAll('meta[name="theme-color"][media]').forEach(x=>x.remove());m.setAttribute('content',c);}
function syncThemeColor(){const c=getComputedStyle(document.body).backgroundColor;setThemeColor(c&&c!=='rgba(0, 0, 0, 0)'?c:(document.documentElement.getAttribute('data-theme')==='dark'?'#0E1220':'#F3F4FA'));}
function paintTheme(){setTimeout(syncThemeColor,0);const dark=document.documentElement.getAttribute('data-theme')==='dark';$('#themeBtn').innerHTML=dark?SUN:MOON;$('#themeBtn').setAttribute('aria-label',dark?'Switch to light theme':'Switch to dark theme');}
$('#themeBtn').addEventListener('click',()=>{const d=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';document.documentElement.setAttribute('data-theme',d);try{localStorage.setItem('gk-theme',d);localStorage.setItem('gk-theme-mode',JSON.stringify(d));}catch(e){}document.documentElement.removeAttribute('data-tone');paintTheme();const nb=document.getElementById('notesBody');if(nb)nb.querySelectorAll('figure.diagram').forEach(f=>{if(f.getAttribute('data-kind')==='mermaid')renderFigure(f);});});
paintTheme();

// state
let filterDoc='', query='', current=TOPICS[0].id, view='topic', tab='notes', quiz=null, busy=null;
const hashId=location.hash.slice(1); if(hashId&&TOPICS.some(t=>t.id===hashId)) current=hashId;
function best(k){const a=store.attempts.filter(x=>x.key===k);return a.length?Math.max(...a.map(x=>x.pct)):null;}
function pipClass(k){const b=best(k);return b==null?'':b>=90?'g':b>=70?'a':'r';}
function latest(k){const a=store.attempts.filter(x=>x.key===k);if(!a.length)return null;return a.reduce((m,x)=>x.ts>m.ts?x:m).pct;}
function weakSets(t){return SETS.map(s=>({s,l:latest(setKey(t.id,s.n))})).filter(x=>x.l!=null&&x.l<70);}
const isWeak=t=>weakSets(t).length>0;
function mkPlain(t){return String(t.notes||'').split('\n').filter(l=>!/From your notes/i.test(l)).map(l=>plain(l.replace(/^@@\w+\|/,'').replace(/^##\s*(STEP\s+\d+\s*)?(NEW\s+|EXTRA\s+)?/i,'').replace(/^■\s*/,'').replace(/\|/g,' '))).join(' ');}const PLAIN={};TOPICS.forEach(t=>{PLAIN[t.id]=mkPlain(t);});
function topicText(t){if(chLazy(t))want('all');const r=store.notes[t.id]||{};let base=PLAIN[t.id];if(r.html){const d=new DOMParser().parseFromString('<div>'+r.html+'</div>','text/html');base=d.body.textContent;let notes=[...d.querySelectorAll('mark[data-note]')].map(m=>m.getAttribute('data-note')).join(' ');base+=' '+notes;}return (base+' '+(r.mine||'')).replace(/\s+/g,' ');}
function snippet(text,q){const i=text.toLowerCase().indexOf(q);if(i<0)return null;const a=Math.max(0,i-40),b=Math.min(text.length,i+q.length+60);return{pre:(a>0?'…':'')+text.slice(a,i),hit:text.slice(i,i+q.length),post:text.slice(i+q.length,b)+(b<text.length?'…':'')};}
function updateOverall(){const n=TOPICS.filter(t=>SETS.some(s=>best(setKey(t.id,s.n))!=null)).length;$('#overall').textContent=`${n} of ${TOPICS.length} chapters practised`;}

// sidebar
const ds=$('#docSel');
function rebuildDocSel(){const v=ds.value;ds.replaceChildren(el('option',{value:''},'All documents'),el('option',{value:'__daily'},'Daily life first'),el('option',{value:'__talk'},'Conversation'),el('option',{value:'__weak'},'Needs review (score below 70%)'),el('option',{value:'__star'},'★ Starred'),...DOCS.map(d=>el('option',{value:d.name},d.name+(d.custom?' (imported)':''))));ds.value=[...ds.options].some(o=>o.value===v)?v:'';if(ds.value!==v)filterDoc=ds.value;}
rebuildDocSel();
ds.addEventListener('change',e=>{filterDoc=e.target.value;renderList();});
$('#search').setAttribute('placeholder','Search chapters and notes');
$('#search').addEventListener('input',e=>{query=e.target.value;renderList();});
function closeMenu(){$('#sidebar').classList.remove('open');$('#scrim').classList.remove('open');}
function setSidebar(collapsed){document.body.classList.toggle('side-off',collapsed);lsSet('gk-side-off',collapsed);const b=$('#menuBtn');b.setAttribute('aria-label',collapsed?'Show chapter list':'Hide chapter list');b.title=collapsed?'Show chapter list ( [ )':'Hide chapter list ( [ )';}
$('#menuBtn').addEventListener('click',()=>{if(innerWidth>900){setSidebar(!document.body.classList.contains('side-off'));return;}$('#sidebar').classList.toggle('open');$('#scrim').classList.toggle('open');});
setSidebar(!!lsGet('gk-side-off',false));
addEventListener('keydown',e=>{const tg=(e.target.tagName||'').toLowerCase();if(tg==='input'||tg==='textarea'||e.target.isContentEditable||e.ctrlKey||e.metaKey)return;if(e.key==='['&&innerWidth>900&&!document.body.classList.contains('reading')){setSidebar(!document.body.classList.contains('side-off'));}});
$('#scrim').addEventListener('click',closeMenu);
function go(id,t){if(busy)return;if(view==='quiz'&&quiz&&!quiz.done&&(quiz.answers||[]).some(x=>x!=null)){ask('Leave this test?','Your answers in this attempt will be lost.','Leave').then(ok=>{if(ok){quiz=null;view='topic';go(id,t);}});return;}window.__scrollHit=query.trim().length>=2;window.__hi=-1;current=id;lsSet('gk-last',id);{const tp=TOPICS.find(x=>x.id===id);const cs=lsGet('gk-collapsed',[]);if(tp&&cs.includes(tp.doc))lsSet('gk-collapsed',cs.filter(x=>x!==tp.doc));}view='topic';quiz=null;if(t)tab=t;try{history.replaceState(null,'','#'+id);}catch(e){}closeMenu();renderList();render();if(typeof renderNav==='function')renderNav();window.scrollTo(0,0);const ai=document.querySelector('#list .item[aria-current="true"]');if(ai)ai.scrollIntoView({block:'nearest'});}
function itemFor(t,q){const weak=isWeak(t);let snip=null;
  if(q&&q.length>=2&&!(t.title+' '+t.id).toLowerCase().includes(q)){const sn=snippet(topicText(t),q);if(sn){const mc=matchCount(t,q);snip=el('span',{class:'snip'},sn.pre,el('b',{text:sn.hit}),sn.post,mc>1?el('em',{class:'snip-n',text:` · ${mc} matches`}):null);}}
  return el('button',{class:'item'+(weak?' weak':''),'aria-current':String(view!=='home'&&view!=='plan'&&view!=='labs'&&view!=='backup'&&t.id===current),onclick:()=>q&&q.length>=2&&!(t.title+' '+t.id).toLowerCase().includes(q)?goFound(t.id,q):go(t.id)},
    el('span',{class:'tw'},el('span',{class:'t'},isStarT(t.id)?el('span',{class:'star-mini',text:'★ '}):null,t.title.replace(/^FINALE:\s*/,'Finale: ')),snip),
    weak?el('span',{class:'rv',text:'Review'}):null,
    el('span',{class:'pips','aria-hidden':'true'},...SETS.filter(s=>s.n===1||getSet(setKey(t.id,s.n))).map(s=>el('i',{class:'pip '+pipClass(setKey(t.id,s.n))}))));}
function matches(t,q){if(!q)return true;if((t.title+' '+t.id).toLowerCase().includes(q))return true;return q.length>=2&&topicText(t).toLowerCase().includes(q);}
function renderList(){const tf=filterDoc==='__daily'?'daily':filterDoc==='__talk'?'talk':null;
  const q=query.trim().toLowerCase(),list=$('#list');list.replaceChildren();
  const weak=TOPICS.filter(t=>isWeak(t)&&matches(t,q));
  if(filterDoc==='__star'){const st=TOPICS.filter(t=>isStarT(t.id)&&matches(t,q));list.append(el('div',{class:'group weakg star'},`★ Starred chapters (${st.length})`));st.forEach(t=>list.append(itemFor(t,q)));if(!st.length)list.append(el('p',{class:'empty',text:'No starred chapters yet — tap ☆ next to a chapter title.'}));
    const nq=Object.keys(STARS.questions).length;list.append(el('button',{class:'item star-q',onclick:goStarred},el('span',{class:'tw'},el('span',{class:'t',text:`★ Starred questions (${nq})`}))));updateOverall();return;}
  if(filterDoc==='__weak'){list.append(el('div',{class:'group weakg'},'Needs review'));weak.forEach(t=>list.append(itemFor(t,q)));if(!weak.length)list.append(el('p',{class:'empty',text:'Nothing to review — all latest scores are 70% or higher.'}));updateOverall();return;}
  if(weak.length&&!q){list.append(el('div',{class:'group weakg'},`Needs review (${weak.length})`));weak.forEach(t=>list.append(itemFor(t,q)));}
  for(const d of DOCS){ if(filterDoc&&!tf&&filterDoc!==d.name)continue;
    const ts=TOPICS.filter(t=>t.doc===d.name&&(!tf||t.tier===tf)&&matches(t,q)); if(!ts.length)continue;
    const all=TOPICS.filter(t=>t.doc===d.name);const pr=all.filter(t=>SETS.some(s=>best(setKey(t.id,s.n))!=null)).length;
    const cs=lsGet('gk-collapsed',[]);const col=!q&&cs.includes(d.name);
    list.append(el('button',{class:'group gbtn','aria-expanded':String(!col),onclick:()=>{const c=lsGet('gk-collapsed',[]);lsSet('gk-collapsed',c.includes(d.name)?c.filter(x=>x!==d.name):[...c,d.name]);renderList();}},
      el('span',{class:'dot',style:`background:var(${d.v})`}),el('span',{class:'gname',text:d.name}),el('span',{class:'gcount',text:`${pr}/${all.length}`}),el('span',{class:'caret',text:col?'▸':'▾'})));
    if(!col) for(const t of ts) list.append(itemFor(t,q));
  }
  if(!list.children.length) list.append(el('p',{class:'empty',text:'No chapters or notes match your search.'}));
  if(!q)planSidebar(list);
  updateOverall();
}
function markHits(body,q){if(!q||q.length<2)return 0;const w=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);const nodes=[];while(w.nextNode())nodes.push(w.currentNode);let n=0;
  nodes.forEach(node=>{let txt=node.nodeValue,low=txt.toLowerCase(),i=low.indexOf(q);if(i<0||node.parentNode.closest('textarea'))return;const f=document.createDocumentFragment();let last=0;
    while(i>=0){f.append(txt.slice(last,i));const sp=document.createElement('span');sp.className='hit';sp.textContent=txt.slice(i,i+q.length);f.append(sp);n++;last=i+q.length;i=low.indexOf(q,last);}
    f.append(txt.slice(last));node.parentNode.replaceChild(f,node);});return n;}

// notes
function renderNotes(t){
  if(t.custom){const f=document.createDocumentFragment();f.append(cleanHTML(t.html||''));return f;}
  const out=document.createDocumentFragment(); const lines=t.notes.split('\n');
  const answers={}; lines.forEach(l=>{if(l.startsWith('@@A|')){const[,n,k,txt]=l.split('|');answers[n]={k:'ABCD'.indexOf(k),txt};}});
  let sec=null, body=null, ul=null, tbl=null, n=0, sidx=0;
  const newSec=(title,num)=>{if(sec)flushDiagrams(t,sidx,sec);sidx++;sec=el('section',{class:'sec'+(/^Remember this/i.test(title)?' sec-rem':'')});const h=el('div',{class:'sec-h'});if(num)h.append(el('span',{class:'num',text:num}));h.append(el('h3',{text:title}));sec.append(h);out.append(sec);body=sec;ul=null;tbl=null;};
  const ensure=()=>{if(!body)newSec('Overview');};
  for(const line of lines){
    if(!line)continue;
    if(line.startsWith('@@SHORT|')){out.append(el('div',{class:'short'},el('h4',{text:'Key points'}),el('p',null,rich(line.slice(8)))));continue;}
    if(line.startsWith('## ')){let h=line.slice(3).replace(/^■\s*/,'');const m=h.match(/^STEP\s+(\d+)\s+(?:(?:NEW|EXTRA)\s+)?(.*)$/i);
      if(m)newSec(m[2],m[1]); else if(/^Check yourself/i.test(h))newSec('Check yourself','✓'); else newSec(h);continue;}
    const i=line.indexOf('|'); const type=line.slice(0,i), val=line.slice(i+1);
    if(type==='@@A')continue;
    ensure();
    if(type!=='@@LI')ul=null; if(type!=='@@TR')tbl=null;
    if(type==='@@LI'){if(!ul){ul=el('ul');body.append(ul);}ul.append(el('li',null,rich(val)));}
    else if(type==='@@TR'){const cells=val.split('|');if(!tbl){const tb=el('table');tbl={tb,first:true};body.append(el('div',{class:'tbl'},tb));}
      tbl.tb.append(el('tr',null,...cells.map(c=>el(tbl.first?'th':'td',null,rich(c)))));tbl.first=false;}
    else if(type==='@@THINK')body.append(el('div',{class:'callout think'},el('b',{text:'Think of it like this'}),rich(val)));
    else if(type==='@@CODE')body.append(el('pre',{class:'code',text:val.replace(/\u2424/g,'\n')}));
    else if(type==='@@EX')body.append(el('div',{class:'callout ex'},el('b',{text:'Example'}),rich(val)));
    else if(type==='@@REM')body.append(el('div',{class:'callout rem'},el('b',{text:'Remember'}),rich(val)));
    else if(type==='@@Q'){const[num,q,...opts]=val.split('|');const ans=answers[num];
      const wrap=el('div',{class:'cq','data-ans':ans?String(ans.k):null,'data-exp':ans?ans.txt:null},el('p',{class:'q',text:`${num}. ${q}`}));const og=el('div',{class:'opts'});
      opts.forEach((o,j)=>og.append(el('button',{class:'mini',type:'button'},el('span',{class:'k',text:L[j]}),el('span',{text:o}))));
      wrap.append(og,el('div',{class:'fb'}));body.append(wrap);}
    else{const p=plain(val);
      if(/^\[\[b\]\]Example:?\s*\[\[\/b\]\]/.test(val))body.append(el('div',{class:'callout ex'},el('b',{text:'Example'}),plain(val.replace(/^\[\[b\]\]Example:?\s*\[\[\/b\]\]\s*/,''))));
      else if(/^Remember:?/.test(p))body.append(el('div',{class:'callout rem'},el('b',{text:'Remember'}),p.replace(/^Remember:?\s*/,'')));
      else body.append(el('p',null,rich(val)));}
  }
  if(sec)flushDiagrams(t,sidx,sec);
  return out;
}


function setFs(d){const v=Math.min(1.4,Math.max(0.85,Math.round((lsGet('gk-fs',1)+d)*100)/100));lsSet('gk-fs',v);const b=document.getElementById('notesBody');if(b)b.style.zoom=String(v);}
// ---------- dialogs
function modal({title,body,input,inputValue='',buttons,cls,top}){return new Promise(res=>{
  const bg=el('div',{class:'modal-bg'+(cls?' '+cls:'')}); let field=null;
  const box=el('div',{class:'modal',role:'dialog','aria-modal':'true'},top||null,el('h3',{text:title}));
  if(body) box.append(typeof body==='string'?el('p',{text:body}):body);
  if(input){field=el('textarea',{class:'field',placeholder:input});field.value=inputValue;box.append(field);}
  const was=document.activeElement,close=v=>{bg.remove();document.removeEventListener('keydown',esc);try{if(was&&was.focus&&document.body.contains(was))was.focus({preventScroll:true});}catch(e){}res(v);};
  const esc=e=>{if(e.key==='Escape'){close(null);return;}if(e.key!=='Tab')return;const f=[...box.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&x.offsetParent);if(!f.length)return;const a=f[0],z=f[f.length-1];if(!box.contains(document.activeElement)){e.preventDefault();a.focus();}else if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}};
  box.append(el('div',{class:'acts'},...buttons.map(b=>el('button',{class:'btn '+(b.primary?'primary':''),onclick:()=>close(b.value==='__input'?(field?field.value:''):b.value)},b.label))));
  bg.append(box);bg.addEventListener('click',e=>{if(e.target===bg)close(null);});document.addEventListener('keydown',esc);document.body.append(bg);
  setTimeout(()=>(field||box.querySelector('.btn.primary')||box).focus(),30);});}
const ask=(t,b,ok='OK')=>modal({title:t,body:b,buttons:[{label:'Cancel',value:false},{label:ok,value:true,primary:true}]});
const tell=(t,b)=>modal({title:t,body:b,buttons:[{label:'OK',value:true,primary:true}]});
async function saveBlob(filename,blob){if(isNative())return nativeSave(filename,blob);
  if(!downloads){if(HOSTED){tell('Download not available','Downloads aren’t available here.');return false;}
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);return true;}
  try{await downloads.save({filename,data:blob});return true;}
  catch(e){if(e&&e.code!=='declined')tell('Download didn’t complete',e&&e.code==='host_unavailable'?'This app can’t save files. Open the page in a browser to download.':'Please try again in a moment.');return false;}}

// ---------- personal notes, highlights and edits
store.notes=lsGet('gk-notes',{}); store.notesCol=null;
const ALLOW_TAGS={PRE:1,CODE:1,IMG:1,FIGURE:1,FIGCAPTION:1,DIV:1,SECTION:1,P:1,UL:1,OL:1,LI:1,STRONG:1,B:1,EM:1,I:1,U:1,MARK:1,SPAN:1,H3:1,H4:1,TABLE:1,TBODY:1,THEAD:1,TR:1,TD:1,TH:1,BUTTON:1,BR:1};
const ALLOW_CLASS=new Set(['sec-rem','hg','hb','hp','code','short','sec','sec-h','num','callout','think','ex','rem','tbl','cq','q','opts','mini','k','fb','anno','diagram','dg-user','dg-view','dg-title','dg-cap']);
function cleanNode(n){
  if(n.nodeType===3) return document.createTextNode(n.nodeValue);
  if(n.nodeType!==1) return null;
  const tag=n.tagName; if(!ALLOW_TAGS[tag]){const f=document.createDocumentFragment();n.childNodes.forEach(c=>{const x=cleanNode(c);if(x)f.append(x);});return f;}
  const e=document.createElement(tag==='I'?'em':tag);
  const cls=(n.getAttribute('class')||'').split(/\s+/).filter(c=>ALLOW_CLASS.has(c)); if(cls.length)e.className=cls.join(' ');
  if(tag==='FIGURE')e.setAttribute('contenteditable','false');
  if(tag==='IMG'){const src=n.getAttribute('src')||'';if(!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(src))return document.createDocumentFragment();e.setAttribute('src',src);e.setAttribute('alt',(n.getAttribute('alt')||'').slice(0,200));e.setAttribute('loading','lazy');return e;}
  for(const a of ['data-ans','data-exp','data-note','colspan','data-kind','data-code','data-title','data-caption','data-src','data-dir','data-cid']){const v=n.getAttribute(a);if(v!=null)e.setAttribute(a,String(v).slice(0,a==='data-code'||a==='data-src'?60000:2000));}
  if(tag==='BUTTON')e.type='button';
  n.childNodes.forEach(c=>{const x=cleanNode(c);if(x)e.append(x);});return e;}
function cleanHTML(html){const d=new DOMParser().parseFromString('<div>'+html+'</div>','text/html');const f=document.createDocumentFragment();d.body.firstChild.childNodes.forEach(c=>{const x=cleanNode(c);if(x)f.append(x);});return f;}
function serialize(container){const c=container.cloneNode(true);c.querySelectorAll('.ed-ui').forEach(v=>v.remove());c.querySelectorAll('mark.nsh').forEach(m=>m.replaceWith(...m.childNodes));c.querySelectorAll('.ed-pick,.ed-card').forEach(v=>v.classList.remove('ed-pick','ed-card'));c.querySelectorAll('[contenteditable]').forEach(v=>v.removeAttribute('contenteditable'));c.querySelectorAll('.dg-view').forEach(v=>v.replaceChildren());c.querySelectorAll('.dg-tools').forEach(v=>v.remove());c.querySelectorAll('span.hit').forEach(h=>h.replaceWith(document.createTextNode(h.textContent)));c.normalize();c.querySelectorAll('.mini').forEach(b=>{b.classList.remove('ok','no');b.removeAttribute('disabled');});c.querySelectorAll('.fb').forEach(f=>f.textContent='');return c.innerHTML;}
let saveTimer=null,saveRun=null;
function noteRec(id){return store.notes[id]||(store.notes[id]={});}
function persistNote(id,immediate){clearTimeout(saveTimer);const run=async()=>{saveRun=null;store.notes[id].updated=new Date().toISOString();lsSet('gk-notes',store.notes);
    const st=document.getElementById('saveState');if(st)st.textContent='Saved';
    if(store.notesCol){try{await store.notesCol.doc(id).set(store.notes[id]);}catch(e){}}};
  if(immediate)run();else{const st=document.getElementById('saveState');if(st)st.textContent='Saving…';saveRun=run;saveTimer=setTimeout(run,700);}}
function saveBody(id,body){noteRec(id).html=serialize(body);persistNote(id);}
function bindNotes(body,id){
  body.querySelectorAll('.cq').forEach(cq=>{const k=cq.getAttribute('data-ans'),exp=cq.getAttribute('data-exp')||'';const btns=[...cq.querySelectorAll('.mini')];const fb=cq.querySelector('.fb');
    btns.forEach((b,j)=>{b.onclick=()=>{if(body.isContentEditable||cq.parentNode.isContentEditable||k==null)return;btns.forEach((x,i)=>{x.disabled=true;if(i===+k)x.classList.add('ok');else if(i===j)x.classList.add('no');});
      if(fb)fb.replaceChildren(el('strong',{text:j===+k?'Correct. ':`Answer: ${L[+k]}. `}),exp);};});});
  body.querySelectorAll('mark.anno').forEach(m=>{m.onclick=e=>{if(m.isContentEditable)return;e.stopPropagation();showNotePop(m,body,id);};});
}
function closePop(){document.querySelectorAll('.pop').forEach(p=>p.remove());}
function place(elm,rect){const top=rect.bottom+window.scrollY+8,left=Math.max(8,Math.min(rect.left+window.scrollX,document.documentElement.clientWidth-elm.offsetWidth-8));elm.style.top=top+'px';elm.style.left=left+'px';}
function showNotePop(m,body,id){closePop();const pop=el('div',{class:'pop'},el('div',{text:m.getAttribute('data-note')||''}),
  el('div',{class:'acts'},el('button',{class:'btn sm',onclick:async()=>{closePop();const v=await modal({title:'Edit note',input:'Your note',inputValue:m.getAttribute('data-note')||'',buttons:[{label:'Cancel',value:null},{label:'Save',value:'__input',primary:true}]});if(v!=null&&v.trim()){m.setAttribute('data-note',v.trim());saveBody(id,body);}}},'Edit'),
    el('button',{class:'btn sm',onclick:()=>{closePop();unwrap(m);saveBody(id,body);}},'Delete')));
  document.body.append(pop);place(pop,m.getBoundingClientRect());}
function unwrap(m){const p=m.parentNode;while(m.firstChild)p.insertBefore(m.firstChild,m);p.removeChild(m);p.normalize();}
function textNodesIn(range){const root=range.commonAncestorContainer.nodeType===3?range.commonAncestorContainer.parentNode:range.commonAncestorContainer;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>range.intersectsNode(n)&&n.nodeValue.trim()?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT});const out=[];while(w.nextNode())out.push(w.currentNode);return out;}
function wrapRange(range,cls,note){const nodes=textNodesIn(range);const marks=[];
  nodes.forEach(n=>{if(n.parentNode.closest&&n.parentNode.closest('mark'))return;let start=0,end=n.nodeValue.length;
    if(n===range.startContainer)start=range.startOffset;if(n===range.endContainer)end=range.endOffset;if(end<=start)return;
    let target=n;if(start>0)target=target.splitText(start);if(end-start<target.nodeValue.length)target.splitText(end-start);
    const m=document.createElement('mark');if(cls)m.className=cls;if(note)m.setAttribute('data-note',note);target.parentNode.insertBefore(m,target);m.append(target);marks.push(m);});
  return marks;}
let selCtx=null;
const selbar=document.getElementById('selbar');
const TOUCH=matchMedia('(hover:none), (pointer:coarse)').matches;
let selHideT=null,selChT=null;
function hideSel(){clearTimeout(selHideT);selbar.classList.remove('show');selCtx=null;}
function softHide(){clearTimeout(selHideT);selHideT=setTimeout(()=>{selbar.classList.remove('show');selCtx=null;},TOUCH?600:150);}
if(TOUCH)selbar.classList.add('touch');
document.addEventListener('mouseup',()=>setTimeout(checkSel,10));
document.addEventListener('keyup',e=>{if(e.shiftKey||e.key.startsWith('Arrow'))checkSel();});
document.addEventListener('touchend',e=>{if(!e.target.closest('#selbar'))setTimeout(checkSel,250);});
document.addEventListener('selectionchange',()=>{clearTimeout(selChT);selChT=setTimeout(checkSel,TOUCH?180:60);});
document.addEventListener('mousedown',e=>{if(!e.target.closest('.pop'))closePop();});
function checkSel(){if(typeof ED!=='undefined'&&(ED.card||ED.whole)){selbar.classList.remove('show');return;}const sel=window.getSelection();const body=document.getElementById('notesBody');
  if(!body||!sel||sel.isCollapsed||!sel.rangeCount){softHide();return;}
  const r=sel.getRangeAt(0);if(!body.contains(r.commonAncestorContainer)||!sel.toString().trim()){softHide();return;}
  document.querySelectorAll('.ed-snack').forEach(x=>x.remove());clearTimeout(selHideT);selCtx={range:r.cloneRange(),body,text:sel.toString()};selbar.classList.add('show');
  const cnt=selbar.querySelector('.selcount');if(cnt){const w=sel.toString().trim().split(/\s+/).length;cnt.textContent=w+' word'+(w>1?'s':'')+' selected';}
  if(TOUCH){selbar.style.top='';selbar.style.left='';return;}
  const rect=r.getBoundingClientRect();
  selbar.style.top=(rect.top+window.scrollY-selbar.offsetHeight-8)+'px';selbar.style.left=Math.max(8,rect.left+window.scrollX+rect.width/2-selbar.offsetWidth/2)+'px';}
selbar.addEventListener('mousedown',e=>e.preventDefault());
selbar.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')e.preventDefault();});
selbar.addEventListener('click',async e=>{const btn=e.target.closest('button');const act=btn&&btn.getAttribute('data-act');if(!act||!selCtx)return;
  {const ls=window.getSelection();if(ls&&!ls.isCollapsed&&ls.rangeCount&&selCtx.body.contains(ls.getRangeAt(0).commonAncestorContainer)&&ls.toString().trim().length>=selCtx.text.trim().length){selCtx.range=ls.getRangeAt(0).cloneRange();}}
  const{range,body}=selCtx;const id=current;hideSel();
  if(act==='ai'){const q=(range.toString().trim()||'');window.getSelection().removeAllRanges();openAI(q,id);return;}
  if(act==='edit'){const c=cardOf(range.startContainer);if(c&&c.matches(CARD_SEL)){const q=document.createRange();q.selectNodeContents(c);q.setEnd(range.startContainer,range.startOffset);const a=[range.startContainer,range.startOffset,range.endContainer,range.endOffset];edStart(c,q.toString().length);if(cardOf(a[2])===c&&a[0].isConnected&&a[2].isConnected)try{getSelection().setBaseAndExtent(...a);}catch(e){}}else edWhole();return;}
  if(act==='hl'){wrapRange(range,'',null);}
  else if(act==='note'){const v=await modal({title:'Add a note',body:'“'+range.toString().slice(0,120)+(range.toString().length>120?'…':'')+'”',input:'Write your note',buttons:[{label:'Cancel',value:null},{label:'Add note',value:'__input',primary:true}]});
    if(v==null||!v.trim())return; wrapRange(range,'anno',v.trim());}
  else if(act==='clear'){body.querySelectorAll('mark').forEach(m=>{if(range.intersectsNode(m))unwrap(m);});}
  window.getSelection().removeAllRanges();bindNotes(body,id);saveBody(id,body);});

// generation
function buildPrompt(t,s){
  const others=SETS.filter(x=>x.n!==s.n).map(x=>getSet(setKey(t.id,x.n))).filter(Boolean).flatMap(x=>x.questions.map(q=>q.q));
  return `You are writing a multiple-choice practice test for an adult in India who wants a better general knowledge.

Topic: ${t.id} — ${t.title}
Document: ${t.doc}
This is Set ${s.n} (${s.name}) of ${SETS.length}. Focus: ${s.focus}

Write exactly 20 questions:
- ${s.concept} "concept" questions (direct knowledge and understanding), and
- ${s.scenario} "scenario" questions: each starts with a short, realistic workplace situation (for example a news story, a family talk, a trip, a purchase or a public debate) in 2–3 sentences, then asks what is happening, the most likely cause, or what a well-informed person would think or do next.

Rules:
- Base every question ONLY on the study notes below. Cover different parts of the notes.
- Exactly 4 options per question and exactly one correct option. Wrong options must be plausible.
- Spread the correct answer evenly across positions 0, 1, 2 and 3.
- No "all of the above" or "none of the above". Keep options similar in length.
- The explanation (1–2 sentences) says why the correct option is right, in plain words.
${others.length?'- Do not repeat or closely reword these questions from the other sets:\n'+others.map(x=>'  • '+x).join('\n'):''}

Reply with only JSON in this shape:
{"questions":[{"type":"concept","q":"question text","options":["...","...","...","..."],"answer":0,"explanation":"..."}]}

STUDY NOTES:
${t.custom?(PLAIN[t.id]||'').slice(0,14000):t.notes.split('\n').filter(l=>!l.startsWith('@@Q|')&&!l.startsWith('@@A|')).map(l=>plain(l.replace(/^@@\w+\|/,'').replace(/\|/g,' — '))).join('\n')}`;
}
function cleanQs(raw){const arr=Array.isArray(raw)?raw:(raw&&raw.questions)||[];
  return arr.filter(q=>q&&typeof q.q==='string'&&Array.isArray(q.options)&&q.options.length===4&&Number.isInteger(Number(q.answer))&&+q.answer>=0&&+q.answer<4)
   .map(q=>({type:q.type==='scenario'?'scenario':'concept',q:String(q.q),options:q.options.map(String),answer:+q.answer,explanation:String(q.explanation||'')})).slice(0,20);}
const ERR={not_granted:'Claude access wasn’t allowed, so this set can’t be created.',rate_limited:'Too many requests right now. Try again in a minute.',invalid_json:'The set came back incomplete. Try again.',cancelled:'Stopped.'};
let genMsg='';
function aiReady(){return (AI.provider==='gemini'&&!!AI.key)||(AI.provider==='groq'&&!!AI.groqKey)||(AI.provider==='claude'&&!!sample)||(!AI.key&&!AI.groqKey&&!!sample);}
function balanceAnswers(qs){const pos=[];qs.forEach((_,i)=>pos.push(i%4));for(let i=pos.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pos[i],pos[j]]=[pos[j],pos[i]];}
  return qs.map((q,i)=>{const correct=q.options[q.answer];const others=q.options.filter((_,k)=>k!==q.answer);const opts=[...others];opts.splice(pos[i],0,correct);return {...q,options:opts,answer:pos[i]};});}
function parseJSONLoose(txt){const m=String(txt||'').match(/\{[\s\S]*\}|\[[\s\S]*\]/);if(!m)throw{code:'invalid_json'};try{return JSON.parse(m[0]);}catch(e){throw{code:'invalid_json'};}}
async function generate(t,s){
  if(!aiReady()){genMsg='Add a Gemini or Groq key in ✦ Ask AI → Settings to create AI question sets.';render();return false;}
  busy={key:setKey(t.id,s.n),ctl:new AbortController(),count:0};genMsg='';render();
  try{let qs;const useClaude=AI.provider==='claude'||(!AI.key&&!AI.groqKey);
    if(useClaude){const res=await sample.json(buildPrompt(t,s),{signal:busy.ctl.signal,modelTier:'default',onText:({text})=>{const c=(text.match(/"explanation"/g)||[]).length;if(c!==busy.count){busy.count=c;const st=document.getElementById('gen-'+s.n);if(st)st.textContent=`Writing… ${Math.min(c,20)}/20`;}}});qs=cleanQs(res);}
    else{const txt=await aiOnce('You write accurate multiple-choice practice questions from study notes. Reply with JSON only.',buildPrompt(t,s),{maxTokens:8000,temperature:0.5,signal:busy.ctl.signal});qs=cleanQs(parseJSONLoose(txt));}
    qs=qs.filter(q=>new Set(q.options.map(o=>o.trim().toLowerCase())).size===4);
    if(qs.length<12)throw{code:'invalid_json'};
    qs=balanceAnswers(qs);
    await saveSet(setKey(t.id,s.n),{topic:t.id,title:t.title,doc:t.doc,set:s.n,created:new Date().toISOString(),generated:true,provider:useClaude?'claude':AI.provider,questions:qs});
    busy=null;renderList();render();toast(`${s.name} test ready · ${qs.length} questions`);return true;
  }catch(e){busy=null;genMsg=e&&e.name==='AbortError'?'Stopped.':e&&e.msg==='blocked'?(HOSTED?'This page can’t reach Gemini or Groq from inside Claude. Use your GitHub site, or choose Claude in ✦ Ask AI → Settings.':'Couldn’t reach the AI service. Check your connection.'):(e&&e.msg)||ERR[e&&e.code]||'Couldn’t create the set. Try again.';render();return false;}
}
async function regenOne(t,s,qi){const k=setKey(t.id,s.n);const set=getSet(k);if(!set)return null;const old=set.questions[qi];
  const prompt=`Write ONE new ${old.type} multiple-choice question for Set ${s.n} (${s.name}) on the topic "${t.title}", different from these existing questions:\n${set.questions.map(q=>'- '+q.q).join('\n')}\nRules: 4 options, exactly one correct, plausible distractors, short explanation.\nReply with JSON only: {"questions":[{"type":"${old.type}","q":"...","options":["...","...","...","..."],"answer":0,"explanation":"..."}]}\n\nSTUDY NOTES:\n${t.custom?(PLAIN[t.id]||'').slice(0,12000):(PLAIN[t.id]||'').slice(0,12000)}`;
  let txt;if(AI.provider==='claude'||(!AI.key&&!AI.groqKey)){const r=await sample.json(prompt,{modelTier:'quick'});txt=JSON.stringify(r);}else txt=await aiOnce('You write accurate multiple-choice practice questions. Reply with JSON only.',prompt,{maxTokens:1200,temperature:0.7});
  const q=balanceAnswers(cleanQs(parseJSONLoose(txt)).slice(0,1))[0];if(!q)throw{code:'invalid_json'};const qs=[...set.questions];qs[qi]=q;await saveSet(k,{...set,questions:qs,updated:new Date().toISOString()});return q;}
async function reviewSet(t,s){const k=setKey(t.id,s.n);
  const draw=()=>{const set=getSet(k);const list=el('div',{class:'rv-list'});
    set.questions.forEach((q,i)=>{const row=el('div',{class:'rv-q'},el('div',{class:'rv-h'},el('b',{text:`${i+1}. `}),el('span',{text:q.q})),
      el('ol',{type:'A'},...q.options.map((o,j)=>el('li',{class:j===q.answer?'ok':'',text:o}))),el('p',{class:'muted',text:q.explanation}),
      el('div',{class:'rv-a'},el('button',{class:'btn sm',onclick:async e=>{const b=e.target;b.disabled=true;b.textContent='Writing…';try{await regenOne(t,s,i);draw();}catch(err){b.disabled=false;b.textContent='Try again';toast(err&&err.msg==='blocked'?'Can’t reach the AI here':(err&&err.msg)||'Couldn’t regenerate');}}},'↻ Regenerate'),
        el('button',{class:'btn sm ghost',onclick:async()=>{const cur=getSet(k);if(cur.questions.length<=5){toast('Keep at least 5 questions');return;}const qs=cur.questions.filter((_,x)=>x!==i);await saveSet(k,{...cur,questions:qs});draw();}},'Delete')));
      list.append(row);});
    box.replaceChildren(el('p',{class:'muted',text:`${set.questions.length} questions · regenerate any question you don’t like.`}),list);};
  const box=el('div',{class:'rv-box'});draw();
  await modal({title:`Review Set ${s.n} · ${s.name}`,body:box,buttons:[{label:'Done',value:true,primary:true}]});render();}

// views
function render(){markView();if(chGate())return;document.body.classList.remove('ed-mode');closePop();closeTextSize();if(view!=='topic'){exitFocus(true);if(NSQ)nsClose();} if(typeof TP!=='undefined'&&TP&&(view!=='topic'||tab!=='notes'||current!==TP.id))stopListen(); if(view==='quiz'&&quiz) return quiz.done?renderResult():renderQuestion(); if(view==='labs') return renderLabs(); if(view==='backup') return renderBackup(); if(view==='starred') return renderStarred(); if(view==='interview') return renderInterviewHub(); if(view==='setview'&&SV) return renderSetView(); if(view==='progress') return renderProgress(); if(view==='revise'&&RV) return renderRevise(); if(view==='home') return renderHome(); if(view==='learn') return renderLearn(); if(view==='account') return renderAccount(); if(view==='look') return renderLook(); if(view==='settings') return renderSettings(); if(view==='signin') return renderSignIn(); if(view==='import') return renderImport(); if(view==='plan'&&PS.enabled) return renderPlan(); if(view==='plan')view='topic'; renderTopic(); afterTopic(); }
function answerQ(j){if(!quiz||quiz.done||quiz.answers[quiz.i]!=null)return;quiz.answers[quiz.i]=j;try{buzz(j===quiz.set.questions[quiz.i].answer);}catch(e){}render();}
function explainWithAI(t,q,my){const quote=`Practice question (${q.type}): ${q.q}\n`+q.options.map((o,j)=>`${L[j]}. ${o}`).join('\n')+`\nCorrect answer: ${L[q.answer]}`+(my!=null?`\nMy answer: ${L[my]}${my===q.answer?' (correct)':' (wrong)'}`:'');
  openAI(quote,t.id);sendAI(`Explain this question for me. Say why option ${L[q.answer]} is correct and the logic behind it, then go through each of the other options and explain why it is not correct.${my!=null&&my!==q.answer?` I chose ${L[my]}, so explain clearly where my thinking went wrong.`:''} Finish with a short real-world example and a one-line tip to remember.`);}
function startQuiz(t,s){const set=getSet(setKey(t.id,s.n));quiz={t,s,set,i:0,answers:new Array(set.questions.length).fill(null),done:false,onlyWrong:false};view='quiz';render();window.scrollTo(0,0);}
async function submit(){
  const n=quiz.set.questions.length,a=quiz.answers.filter(x=>x!=null).length;
  if(a<n&&!(await ask('Submit now?',`${n-a} question${n-a>1?'s are':' is'} unanswered.`,'Submit')))return;
  const correct=quiz.answers.filter((x,i)=>x===quiz.set.questions[i].answer).length;
  quiz.pct=Math.round(correct/n*100);quiz.correct=correct;quiz.done=true;recordAnswers(quiz);if(quiz.custom&&quiz.custom.onSubmit)quiz.custom.onSubmit(quiz);
  await saveAttempt({ts:Date.now(),date:new Date().toISOString(),key:setKey(quiz.t.id,quiz.s.n),topic:quiz.t.id,title:quiz.t.title,doc:quiz.t.doc,set:quiz.s.n,correct,total:n,pct:quiz.pct,answers:quiz.answers});
  renderList();render();window.scrollTo(0,0);
}
document.addEventListener('keydown',e=>{
  if(view!=='quiz'||!quiz||quiz.done||e.target.tagName==='INPUT')return;
  const n=quiz.set.questions.length, k=e.key.toUpperCase();
  if(document.querySelector('.modal-bg')||document.getElementById('aip').classList.contains('open'))return;
  if('1234'.includes(k)&&k.length===1){answerQ(+k-1);}
  else if('ABCD'.includes(k)&&k.length===1){answerQ('ABCD'.indexOf(k));}
  else if(e.key==='ArrowRight'&&quiz.i<n-1){quiz.i++;render();}
  else if(e.key==='ArrowLeft'&&quiz.i>0){quiz.i--;render();}
});

// ---------- document export (Word / PDF)
function topicBody(t){const c=document.createElement('div');const rec=store.notes[t.id];if(rec&&rec.html)c.append(cleanHTML(rec.html));else c.append(renderNotes(t));return c;}
function runsOf(node,fl={}){const out=[];
  node.childNodes.forEach(n=>{
    if(n.nodeType===3){const t=n.nodeValue.replace(/\u200b/g,'').replace(/\s+/g,' ');if(t)out.push({t,b:!!fl.b,i:!!fl.i,u:!!fl.u,hl:!!fl.hl});return;}
    if(n.nodeType!==1)return; const tg=n.tagName;
    if(tg==='BR'){out.push({t:' '});return;}
    const f={...fl}; if(tg==='STRONG'||tg==='B')f.b=true; if(tg==='EM'||tg==='I')f.i=true; if(tg==='MARK')f.hl=true;if(tg==='U')f.u=true;
    out.push(...runsOf(n,f));if(tg==='P'||tg==='LI'||tg==='DIV')out.push({t:' '});
    if(tg==='MARK'&&n.classList.contains('anno')&&n.getAttribute('data-note'))out.push({t:' [My note: '+n.getAttribute('data-note')+']',note:true});
  });return out;}
const txt=n=>n.textContent.replace(/\s+/g,' ').trim();
function blocksFor(docName){const B=[];B.push({k:'title',t:docName});
  TOPICS.filter(t=>t.doc===docName).forEach((t,ti)=>{
    B.push({k:'h1',t:`${t.id}  ${t.title.replace(/^FINALE:\s*/,'Finale: ')}`,brk:ti>0});
    const walk=(node)=>{[...node.children].forEach(ch=>{const c=ch.classList;
      if(c.contains('short')){{const cl=ch.cloneNode(true),h=cl.querySelector('h4');const lb=h?txt(h):'Key points';if(h)h.remove();cl.querySelectorAll('li').forEach((li,i)=>li.prepend(li.parentNode.tagName==='OL'?([...li.parentNode.children].indexOf(li)+1)+'. ':'• '));const ims=[...cl.querySelectorAll('.tbl,figure,img')];ims.forEach(x=>x.remove());B.push({k:'callout',label:lb,runs:runsOf(cl),tone:'key'});ims.forEach(x=>{if(x.tagName==='IMG')B.push({k:'img',kind:'raster',code:x.getAttribute('src')||'',title:'',caption:''});else block(x);});}}
      else if(c.contains('sec')){const h=ch.querySelector('.sec-h');if(h){const num=h.querySelector('.num');const ht=h.querySelector('h3');B.push({k:'h2',t:(num&&/\d/.test(num.textContent)?'Step '+num.textContent.trim()+': ':'')+(ht?txt(ht):'')});}
        [...ch.children].forEach(x=>{if(x.classList.contains('sec-h'))return;block(x);});}
      else block(ch);});};
    const block=(x)=>{const c=x.classList,tg=x.tagName;if(tg==='PRE'){x.textContent.split('\n').forEach(l=>{if(l.trim())B.push({k:'p',runs:[{t:l}]});});return;}
      if(tg==='P'&&!(x.querySelector('img')&&!txt(x))){const r=runsOf(x);if(r.length)B.push({k:'p',runs:r});}
      else if(tg==='UL'||tg==='OL'){[...x.children].forEach((li,i)=>B.push({k:'li',n:tg==='OL'?i+1:0,runs:runsOf(li)}));}
      else if(c.contains('callout')){const lab=x.querySelector('b');const lbl=lab?txt(lab):'';const cl=x.cloneNode(true);const lb2=cl.querySelector('b');if(lb2)lb2.remove();B.push({k:'callout',label:lbl,runs:runsOf(cl),tone:c.contains('think')?'think':c.contains('rem')?'rem':'ex'});}
      else if(c.contains('tbl')||tg==='TABLE'){const tb=tg==='TABLE'?x:x.querySelector('table');if(tb)B.push({k:'table',rows:[...tb.querySelectorAll('tr')].map(tr=>[...tr.children].map(td=>txt(td)))});}
      else if(tg==='P'&&x.querySelector('img')&&!txt(x)){x.querySelectorAll('img').forEach(im=>B.push({k:'img',kind:'raster',code:im.getAttribute('src')||'',title:'',caption:''}));}
      else if(tg==='FIGURE'&&c.contains('diagram')){B.push({k:'img',kind:x.getAttribute('data-kind'),code:x.getAttribute('data-code')||'',title:x.getAttribute('data-title')||'',caption:x.getAttribute('data-caption')||''});}
      else if(c.contains('cq')){const q=x.querySelector('.q');B.push({k:'p',runs:[{t:q?txt(q):'',b:true}]});
        [...x.querySelectorAll('.mini')].forEach((m,j)=>{const sp=m.querySelectorAll('span');B.push({k:'opt',t:`${L[j]}. ${sp[1]?txt(sp[1]):txt(m)}`});});
        const k=x.getAttribute('data-ans');if(k!=null)B.push({k:'p',runs:[{t:`Answer: ${L[+k]}. `,b:true,i:true},{t:x.getAttribute('data-exp')||'',i:true}]});}
      else if(c.contains('sec')||tg==='DIV'||tg==='SECTION'){walk(x);}
      else {const r=runsOf(x,/^H[34]$/.test(tg)?{b:true}:{});if(r.length&&txt(x))B.push({k:'p',runs:r});}};
    const mine=(store.notes[t.id]||{}).mine; if(mine&&mine.trim()){const ls=mine.split(/\n+/).filter(l=>l.trim());ls.forEach((l,i)=>B.push({k:'callout',label:i===0?'My notes':'',runs:[{t:l}],tone:'mine'}));}
    walk(topicBody(t));
  });return B;}
// DOCX
const xe=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
function wRun(r){let p='';if(r.b)p+='<w:b/>';if(r.i||r.note)p+='<w:i/>';if(r.u)p+='<w:u w:val="single"/>';if(r.note)p+='<w:color w:val="1A7F4B"/>';if(r.hl)p+='<w:highlight w:val="yellow"/>';
  return `<w:r>${p?'<w:rPr>'+p+'</w:rPr>':''}<w:t xml:space="preserve">${xe(r.t)}</w:t></w:r>`;}
function wPara(content,{style,ind,shade,brk,spacingAfter}={}){let pp='';if(style)pp+=`<w:pStyle w:val="${style}"/>`;if(brk)pp+='<w:pageBreakBefore/>';
  if(shade)pp+=`<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>`;if(ind)pp+=`<w:ind w:left="${ind}" w:hanging="${ind>360?280:0}"/>`;if(spacingAfter!=null)pp+=`<w:spacing w:after="${spacingAfter}"/>`;
  return `<w:p>${pp?'<w:pPr>'+pp+'</w:pPr>':''}${content}</w:p>`;}
async function buildDocx(docName){const B=await resolveImages(blocksFor(docName));const IMGS=[];const SH={key:'EDF1FF',think:'F3EEFF',ex:'EAF4FD',rem:'FFF5DF',mine:'E6F6EE'};let body='';
  for(const b of B){
    if(b.k==='title'){body+=wPara(wRun({t:docName}),{style:'Title'});body+=wPara(wRun({t:'Study notes — exported from Study Hub on '+new Date().toLocaleDateString(),i:true}));}
    else if(b.k==='h1')body+=wPara(wRun({t:b.t}),{style:'Heading1',brk:b.brk});
    else if(b.k==='h2')body+=wPara(wRun({t:b.t}),{style:'Heading2'});
    else if(b.k==='p')body+=wPara(b.runs.map(wRun).join(''));
    else if(b.k==='li')body+=wPara(wRun({t:b.n?b.n+'.\t':'•\t'})+b.runs.map(wRun).join(''),{ind:540});
    else if(b.k==='opt')body+=wPara(wRun({t:b.t}),{ind:360,spacingAfter:40});
    else if(b.k==='callout')body+=wPara(wRun({t:b.label?b.label+': ':'',b:true})+b.runs.map(wRun).join(''),{shade:SH[b.tone]||'F1F3F8'});
    else if(b.k==='img'){if(b.title)body+=wPara(wRun({t:b.title,b:true}),{spacingAfter:60});
      if(b.failed){body+=wPara(wRun({t:'[Diagram could not be exported]',i:true}));continue;}
      const n=IMGS.length+1;IMGS.push(b);const maxW=6.3*914400;let cx=Math.round(b.w*9525),cy=Math.round(b.h*9525);if(cx>maxW){cy=Math.round(cy*maxW/cx);cx=maxW;}
      body+=`<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Diagram ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="diagram${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
      if(b.caption)body+=wPara(wRun({t:b.caption,i:true}));}
    else if(b.k==='table'){const cols=Math.max(...b.rows.map(r=>r.length));
      body+='<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(x=>`<w:${x} w:val="single" w:sz="4" w:space="0" w:color="C9CED8"/>`).join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+'<w:gridCol/>'.repeat(cols)+'</w:tblGrid>';
      b.rows.forEach((r,ri)=>{body+='<w:tr>';for(let i=0;i<cols;i++){body+='<w:tc><w:tcPr>'+(ri===0?'<w:shd w:val="clear" w:color="auto" w:fill="F1F3F8"/>':'')+'</w:tcPr>'+wPara(wRun({t:r[i]||'',b:ri===0}),{spacingAfter:0})+'</w:tc>';}body+='</w:tr>';});
      body+='</w:tbl>'+wPara('');}
  }
  const docXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="200"/></w:pPr><w:rPr><w:b/><w:color w:val="1F2A44"/><w:sz w:val="48"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="160"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="3B5BDB"/><w:sz w:val="34"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="141824"/><w:sz w:val="26"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
  const zip=new JSZip();
  zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+IMGS.map((b,i)=>`<Relationship Id="rIdImg${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/diagram${i+1}.png"/>`).join('')+'</Relationships>');
  IMGS.forEach((b,i)=>zip.file(`word/media/diagram${i+1}.png`,b.url.split(',')[1],{base64:true}));
  zip.file('word/document.xml',docXml); zip.file('word/styles.xml',styles);
  return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});}
// PDF
const CP1252='€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const PMAP={'₹':'Rs ','→':'->','←':'<-','↔':'<->','≤':'<=','≥':'>=','≠':'!=','✓':'v','✔':'v','✗':'x','✕':'x','■':'-','★':'*','−':'-','‑':'-','\u00A0':' ','\u2009':' ','\u202F':' ','≈':'~'};
const pdfSafe=s=>[...String(s)].map(ch=>{const c=ch.charCodeAt(0);if(c<256||CP1252.includes(ch))return ch;return PMAP[ch]!==undefined?PMAP[ch]:'?';}).join('');
async function buildPdf(docName){const B0=await resolveImages(blocksFor(docName));const{jsPDF}=window.jspdf;const pdf=new jsPDF({unit:'pt',format:'a4'});const W=pdf.internal.pageSize.getWidth(),H=pdf.internal.pageSize.getHeight(),M=50,CW=W-2*M;let y=M;
  const need=h=>{if(y+h>H-M){pdf.addPage();y=M;}};
  const TONE={key:[237,241,255],think:[243,238,255],ex:[234,244,253],rem:[255,245,223],mine:[230,246,238]};
  function layout(runs,size,width){const lines=[];let line=[],lw=0;pdf.setFontSize(size);
    const words=[];runs.forEach(r=>{pdfSafe(r.t).split(/(\s+)/).forEach(w=>{if(w)words.push({...r,t:w});});});
    for(const w of words){pdf.setFont('helvetica',w.b&&(w.i||w.note)?'bolditalic':w.b?'bold':(w.i||w.note)?'italic':'normal');let ww=pdf.getTextWidth(w.t);
      if(/^\s+$/.test(w.t)){ww=Math.max(ww,size*0.33);if(line.length){line.push({...w,w:ww});lw+=ww;}continue;}
      if(lw+ww>width&&line.length){while(line.length&&/^\s+$/.test(line[line.length-1].t))line.pop();lines.push(line);line=[];lw=0;}
      line.push({...w,w:ww});lw+=ww;}
    if(line.length)lines.push(line);return lines;}
  function drawLines(lines,x,size,lh){for(const ln of lines){need(lh);let cx=x;for(const w of ln){pdf.setFont('helvetica',w.b&&(w.i||w.note)?'bolditalic':w.b?'bold':(w.i||w.note)?'italic':'normal');pdf.setFontSize(size);
      if(w.hl){pdf.setFillColor(255,229,143);pdf.rect(cx,y-size*0.82,w.w,size*1.08,'F');}
      if(w.note)pdf.setTextColor(26,127,75);else pdf.setTextColor(30,34,44);pdf.text(w.t,cx,y);cx+=w.w;}y+=lh;}pdf.setTextColor(30,34,44);}
  const SIZE=10.5,LH=15;
  const B=B0;
  for(const b of B){
    if(b.k==='title'){pdf.setFont('helvetica','bold');pdf.setFontSize(26);pdf.setTextColor(31,42,68);pdf.text(pdfSafe(docName),M,y+20);y+=44;pdf.setFont('helvetica','italic');pdf.setFontSize(10);pdf.setTextColor(107,115,133);pdf.text('Study notes - exported from Study Hub on '+new Date().toLocaleDateString(),M,y);y+=24;}
    else if(b.k==='h1'){if(b.brk){pdf.addPage();y=M;}else need(40);pdf.setFont('helvetica','bold');pdf.setFontSize(17);pdf.setTextColor(59,91,219);const ls=pdf.splitTextToSize(pdfSafe(b.t),CW);ls.forEach(l=>{need(22);pdf.text(l,M,y+6);y+=22;});y+=6;}
    else if(b.k==='h2'){need(34);y+=8;pdf.setFont('helvetica','bold');pdf.setFontSize(12.5);pdf.setTextColor(20,24,36);pdf.splitTextToSize(pdfSafe(b.t),CW).forEach(l=>{need(18);pdf.text(l,M,y);y+=18;});y+=2;}
    else if(b.k==='p'){drawLines(layout(b.runs,SIZE,CW),M,SIZE,LH);y+=5;}
    else if(b.k==='li'){const ls=layout(b.runs,SIZE,CW-16);need(LH);pdf.setFont('helvetica','normal');pdf.setFontSize(SIZE);pdf.setTextColor(59,91,219);pdf.text(b.n?b.n+'.':'•',M+(b.n?1:4),y);drawLines(ls,M+16,SIZE,LH);y+=2;}
    else if(b.k==='opt'){drawLines(layout([{t:b.t}],SIZE,CW-16),M+16,SIZE,LH);}
    else if(b.k==='callout'){const runs=[{t:(b.label?b.label+': ':''),b:true},...b.runs];const ls=layout(runs,SIZE,CW-20);const h=ls.length*LH+12;need(Math.min(h,H-2*M));
      const c=TONE[b.tone]||[241,243,248];pdf.setFillColor(...c);pdf.roundedRect(M,y-12,CW,Math.min(h,H-M-y+12),6,6,'F');y+=2;drawLines(ls,M+10,SIZE,LH);y+=10;}
    else if(b.k==='img'){if(b.title){need(30);y+=6;pdf.setFont('helvetica','bold');pdf.setFontSize(11);pdf.setTextColor(20,24,36);pdf.text(pdfSafe(b.title),M,y);y+=12;}
      if(b.failed){drawLines(layout([{t:'[Diagram could not be exported]',i:true}],SIZE,CW),M,SIZE,LH);continue;}
      let w=Math.min(CW,b.w*0.75),h=b.h*(w/b.w);const maxH=H-2*M-40;if(h>maxH){w=w*maxH/h;h=maxH;}need(h+8);pdf.addImage(b.jpg,'JPEG',M+(CW-w)/2,y,w,h,undefined,'FAST');y+=h+8;
      if(b.caption){drawLines(layout([{t:b.caption,i:true}],9.5,CW),M,9.5,13);}y+=6;}
    else if(b.k==='table'){const[head,...rows]=b.rows;pdf.autoTable({startY:y,margin:{left:M,right:M},head:[head.map(pdfSafe)],body:rows.map(r=>r.map(pdfSafe)),styles:{font:'helvetica',fontSize:9,cellPadding:4,textColor:[40,44,56],lineColor:[220,224,232],lineWidth:0.5},headStyles:{fillColor:[241,243,248],textColor:[20,24,36],fontStyle:'bold'},theme:'grid'});y=pdf.lastAutoTable.finalY+12;}
  }
  const n=pdf.getNumberOfPages();for(let i=1;i<=n;i++){pdf.setPage(i);pdf.setFont('helvetica','normal');pdf.setFontSize(8.5);pdf.setTextColor(140,146,160);pdf.text(pdfSafe(docName)+'  ·  '+i+' / '+n,W/2,H-24,{align:'center'});}
  return pdf.output('blob');}
async function openDocDownload(){
  const t=TOPICS.find(x=>x.id===current);const sel=el('select',{class:'field'},...DOCS.map(d=>el('option',{value:d.name},d.name)));sel.value=t?t.doc:DOCS[0].name;
  const edited=()=>TOPICS.filter(x=>x.doc===sel.value&&store.notes[x.id]&&(store.notes[x.id].html||store.notes[x.id].mine)).length;
  const info=el('p',{style:'font-size:13px;color:var(--muted);margin:0 0 12px'});const upd=()=>{const n=edited();info.textContent=`Includes all ${TOPICS.filter(x=>x.doc===sel.value).length} topics${n?`, with your edits, highlights and notes on ${n}`:''}.`;};sel.onchange=upd;upd();
  const fmt=await modal({title:'Download notes',body:el('div',null,el('label',{text:'Subject'}),sel,info),buttons:[{label:'Cancel',value:null},{label:'PDF',value:'pdf'},{label:'Word (.docx)',value:'docx',primary:true}]});
  if(!fmt)return; const name=sel.value, file=name.replace(/[^A-Za-z0-9]+/g,'-').replace(/-+$/,'');
  const wait=el('div',{class:'modal-bg'},el('div',{class:'modal'},el('h3',null,'Preparing your document…'),el('p',{text:'This takes a few seconds.'})));document.body.append(wait);
  try{ await loadAll();if(fmt==='docx'){if(!window.JSZip&&!await needLib('JSZip',1))throw new Error('lib');const blob=await buildDocx(name);wait.remove();await saveBlob(file+'-Notes.docx',blob);}
       else{if(!window.jspdf&&!await needLib('jspdf',1))throw new Error('lib');await new Promise(r=>setTimeout(r,30));const blob=await buildPdf(name);wait.remove();await saveBlob(file+'-Notes.pdf',blob);} }
  catch(e){wait.remove();tell('Couldn’t create the document',e&&e.message==='lib'?'The export tools are still loading. Try again in a moment.':'Something went wrong while building the file. Please try again.');}
}
$('#dlDoc').addEventListener('click',openDocDownload);

// ---------- AI tutor (Gemini / Claude)
const HOSTED=!!(window.claude&&window.claude.use);
const GEM='https://generativelanguage.googleapis.com/v1beta';
const AI={provider:lsGet('gk-ai-provider',HOSTED?'claude':'gemini'),key:lsGet('gk-gemini-key',''),model:lsGet('gk-gemini-model',''),models:lsGet('gk-gemini-models',null),preview:lsGet('gk-gemini-preview',false)};
Object.assign(AI,{groqKey:lsGet('gk-groq-key',''),groqModel:lsGet('gk-groq-model',''),groqModels:lsGet('gk-groq-models',null)});
const PNAME={gemini:'Gemini',groq:'Groq',claude:'Claude'};
const saveAI=()=>{lsSet('gk-groq-key',AI.groqKey);lsSet('gk-groq-model',AI.groqModel);lsSet('gk-groq-models',AI.groqModels);lsSet('gk-ai-provider',AI.provider);lsSet('gk-gemini-key',AI.key);lsSet('gk-gemini-model',AI.model);lsSet('gk-gemini-models',AI.models);lsSet('gk-gemini-preview',AI.preview);};
let chat=null, aiBusy=null;
const BAD=/(embed|tts|image|imagen|audio|live|transcribe|vision|aqa|robotics|computer|native|veo|lyria|learnlm)/i;
function gemVersion(id){const m=id.match(/gemini-(\d+(?:\.\d+)?)/);return m?parseFloat(m[1]):(/latest/.test(id)?999:0);}
function sortModels(list){return list.sort((a,b)=>gemVersion(b.id)-gemVersion(a.id)||(/lite/.test(a.id)-/lite/.test(b.id))||(/preview|exp/.test(a.id)-/preview|exp/.test(b.id))||a.id.localeCompare(b.id));}
async function fetchModels(){
  if(!AI.key)throw {msg:'Add your Gemini API key first.'};
  let r; try{r=await fetch(GEM+'/models?pageSize=1000',{headers:{'x-goog-api-key':AI.key}});}catch(e){throw {msg:'blocked'};}
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw {msg:(j.error&&j.error.message)||('Error '+r.status),status:r.status};
  const all=(j.models||[]).map(m=>({id:m.name.replace(/^models\//,''),label:m.displayName||m.name,methods:m.supportedGenerationMethods||[]}))
    .filter(m=>m.methods.includes('generateContent')&&/^gemini/.test(m.id)&&/flash/i.test(m.id)&&!BAD.test(m.id));
  const stable=all.filter(m=>!/preview|exp/i.test(m.id));
  AI.models={at:Date.now(),list:sortModels(AI.preview||!stable.length?all:stable).map(({id,label})=>({id,label}))};
  if(!AI.model||!AI.models.list.some(m=>m.id===AI.model))AI.model=AI.models.list[0]?AI.models.list[0].id:'';
  saveAI(); return AI.models.list;
}
function sysPrompt(c){
  const t=TOPICS.find(x=>x.id===c.topicId);
  const notes=(t?topicText(t):'').slice(0,32000);
  return `You are a friendly, patient tutor helping an adult in India build a broad general knowledge. Stay neutral on politics and religion. They are learning "${t?t.doc:''}". Current topic: "${t?t.title:''}".
How to answer:
- Explain in plain, simple English, as if to a smart beginner. Short sentences. Avoid jargon; if you must use a term, explain it in brackets.
- Always include a section starting with "**Example:**" giving a concrete, real-life example (prefer everyday life in India).
- End with one line starting with "**Remember:**" summarising the key idea.
- Use the study notes below as your main source. If the question goes beyond them, say so briefly and then answer from general knowledge carefully.
- Keep it under about 250 words unless the learner asks for more detail. Use simple markdown: bold, bullet or numbered lists, short headings; use a markdown table only when comparing several items.
- For follow-up questions, use the earlier conversation as context.
${c.quote?`\nThe learner selected this text from the notes:\n"""${c.quote.slice(0,2000)}"""\n`:''}
Study notes for this topic:
"""${notes}"""`;
}
async function askGemini(c,onText,signal){
  if(!AI.key)throw {msg:'nokey'};
  if(!AI.model){await fetchModels();}
  const body={systemInstruction:{parts:[{text:sysPrompt(c)}]},contents:c.messages.map(m=>({role:m.role==='user'?'user':'model',parts:[{text:m.text}]})),generationConfig:{temperature:0.5,maxOutputTokens:2048}};
  let r; try{r=await fetch(`${GEM}/models/${encodeURIComponent(AI.model)}:streamGenerateContent?alt=sse`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':AI.key},body:JSON.stringify(body),signal});}
  catch(e){if(e&&e.name==='AbortError')throw e;throw {msg:'blocked'};}
  if(!r.ok){const j=await r.json().catch(()=>({}));const m=(j.error&&j.error.message)||('Error '+r.status);
    throw {msg:r.status===429?'You’ve hit the free-tier limit for this model. Wait a minute, or pick another model in Settings.':r.status===404?'This model isn’t available any more. Open Settings and refresh the model list.':(r.status===400||r.status===403)&&/key/i.test(m)?'Gemini rejected the API key. Check it in Settings.':m,status:r.status};}
  const reader=r.body.getReader(),dec=new TextDecoder();let buf='',text='';
  while(true){const{done,value}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});
    let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);
      if(!line.startsWith('data:'))continue;const d=line.slice(5).trim();if(!d||d==='[DONE]')continue;
      try{const j=JSON.parse(d);const parts=(((j.candidates||[])[0]||{}).content||{}).parts||[];parts.forEach(p=>{if(p.text&&!p.thought){text+=p.text;onText(text);}});
        if(j.promptFeedback&&j.promptFeedback.blockReason)throw {msg:'Gemini declined this question ('+j.promptFeedback.blockReason+').'};}catch(e){if(e&&e.msg)throw e;}}}
  if(!text)throw {msg:'Gemini returned an empty answer. Try again or choose another model.'};
  return text;
}
// ---- Groq (OpenAI-compatible)
const GROQ='https://api.groq.com/openai/v1';
const GROQ_PREF=['llama-3.3-70b-versatile','openai/gpt-oss-120b','meta-llama/llama-4-maverick-17b-128e-instruct','meta-llama/llama-4-scout-17b-16e-instruct','qwen/qwen3-32b','openai/gpt-oss-20b','llama-3.1-8b-instant'];
async function fetchGroqModels(){if(!AI.groqKey)throw {msg:'Add your Groq API key first.'};
  let r;try{r=await fetch(GROQ+'/models',{headers:{Authorization:'Bearer '+AI.groqKey}});}catch(e){throw {msg:'blocked'};}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw {msg:r.status===401?'Groq rejected the API key — check it and try again.':((j.error&&j.error.message)||('Error '+r.status)),status:r.status};
  const list=(j.data||[]).filter(m=>m.active!==false&&!/(whisper|tts|guard|orpheus|playai|embed|distil|compound|allam)/i.test(m.id)).map(m=>({id:m.id,ctx:m.context_window||0}));
  list.sort((a,b)=>{const ia=GROQ_PREF.indexOf(a.id),ib=GROQ_PREF.indexOf(b.id);return (ia<0?99:ia)-(ib<0?99:ib)||a.id.localeCompare(b.id);});
  AI.groqModels={at:Date.now(),list};if(!AI.groqModel||!list.some(m=>m.id===AI.groqModel))AI.groqModel=list[0]?list[0].id:'';saveAI();return list;}
async function askGroq(c,onText,signal){if(!AI.groqKey)throw {msg:'nokey'};if(!AI.groqModel)await fetchGroqModels();
  const body={model:AI.groqModel,stream:true,temperature:0.5,max_tokens:1500,messages:[{role:'system',content:sysPrompt(c)},...c.messages.map(m=>({role:m.role==='user'?'user':'assistant',content:m.text}))]};
  let r;try{r=await fetch(GROQ+'/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+AI.groqKey},body:JSON.stringify(body),signal});}
  catch(e){if(e&&e.name==='AbortError')throw e;throw {msg:'blocked'};}
  if(!r.ok){const j=await r.json().catch(()=>({}));const m=(j.error&&j.error.message)||('Error '+r.status);
    throw {msg:r.status===401?'Groq rejected the API key. Check it in Settings.':r.status===429?'You’ve hit Groq’s free limit for now. Wait a minute (or until tomorrow for the daily limit), or pick another model in Settings.':r.status===413?'This question plus the notes is too long for this model. Pick a model with a bigger context in Settings.':r.status===404||/model/i.test(m)&&r.status===400?'This model isn’t available any more. Open Settings and refresh the model list.':m,status:r.status};}
  const reader=r.body.getReader(),dec=new TextDecoder();let buf='',text='';
  while(true){const{done,value}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
    while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line.startsWith('data:'))continue;const d=line.slice(5).trim();if(!d||d==='[DONE]')continue;
      try{const j=JSON.parse(d);const t=(((j.choices||[])[0]||{}).delta||{}).content;if(t){text+=t;onText(text.replace(/<think>[\s\S]*?(<\/think>|$)/g,'').trimStart());}}catch(e){}}}
  text=text.replace(/<think>[\s\S]*?<\/think>/g,'').trim();if(!text)throw {msg:'Groq returned an empty answer. Try again or choose another model.'};return text;}
async function askClaude(c,onText,signal){
  if(!sample)throw {msg:'Claude is available when this page is opened in Claude.'};
  const msgs=c.messages.map(m=>({role:m.role==='user'?'user':'assistant',content:m.text}));
  msgs[0]={role:'user',content:sysPrompt(c)+'\n\nLearner’s question: '+msgs[0].content};
  try{const res=await sample(msgs,{onText:({text})=>onText(text),signal,cache:false,modelTier:'quick'});return res.text;}
  catch(e){if(e&&e.name==='AbortError')throw e;throw {msg:e&&e.code==='rate_limited'?'Too many requests right now. Wait a moment and try again.':e&&e.code==='not_granted'?'Claude access wasn’t allowed for this page.':(e&&e.message)||'Claude couldn’t answer. Try again.'};}
}
// safe mini-markdown
function inlineMd(s){const f=document.createDocumentFragment();const re=/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|~~[^~]+~~|\[[^\]]+\]\((https?:\/\/[^)\s]+)\)|(?<![\w*])\*[^*\s][^*]*\*(?!\w)|(?<![\w_])_[^_\s][^_]*_(?![\w]))/g;let last=0,m;
  while((m=re.exec(s))){if(m.index>last)f.append(s.slice(last,m.index));const t=m[0];
    if(t.startsWith('**')||t.startsWith('__'))f.append(el('strong',null,inlineMd(t.slice(2,-2))));
    else if(t.startsWith('`'))f.append(el('code',{text:t.slice(1,-1)}));
    else if(t.startsWith('~~'))f.append(el('s',{text:t.slice(2,-2)}));
    else if(t.startsWith('[')){const mm=t.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);f.append(el('a',{href:mm[2],target:'_blank',rel:'noopener noreferrer',text:mm[1]}));}
    else f.append(el('em',{text:t.slice(1,-1)}));last=m.index+t.length;}
  if(last<s.length)f.append(s.slice(last));return f;}
function mdRow(line){let s=line.trim();if(s.startsWith('|'))s=s.slice(1);if(s.endsWith('|'))s=s.slice(0,-1);return s.split(/(?<!\\)\|/).map(c=>c.trim().replace(/\\\|/g,'|'));}
const MD_SEP=/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const isRowLine=l=>(l.match(/\|/g)||[]).length>=2;
function renderMd(text){const box=el('div',{class:'md'});const L=String(text).replace(/\r/g,'').split('\n');let para=[];let stack=[];
  const flushP=()=>{if(para.length){box.append(el('p',null,inlineMd(para.join(' '))));para=[];}};
  const endLists=()=>{stack=[];};
  const block=n=>{flushP();endLists();box.append(n);};
  for(let i=0;i<L.length;i++){const raw=L[i];const line=raw.replace(/\s+$/,'');const tr=line.trim();let m;
    if(!tr){flushP();endLists();continue;}
    if(/^```/.test(tr)){const code=[];i++;while(i<L.length&&!/^```/.test(L[i].trim())){code.push(L[i]);i++;}block(el('pre',{class:'md-pre'},el('code',{text:code.join('\n')})));continue;}
    if(isRowLine(tr)&&i+1<L.length&&MD_SEP.test(L[i+1])){const head=mdRow(tr);const rows=[];i+=2;while(i<L.length&&isRowLine(L[i].trim())&&!MD_SEP.test(L[i])){rows.push(mdRow(L[i]));i++;}i--;
      const cols=head.length;const tbl=el('table',null,el('thead',null,el('tr',null,...head.map(c=>el('th',null,inlineMd(c))))),el('tbody',null,...rows.map(r=>el('tr',null,...Array.from({length:cols},(_,k)=>el('td',null,inlineMd(r[k]||'')))))));
      block(el('div',{class:'md-tbl'},tbl));continue;}
    if((m=tr.match(/^(#{1,6})\s+(.*)$/))){block(el(m[1].length<=2?'h4':'h5',null,inlineMd(m[2].replace(/#+$/,'').trim())));continue;}
    if(/^(-{3,}|\*{3,}|_{3,})$/.test(tr)){block(el('hr'));continue;}
    if((m=tr.match(/^>\s?(.*)$/))){const q=[m[1]];while(i+1<L.length&&/^\s*>/.test(L[i+1])){i++;q.push(L[i].trim().replace(/^>\s?/,''));}block(el('blockquote',null,inlineMd(q.join(' '))));continue;}
    const lm=line.match(/^(\s*)([-*•+]|\d+[.)])\s+(.*)$/);
    if(lm){flushP();const ind=lm[1].replace(/\t/g,'    ').length;const ordered=/\d/.test(lm[2]);const tag=ordered?'OL':'UL';
      while(stack.length&&ind<stack[stack.length-1].ind)stack.pop();
      let top=stack[stack.length-1];
      if(top&&ind>top.ind){const parentLi=top.el.lastElementChild;const nl=el(tag.toLowerCase());if(ordered&&+lm[2]>1)nl.setAttribute('start',parseInt(lm[2]));(parentLi||top.el).append(nl);stack.push({ind,el:nl});top=stack[stack.length-1];}
      else if(!top||top.el.tagName!==tag){if(top)stack.pop();const nl=el(tag.toLowerCase());if(ordered&&+lm[2]>1)nl.setAttribute('start',parseInt(lm[2]));(stack.length?stack[stack.length-1].el.lastElementChild||box:box).append(nl);stack.push({ind,el:nl});top=stack[stack.length-1];}
      top.el.append(el('li',null,inlineMd(lm[3])));continue;}
    if(stack.length&&/^\s{2,}\S/.test(raw)){const li=stack[stack.length-1].el.lastElementChild;if(li){li.append(' ',inlineMd(tr));continue;}}
    endLists();para.push(tr);}
  flushP();return box;}
// panel
const aip=el('aside',{class:'aip',id:'aip','aria-label':'Ask AI'});document.body.append(aip);
function openAI(quote,topicId){closePop();hideSel();
  if(!chat||chat.topicId!==topicId||quote){chat={topicId,quote:quote||'',messages:[]};}
  aip.classList.add('open');renderAI();setTimeout(()=>{const ta=aip.querySelector('textarea');if(ta)ta.focus();},50);}
function closeAI(){aip.classList.remove('open');}
function providerLabel(){return AI.provider==='gemini'?(AI.model?'Gemini · '+AI.model:'Gemini'):AI.provider==='groq'?(AI.groqModel?'Groq · '+AI.groqModel:'Groq'):'Claude';}
function renderAI(view){
  aip.replaceChildren();
  const head=el('div',{class:'aip-h'},el('div',{class:'aip-t'},el('strong',{text:'Ask AI'}),el('span',{class:'aip-m',text:providerLabel()})),
    el('button',{class:'iconbtn sm',title:'New chat',onclick:()=>{chat={topicId:current,quote:'',messages:[]};renderAI();}},'New'),
    el('button',{class:'iconbtn sm',title:'Settings',onclick:()=>renderAI(view==='settings'?null:'settings')},view==='settings'?'Chat':'Settings'),
    el('button',{class:'iconbtn sm',title:'Close','aria-label':'Close',onclick:closeAI},'✕'));
  aip.append(head);
  if(view==='settings'){aip.append(settingsView());return;}
  const t=TOPICS.find(x=>x.id===(chat&&chat.topicId));
  const body=el('div',{class:'aip-b',id:'aipBody'});
  body.append(el('div',{class:'aip-ctx'},el('div',{class:'aip-ctx-t',text:'Context: '+(t?t.title.replace(/^FINALE:\s*/,'Finale: '):'')}),
    chat.quote?el('blockquote',{text:chat.quote.length>400?chat.quote.slice(0,400)+'…':chat.quote}):el('div',{class:'aip-ctx-n',text:'Ask anything about this chapter, or select text in the notes and choose “Ask AI”.'})));
  if(!chat.messages.length){const chips=el('div',{class:'chips'});
    (chat.quote?['Explain this simply','Give me a real-world example','Why does this matter for a PM?','Quiz me on this']:['Summarise this chapter simply','What are the key risks for a PM?','Give me a real-world example','Quiz me on this chapter'])
      .forEach(q=>chips.append(el('button',{class:'chip',onclick:()=>sendAI(q)},q)));body.append(chips);}
  chat.messages.forEach((m,i)=>body.append(msgEl(m,i)));
  const lastM=chat.messages[chat.messages.length-1];
  if(aiBusy&&aiBusy.err){body.append(errEl(aiBusy.err));}
  else if(!aiBusy&&lastM&&lastM.role==='user'){body.append(el('div',null,el('button',{class:'btn primary sm',onclick:retryLast},'Ask again')));}
  aip.append(body);
  const ta=el('textarea',{placeholder:chat.messages.length?'Ask a follow-up…':'Type your question…',rows:'2'});
  ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendAI(ta.value);}});
  const btn=aiBusy&&aiBusy.ctl?el('button',{class:'btn sm',onclick:()=>{aiBusy.ctl.abort();}},'Stop'):el('button',{class:'btn primary sm',onclick:()=>sendAI(ta.value)},'Send');
  aip.append(el('div',{class:'aip-f'},ta,btn));
  body.scrollTop=body.scrollHeight;
}
function msgEl(m,i){
  if(m.role==='user')return el('div',{class:'msg u'},el('div',{class:'bub',text:m.text}));
  const wrap=el('div',{class:'msg a'});const b=el('div',{class:'bub'});b.append(m.text?renderMd(m.text):el('span',{class:'typing',text:'Thinking…'}));wrap.append(b);
  if(m.text&&!m.streaming){wrap.append(el('div',{class:'acts'},
    el('button',{class:'lnk',onclick:async()=>{try{await navigator.clipboard.writeText(m.text);toast('Copied');}catch(e){toast('Copy not allowed here');}}},'Copy'),
    el('button',{class:'lnk',onclick:()=>{const q=chat.messages[i-1];addToMine(q?q.text:'',m.text);}},'Add to My notes')));}
  return wrap;}
function errEl(err){const box=el('div',{class:'aip-err'});
  const PN=PNAME[AI.provider]||'the AI';
  if(err==='blocked'){box.append(el('p',{text:HOSTED?`This page can’t reach ${PN} from inside Claude: the hosted page blocks connections to outside websites.`:`Couldn’t reach ${PN}. Check your internet connection.`}));
    if(HOSTED){box.append(el('p',{text:`To use ${PN}, open your GitHub site or the offline copy. Or ask Claude here instead.`}));
      box.append(el('div',{class:'acts'},el('button',{class:'btn sm',onclick:downloadOffline},'Download offline copy'),sample?el('button',{class:'btn primary sm',onclick:()=>{AI.provider='claude';saveAI();aiBusy=null;retryLast();}},'Use Claude here'):null));}}
  else if(err==='nokey'){box.append(el('p',{text:`Add your free ${PN} API key in Settings to start.`}),el('button',{class:'btn primary sm',onclick:()=>renderAI('settings')},'Open Settings'));}
  else box.append(el('p',{text:err}),el('button',{class:'btn sm',onclick:retryLast},'Try again'));
  return box;}
function retryLast(){if(!chat)return;const last=chat.messages[chat.messages.length-1];if(last&&last.role==='model')chat.messages.pop();const q=chat.messages.pop();aiBusy=null;if(q)sendAI(q.text);else renderAI();}
async function sendAI(q){q=(q||'').trim();if(!q||(aiBusy&&aiBusy.ctl))return;
  chat.messages.push({role:'user',text:q});const ans={role:'model',text:'',streaming:true};chat.messages.push(ans);
  const ctl=new AbortController();aiBusy={ctl};renderAI();
  const bubble=()=>aip.querySelector('.msg.a:last-of-type .bub');
  let pending=false;const onText=t=>{ans.text=t;if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;const b=bubble();if(b){b.replaceChildren(renderMd(ans.text));const bd=document.getElementById('aipBody');if(bd)bd.scrollTop=bd.scrollHeight;}});};
  try{ans.text=await (AI.provider==='gemini'?askGemini:AI.provider==='groq'?askGroq:askClaude)({...chat,messages:chat.messages.slice(0,-1)},onText,ctl.signal);ans.streaming=false;aiBusy=null;}
  catch(e){ans.streaming=false;if(e&&e.name==='AbortError'){if(!ans.text)ans.text='_(stopped)_';aiBusy=null;}
    else{chat.messages.pop();aiBusy={err:e&&e.msg||'Something went wrong.'};}}
  renderAI();}
function addToMine(q,a){const id=chat.topicId;const rec=noteRec(id);const entry=`\n\nQ: ${q}\nAI: ${a.replace(/\*\*/g,'')}`;rec.mine=((rec.mine||'')+entry).trim();persistNote(id,true);
  if(current===id&&view==='topic'&&tab==='notes'){const ta=document.querySelector('.mine textarea');if(ta)ta.value=rec.mine;}toast('Added to My notes');}
function toast(msg){const t=el('div',{class:'toast',role:'status',text:msg});document.body.append(t);setTimeout(()=>t.remove(),1800);}
function groqSettings(box){
  const key=el('input',{class:'field',type:'password',placeholder:'Paste your Groq API key (starts with gsk_)',value:AI.groqKey,autocomplete:'off'});
  const show=el('button',{class:'btn sm ghost',onclick:()=>{key.type=key.type==='password'?'text':'password';show.textContent=key.type==='password'?'Show':'Hide';}},'Show');
  const status=el('p',{class:'hint'});const sel=el('select',{class:'field'});
  const fill=()=>{sel.replaceChildren();const list=(AI.groqModels&&AI.groqModels.list)||[];if(!list.length)sel.append(el('option',{value:''},'No models loaded yet'));
    list.forEach((m,i)=>sel.append(el('option',{value:m.id},m.id+(i===0?'  (recommended)':'')+(m.ctx?` · ${Math.round(m.ctx/1000)}K context`:''))));sel.value=AI.groqModel||'';};
  fill();sel.onchange=()=>{AI.groqModel=sel.value;saveAI();renderAI('settings');};
  const refresh=async()=>{status.textContent='Loading models…';try{const l=await fetchGroqModels();fill();status.textContent=`${l.length} chat models found. Using ${AI.groqModel}.`;}
    catch(e){status.textContent=e.msg==='blocked'?(HOSTED?'Blocked: the Claude-hosted page can’t reach Groq. Use your GitHub site or the offline copy.':'Couldn’t reach Groq. Check your connection.'):e.msg;}};
  box.append(el('label',{text:'Groq API key'}),el('div',{class:'row'},key,show),
    el('div',{class:'acts'},el('button',{class:'btn primary sm',onclick:()=>{AI.groqKey=key.value.trim();AI.groqModel='';aiBusy=null;saveAI();refresh();}},'Save key & load models'),
      el('button',{class:'btn sm ghost',onclick:()=>{AI.groqKey='';AI.groqModel='';AI.groqModels=null;saveAI();renderAI('settings');}},'Remove key')),
    el('p',{class:'hint'},'Get a free key at ',el('a',{href:'https://console.groq.com/keys',target:'_blank',rel:'noopener'},'console.groq.com/keys'),'. The key is stored only in this browser.'),
    el('label',{text:'Model'}),el('div',{class:'row'},sel,el('button',{class:'btn sm',onclick:refresh},'Refresh')),status,
    el('details',{class:'fl-help'},el('summary',{text:'How to get a free Groq key'}),el('ol',null,
      el('li',{text:'Open console.groq.com and sign in with Google, GitHub or email.'}),
      el('li',{text:'Click “API Keys” in the menu, then “Create API Key”.'}),
      el('li',{text:'Give it a name (e.g. Study Hub), create it and copy the key — it is shown only once.'}),
      el('li',{text:'Paste it above and click “Save key & load models”.'}))));
  if(HOSTED)box.append(el('div',{class:'aip-err'},el('p',{text:'Inside Claude, this page can’t connect to Groq. Groq works on your GitHub site and in the offline copy.'})));}
function settingsView(){const box=el('div',{class:'aip-b aip-s'});
  const prov=el('div',{class:'seg'},
    ...['gemini','groq','claude'].map(p=>el('button',{role:'tab','aria-selected':String(AI.provider===p),onclick:()=>{AI.provider=p;aiBusy=null;saveAI();renderAI('settings');}},PNAME[p])));
  box.append(el('label',{text:'AI provider'}),prov);
  if(AI.provider==='groq'){groqSettings(box);return box;}
  if(AI.provider==='claude'){box.append(el('p',{class:'hint',text:sample?'Claude answers using your Claude account. No key needed.':'Claude works only when this page is opened in Claude. Use Gemini in the offline copy.'}));return box;}
  const key=el('input',{class:'field',type:'password',placeholder:'Paste your Gemini API key',value:AI.key,autocomplete:'off'});
  const show=el('button',{class:'btn sm ghost',onclick:()=>{key.type=key.type==='password'?'text':'password';show.textContent=key.type==='password'?'Show':'Hide';}},'Show');
  const status=el('p',{class:'hint'});
  const sel=el('select',{class:'field'});
  const fill=()=>{sel.replaceChildren();const list=(AI.models&&AI.models.list)||[];if(!list.length)sel.append(el('option',{value:''},'No models loaded yet'));
    list.forEach((m,i)=>sel.append(el('option',{value:m.id},m.id+(i===0?'  (newest)':''))));sel.value=AI.model||'';};
  fill();sel.onchange=()=>{AI.model=sel.value;saveAI();renderAI('settings');};
  const prev=el('input',{type:'checkbox'});prev.checked=!!AI.preview;
  const refresh=async()=>{status.textContent='Loading models…';try{const l=await fetchModels();fill();status.textContent=`${l.length} free-tier Flash model${l.length===1?'':'s'} found. Using ${AI.model}.`;}
    catch(e){status.textContent=e.msg==='blocked'?(HOSTED?'Blocked: the Claude-hosted page can’t reach Google. Use the offline copy for Gemini.':'Couldn’t reach Google. Check your connection.'):e.msg;}};
  prev.onchange=()=>{AI.preview=prev.checked;saveAI();if(AI.key)refresh();};
  box.append(el('label',{text:'Gemini API key'}),el('div',{class:'row'},key,show),
    el('div',{class:'acts'},el('button',{class:'btn primary sm',onclick:()=>{AI.key=key.value.trim();AI.model='';aiBusy=null;saveAI();refresh();}},'Save key & load models'),
      el('button',{class:'btn sm ghost',onclick:()=>{AI.key='';AI.model='';AI.models=null;saveAI();renderAI('settings');}},'Remove key')),
    el('p',{class:'hint'},'Get a free key at ',el('a',{href:'https://aistudio.google.com/apikey',target:'_blank',rel:'noopener'},'Google AI Studio'),'. The key is stored only in this browser.'),
    el('label',{text:'Model (free-tier Flash family, newest first)'}),el('div',{class:'row'},sel,el('button',{class:'btn sm',onclick:refresh},'Refresh')),
    el('label',{class:'chk'},prev,' Include preview models'),status);
  if(HOSTED)box.append(el('div',{class:'aip-err'},el('p',{text:'Inside Claude, this page can’t connect to Google, so Gemini works only in the offline copy. Your notes and scores in the offline copy are kept separately in that browser.'}),el('button',{class:'btn sm',onclick:downloadOffline},'Download offline copy')));
  return box;}
async function downloadOffline(){closeAI();document.querySelectorAll('.modal-bg,.pop').forEach(x=>x.remove());
  const root=document.documentElement.cloneNode(true);root.querySelectorAll('#aip,.toast,.modal-bg,.pop').forEach(x=>x.remove());
  const html='<!DOCTYPE html>\n'+root.outerHTML;
  await saveBlob('GK-Hub-offline.html',new Blob([html],{type:'text/html'}));}

// ---------- Study plan & timetable module
const PLAN=REALM.data('plandata');const PLSV=lsGet('gk-plan',null);PLAN.days=PLAN.plans[(PLSV||{}).len==='3'?'3':'6'];{const _d=new Date();PLAN.start=_d.getFullYear()+'-'+String(_d.getMonth()+1).padStart(2,'0')+'-'+String(_d.getDate()).padStart(2,'0');}
const PS=Object.assign({enabled:true,len:'6',skip:0,start:PLAN.start,moves:{},done:{},updated:''},lsGet('gk-plan',{}));
let planTab='today', calMonth=null, selDay=null, openDay=null;
var LAYC={};const PITEMS=[];function buildPlan(){LAYC={};PITEMS.length=0;PLAN.days=PLAN.plans[PS.len==='3'?'3':'6'];const rc={},L=PS.len==='3'?'3:':'6:';
PLAN.days.forEach(d=>{const od=d.d-1;const old=od<(PS.skip||0);(d.l||[]).forEach((x,i)=>x.go!=='news'&&(!old||PS.done['l:'+L+d.d+':'+i])&&PITEMS.push({k:'l:'+L+d.d+':'+i,type:'lab',text:x.t,go:x.go,od}));
  d.n.forEach(id=>PITEMS.push({k:'n:'+id,type:'new',topic:id,od}));
  d.r.forEach(id=>{rc[id]=(rc[id]||0)+1;PITEMS.push({k:`r:${id}:${rc[id]}`,type:'rev',topic:id,od});});
  if(d.t&&(!old||PS.done['t:'+L+d.d]))PITEMS.push({k:'t:'+L+d.d,type:'test',text:d.t,od});});}buildPlan();
const pYmd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const pParse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);};
const pAdd=(s,n)=>{const d=pParse(s);d.setDate(d.getDate()+n);return pYmd(d);};
const pDiff=(a,b)=>Math.round((pParse(a)-pParse(b))/86400000);
const pToday=()=>pYmd(new Date());
/* asked thousands of times per screen, so the answer is kept until midnight or until the start date changes */
let TDC=null;const todayOff=()=>{const n=Date.now(),c=TDC;if(c&&c.s===PS.start&&n>=c.a&&n<c.b)return c.v;const d=new Date(n),y=d.getFullYear(),m=d.getMonth(),g=d.getDate(),v=pDiff(pYmd(d),PS.start);TDC={s:PS.start,a:new Date(y,m,g).getTime(),b:new Date(y,m,g+1).getTime(),v};return v;};
// ---- Missed days. Dates are worked out from the ticks, never stored, so two devices always agree.
// A day that ends with a chapter or revision unfinished pushes all unfinished study to the next study day.
// Quiz-only days are skipped. Tests keep their dates, except the final test, which stays last.
// PS.from: first date that counts · PS.nos: dates not to shift (Undo) · PS.skipd: "Can't study today"
// PS.mv: moves made by hand [[date made, day, made after that day's skip]] · PS.was: ticks later removed [[ticked, unticked]]
const isStudy=it=>it.type==='new'||it.type==='rev';
const isFinal=it=>it.type==='test'&&/final/i.test(it.text||'');
var LAYL=null;function planLayout(T){const l=LAYL;if(l&&l.T===T&&l.c===LAYC&&l.u===PS.updated&&l.s===PS.start&&l.f===PS.from)return l.v;const v=planLayoutAll(T);LAYL={T,c:LAYC,u:PS.updated,s:PS.start,f:PS.from,v};return v;}
function planLayoutAll(T){const key=[T,PS.updated,PS.start,PS.from].join('|');if(LAYC[key])return LAYC[key];
  const quiz=new Set(PLAN.days.filter(d=>d.t&&!d.n.length&&!d.r.length&&!/final/i.test(d.t)).map(d=>d.d-1));
  const next=p=>{p++;while(quiz.has(p))p++;return p;};
  const from=PS.from?Math.max(0,pDiff(PS.from,PS.start)):T+1,nos=PS.nos||{},skipd=PS.skipd||{},was=PS.was||{},mv=PS.mv||{};
  const L=PITEMS.map(it=>({it,p:it.od,nat:it.od,dn:PS.done[it.k]?pDiff(pYmd(new Date(PS.done[it.k])),PS.start):null,
    was:(was[it.k]||[]).map(w=>[pDiff(w[0],PS.start),pDiff(w[1],PS.start)]),
    mv:mv[it.k]?mv[it.k].map(m=>[pDiff(m[0],PS.start),m[1],m[2]]):PS.moves[it.k]!=null?[[-1e6,PS.moves[it.k],0]]:[]}));
  const doneBy=(x,D)=>(x.dn!=null&&x.dn<=D)||x.was.some(w=>w[0]<=D&&D<w[1]);
  const moves=(D,after)=>L.forEach(x=>{while(x.mv.length&&(x.mv[0][0]<D||(x.mv[0][0]===D&&(after||!x.mv[0][2]))))x.p=x.mv.shift()[1];});
  const missed=[];
  for(let D=from;D<=T;D++){const ds=pAdd(PS.start,D);if(D===T&&!skipd[ds])break;moves(D,false);
    if(!nos[ds]&&L.some(x=>isStudy(x.it)&&x.p===D&&!doneBy(x,D))){missed.push(ds);
      L.forEach(x=>{if(x.it.type==='test'||doneBy(x,D))return;if(x.p>=D)x.p=next(x.p);if(x.nat>=D)x.nat=next(x.nat);});}
    moves(D,true);}
  moves(1e6,true);
  const last=Math.max(...L.filter(x=>x.it.type!=='test').map(x=>x.p));
  L.forEach(x=>{if(isFinal(x.it)){x.nat=Math.max(x.it.od,last+1);if(!mv[x.it.k]&&PS.moves[x.it.k]==null)x.p=x.nat;}});
  const pos={},nat={};L.forEach(x=>{pos[x.it.k]=x.p;nat[x.it.k]=x.nat;});
  if(Object.keys(LAYC).length>40)LAYC={};
  return LAYC[key]={pos,nat,missed,end:Math.max(...L.map(x=>x.p))};}
const effOff=it=>planLayout(todayOff()).pos[it.k];
const natOff=it=>planLayout(todayOff()).nat[it.k];
const planEnd=()=>planLayout(todayOff()).end;
function setMove(it,off){const td=pToday();PS.mv=PS.mv||{};const a=PS.mv[it.k]||(PS.moves[it.k]!=null?[[PS.start,PS.moves[it.k]]]:[]);
  PS.mv[it.k]=[...a,(PS.skipd||{})[td]?[td,off,1]:[td,off]];PS.moves[it.k]=off;}
// Fixes every date where it stands now, before the start date changes
function freezePlan(){const p=planLayout(todayOff()).pos;PS.moves={};PITEMS.forEach(it=>{if(p[it.k]!==it.od&&!isFinal(it))PS.moves[it.k]=p[it.k];});PS.mv={};PS.was={};PS.nos={};PS.skipd={};PS.from=pToday();LAYC={};}
const fmtD=(s,o)=>pParse(s).toLocaleDateString('en-IN',o||{weekday:'short',day:'numeric',month:'short'});
const isDone=it=>!!PS.done[it.k];
function itemStatus(it){if(isDone(it))return 'done';const o=effOff(it),t=todayOff();return o<t?'overdue':o===t?'today':'upcoming';}
const BYOFF=new WeakMap();const itemsOn=off=>{if(off!==off)return[];const l=planLayout(todayOff());let b=BYOFF.get(l);if(!b||b.n!==PITEMS.length){const m=new Map();PITEMS.forEach(it=>{const o=l.pos[it.k];let a=m.get(o);if(!a)m.set(o,a=[]);a.push(it);});b={n:PITEMS.length,m};BYOFF.set(l,b);}return(b.m.get(off)||[]).slice();};
function savePlan(){LAYC={};PS.updated=new Date().toISOString();lsSet('gk-plan',PS);if(typeof writeReminderData==='function')writeReminderData();ssPush('plan');}
function toggleDone(it,v){if(v)PS.done[it.k]=new Date().toISOString();else if(PS.done[it.k]){const a=pYmd(new Date(PS.done[it.k])),b=pToday(),e=effOff(it);delete PS.done[it.k];
    if(a<b){PS.was=PS.was||{};PS.was[it.k]=[...(PS.was[it.k]||[]),[a,b]];if(isStudy(it)&&e<todayOff())setMove(it,todayOff());}}
  savePlan();refreshPlanUI();}
// ---- "Plan moved" message, with Undo
function shiftNote(){if(!PS.enabled)return null;const td=pToday(),end=()=>fmtD(pAdd(PS.start,planEnd()),{day:'numeric',month:'long',year:'numeric'});
  const card=(t,s,...b)=>el('section',{class:'card shiftnote'},el('strong',{text:t}),el('p',{class:'hint',text:s}),el('div',{class:'row',style:'margin-top:10px;display:flex;gap:8px;flex-wrap:wrap'},...b));
  const un=planLayout(todayOff()).missed;
  if((PS.skipd||{})[td]&&un.includes(td))return card('Today’s study is moved to your next study day',`The timetable now ends on ${end()}.`,
    el('button',{class:'btn sm',onclick:()=>{delete PS.skipd[td];savePlan();toast('Back to today');refreshPlanUI();}},'Undo'));
  const seen=lsGet('gk-shift-seen','')||'',ms=un.filter(d=>d>seen&&d<td);if(!ms.length)return null;const n=ms.length,y=pAdd(td,-1);
  return card(n===1?`${ms[0]===y?'Yesterday':fmtD(ms[0])} was not finished, so the plan moved by 1 study day`:`${n} days were not finished, so the plan moved by ${n} study days`,
    `Nothing is skipped. The timetable now ends on ${end()}.`,
    el('button',{class:'btn sm primary',onclick:()=>{lsSet('gk-shift-seen',y);refreshPlanUI();}},'OK'),
    el('button',{class:'btn sm',onclick:()=>{PS.nos=PS.nos||{};for(let d=ms[0];d<=y;d=pAdd(d,1))PS.nos[d]=1;savePlan();toast('Dates put back');refreshPlanUI();}},'Undo'));}
function skipToday(){const snap=planSnap();PS.skipd=PS.skipd||{};PS.skipd[pToday()]=1;savePlan();refreshPlanUI();window.scrollTo(0,0);undoToast('Moved to your next study day',snap);}
// First run: work that is already overdue moves only if the user agrees
var PINIT=Date.now();
async function planInit(){if(PS.from||!PS.enabled)return;const again=()=>setTimeout(()=>planInit().catch(()=>{}),3000),young=Date.now()-PINIT<60000;
  if(!lsGet('gk-plan',null)||document.querySelector('.modal-bg')||view==='quiz'||busy||LOCK.locked||(young&&(FB.syncing||(FB.user&&!FB.synced))))return again();
  const t=todayOff(),over=PITEMS.filter(i=>isStudy(i)&&!isDone(i)&&effOff(i)<t);let from=pToday();
  if(over.length){const ok=await ask('Move your plan forward?',`${over.length} chapter${over.length>1?'s and revisions are':' or revision is'} overdue. The timetable can now move unfinished study to the next day and become longer, so nothing piles up. Tests keep their dates, and the final test stays last.`,'Move my plan');
    if(PS.from)return;if(ok){from=pAdd(PS.start,Math.max(0,Math.min(...over.map(effOff))));lsSet('gk-shift-seen',pAdd(pToday(),-1));}}
  PS.from=from;savePlan();refreshPlanUI();}
setTimeout(()=>planInit().catch(()=>{}),4000);
// A new day can begin while the app is open
var PDAY=null;function dayCheck(){const d=pToday();if(PDAY&&PDAY!==d){calMonth=null;selDay=null;writeReminderData();ssPaint();}PDAY=d;}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)dayCheck();});setInterval(dayCheck,60000);
function refreshPlanUI(){renderList();renderNav();if(view!=='quiz')render();}
function topicTitle(id){const t=TOPICS.find(x=>x.id===id);return t?t.title.replace(/^FINALE:\s*/,'Finale: '):id;}
function topicDoc(id){const t=TOPICS.find(x=>x.id===id);return t?t.doc:'';}
// nav + modules
document.querySelectorAll('#modeNav').forEach(x=>x.remove());const navWrap=el('nav',{class:'mnav',id:'modeNav','aria-label':'Main'});
$('.layout').prepend(navWrap);
async function goPlan(keep){await goHome(keep===true);if(keep===true&&view==='home'&&selDay!=null&&selDay!==Math.max(todayOff(),0)){const c=document.querySelector('#main .hcal');if(c)c.scrollIntoView();}}
// shared item row
async function moveItem(it){const cur=pAdd(PS.start,effOff(it));
  const inp=el('input',{type:'date',class:'field',value:cur,min:PS.start,max:pAdd(PS.start,Math.max(365,planEnd()+60))});
  const label=!it.topic?it.text:`${it.topic} ${topicTitle(it.topic)}`;
  const btns=[{label:'Cancel',value:null}];if(effOff(it)!==natOff(it))btns.push({label:'Reset to planned date',value:'reset'});btns.push({label:'Move',value:'move',primary:true});
  const v=await modal({title:'Move to another date',body:el('div',null,el('p',{text:label}),el('label',{text:'New date'}),inp),buttons:btns});
  const snap=planSnap();if(v==='reset'){if(isFinal(it)){delete PS.moves[it.k];if(PS.mv)delete PS.mv[it.k];}else setMove(it,isStudy(it)?Math.max(natOff(it),todayOff()):natOff(it));}
  else if(v==='move'&&inp.value){const off=pDiff(inp.value,PS.start);if(off<0){tell('Date too early','Pick a date on or after the plan start.');return;}setMove(it,off);}
  else return;
  savePlan();refreshPlanUI();undoToast('Moved to '+fmtD(pAdd(PS.start,effOff(it))),snap);}
async function changeStart(){const inp=el('input',{type:'date',class:'field',value:PS.start});
  const v=await modal({title:'Change plan start date',body:el('div',null,el('p',{text:'Every day in the plan shifts with the start date. Moved chapters keep their position relative to the plan, and ticks are kept.'}),el('label',{text:'Start date'}),inp),buttons:[{label:'Cancel',value:null},{label:'Change',value:'ok',primary:true}]});
  if(v==='ok'&&inp.value){freezePlan();PS.start=inp.value;calMonth=null;savePlan();toast('Plan now starts '+fmtD(PS.start));refreshPlanUI();}}
function dayStat(off){const its=itemsOn(off),t=todayOff();const d=its.filter(isDone).length,n=its.length;
  return {n,d,cls:!n?'empty':d===n?'done':off<t?'overdue':off===t?'today':d?'partial':'upcoming'};}
// sidebar block
function planSidebar(list){if(!PS.enabled)return;const t=todayOff();const its=itemsOn(Math.max(t,0));
  const nw=its.filter(i=>i.type==='new'),rv=its.filter(i=>i.type==='rev');
  const over=PITEMS.filter(it=>effOff(it)<t&&!isDone(it)).length;
  list.prepend(el('button',{class:'plancard',onclick:goPlan},
    el('div',{class:'pc-h'},el('strong',{text:t<0?`Plan starts ${fmtD(PS.start)}`:t>planEnd()&&!its.length?'Plan finished':`Today · Day ${t+1}`}),el('span',{class:'pc-l',text:'Open calendar'})),
    el('div',{class:'pc-r'},el('span',{text:`New ${nw.filter(isDone).length}/${nw.length}`}),el('span',{text:`Revision ${rv.filter(isDone).length}/${rv.length}`}),
      over?el('span',{class:'pc-o',text:`${over} overdue`}):null)));}
// topic card
function topicPlanCard(t){if(!PS.enabled)return null;const its=PITEMS.filter(i=>i.topic===t.id).sort((a,b)=>effOff(a)-effOff(b));if(!its.length)return null;
  const learn=its.find(i=>i.type==='new');const revs=its.filter(i=>i.type==='rev');
  const next=revs.find(r=>!isDone(r));
  const chip=it=>{const st=itemStatus(it);const cb=el('input',{type:'checkbox'});cb.checked=isDone(it);cb.onchange=()=>planCheck(it,cb);
    return el('label',{class:'pchip '+st+(it===next?' next':'')},cb,el('span',{text:(it.type==='new'?'Learn · ':'')+fmtD(pAdd(PS.start,effOff(it)),{day:'numeric',month:'short'})}),
      el('em',{text:st==='done'?'Done':st==='overdue'?'Overdue':st==='today'?'Today':'Pending'}));};
  const daysTo=next?effOff(next)-todayOff():null;
  return el('div',{class:'tplan'},el('div',{class:'tp-h'},el('strong',{text:'Study plan'}),
      el('span',{class:'tp-n',text:next?`Next revision: ${fmtD(pAdd(PS.start,effOff(next)))} (${daysTo<0?Math.abs(daysTo)+' days overdue':daysTo===0?'today':'in '+daysTo+' day'+(daysTo>1?'s':'')})`:revs.length?'All revisions done':'No revisions scheduled'}),
      el('button',{class:'lnk',onclick:goPlan},'Calendar')),
    el('div',{class:'tp-c'},learn?chip(learn):null,...revs.map(chip)));}
// timetable view
// ---------- Home dashboard & navigation
const ICON={lab:'<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>',home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',book:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 7h6"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'};
async function leaveQuiz(){if(view==='quiz'&&quiz&&!quiz.done&&(quiz.answers||[]).some(x=>x!=null)){if(!(await ask('Leave this test?','Your answers in this attempt will be lost.','Leave')))return false;}quiz=null;return true;}
async function goHome(keep){if(busy||!(await leaveQuiz()))return;if(keep!==true){selDay=null;calMonth=null;}view='home';try{history.replaceState(null,'','#home');}catch(e){}closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
function bestOf(t){const v=SETS.map(s=>best(setKey(t.id,s.n))).filter(x=>x!=null);return v.length?Math.max(...v):null;}
const practised=t=>SETS.some(s=>best(setKey(t.id,s.n))!=null);
function studyDays(){const loc=x=>{const d=new Date(x);return isNaN(d)?'':pYmd(d);};const days=new Set(store.attempts.map(a=>loc(a.ts||a.date)));if(typeof PS!=='undefined')Object.values(PS.done||{}).forEach(d=>days.add(loc(d)));try{Object.keys(LABST.days).forEach(d=>days.add(d));}catch(e){}return days;}
function streakDays(){const days=studyDays();
  const d=new Date();const key=x=>pYmd(x);let n=0;if(!days.has(key(d)))d.setDate(d.getDate()-1);while(days.has(key(d))){n++;d.setDate(d.getDate()-1);}return n;}
function ago(ts){const s=(Date.now()-ts)/1000;if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+' min ago';if(s<86400)return Math.floor(s/3600)+' h ago';const d=Math.floor(s/86400);return d===1?'yesterday':d+' days ago';}
function greet(){const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';}
// back to top
const toTop=el('button',{class:'totop',title:'Back to top','aria-label':'Back to top',onclick:()=>window.scrollTo({top:0,behavior:'smooth'})},'↑');document.body.append(toTop);
addEventListener('scroll',()=>toTop.classList.toggle('show',scrollY>700),{passive:true});
// keyboard: / or Ctrl+K to search
addEventListener('keydown',e=>{const tg=(e.target.tagName||'').toLowerCase();if(tg==='input'||tg==='textarea'||e.target.isContentEditable)return;
  if(false&&e.key.toLowerCase()==='b'&&!e.ctrlKey&&!e.metaKey&&view==='topic'&&!document.body.classList.contains('reading')&&!document.querySelector('.modal-bg')){openReader(current);return;}
  if(e.key==='/'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){if(view==='quiz')return;if(e.key==='/'&&view==='topic'&&tab==='notes')return;e.preventDefault();if(innerWidth<=900){$('#sidebar').classList.add('open');$('#scrim').classList.add('open');}$('#search').focus();}});
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(h==='labs'){if(view!=='labs')goLabs();}else if(h==='backup')goBackup();else if(h==='progress')goProgress();else if(h==='interview')goLearn();else if(h==='starred')goStarred();else if(h==='import')goImport();else if(h==='home')goHome();else if(h==='learn'){if(view!=='learn')goLearn();}else if(['account','settings','signin','look'].includes(h)){if(view!==h)goView(h);}else if(h==='timetable'&&PS.enabled)goPlan();else if(TOPICS.some(t=>t.id===h)&&(h!==current||view!=='topic'))go(h);});
$('#sideImp').addEventListener('click',goImport);$('#sideIv').hidden=true;$('#sideBk').addEventListener('click',()=>goBackup());
$('.logo').style.cursor='pointer';$('.logo').addEventListener('click',goHome);

// ---------- Diagrams & flows
const DIAG=(REALM.data('diagdata')||{});
const MERMAID_URL='vendor/npm_mermaid_11.12.0_dist_mermaid.min.js';
let mermaidP=null,dgSeq=0;
function loadMermaid(){if(window.mermaid)return Promise.resolve(window.mermaid);if(mermaidP)return mermaidP;
  mermaidP=new Promise((res,rej)=>{const s=document.createElement('script');s.src=MERMAID_URL;s.onload=()=>res(window.mermaid);s.onerror=()=>{mermaidP=null;rej(new Error('load'));};document.head.append(s);});return mermaidP;}
function mmConfig(dark){return{startOnLoad:false,securityLevel:'strict',htmlLabels:false,flowchart:{htmlLabels:false,curve:'basis',padding:12},sequence:{useMaxWidth:true,mirrorActors:false},gantt:{useWidth:820,fontSize:13,sectionFontSize:13,barHeight:24,barGap:6,leftPadding:120,topPadding:40},theme:'base',
  fontFamily:'Inter, Segoe UI, Arial, sans-serif',
  themeVariables:dark?{primaryColor:'#232A3B',primaryTextColor:'#E7EAF2',primaryBorderColor:'#7C93F5',lineColor:'#9AA3B5',secondaryColor:'#1C2232',tertiaryColor:'#1A1F2C',textColor:'#E7EAF2',noteBkgColor:'#3A3320',noteTextColor:'#F3E6C0',actorBkg:'#232A3B',actorBorder:'#7C93F5',actorTextColor:'#E7EAF2',actorLineColor:'#4A5168',signalColor:'#C9CFDB',signalTextColor:'#E7EAF2',clusterBkg:'#1C2232',clusterBorder:'#4A5168',edgeLabelBackground:'#1A1F2C',fontSize:'14px',pie1:'#7C93F5',pie2:'#3FB37A',pie3:'#D9A441',pie4:'#E06B63',pie5:'#B184E0',pie6:'#3BB3B8',pie7:'#9CC24E',pieSectionTextColor:'#10131B',pieTitleTextSize:'18px',pieStrokeColor:'#1A1F2C',pieOuterStrokeColor:'#1A1F2C',xyChart:{plotColorPalette:'#7C93F5, #3FB37A',backgroundColor:'transparent'}}
    :{primaryColor:'#EEF2FF',primaryTextColor:'#1F2433',primaryBorderColor:'#3B5BDB',lineColor:'#6B7385',secondaryColor:'#F3F5FA',tertiaryColor:'#FAFBFD',textColor:'#1F2433',noteBkgColor:'#FFF5DF',noteTextColor:'#5C4813',actorBkg:'#EEF2FF',actorBorder:'#3B5BDB',actorTextColor:'#1F2433',actorLineColor:'#C9CFDB',signalColor:'#4A5168',signalTextColor:'#1F2433',clusterBkg:'#F7F8FC',clusterBorder:'#C9CFDB',edgeLabelBackground:'#FFFFFF',fontSize:'14px',pie1:'#3B5BDB',pie2:'#1A7F4B',pie3:'#B7791F',pie4:'#C2463F',pie5:'#8A4FC2',pie6:'#0E8A8F',pie7:'#5F8A1E',pieSectionTextColor:'#FFFFFF',pieTitleTextSize:'18px',pieStrokeColor:'#FFFFFF',pieOuterStrokeColor:'#FFFFFF',xyChart:{plotColorPalette:'#7C93F5, #1A7F4B',backgroundColor:'transparent'}}};}
async function mermaidSvg(code,dark){const m=await loadMermaid();m.initialize(mmConfig(dark));const{svg}=await m.render('dg'+(++dgSeq),code);return svg;}
function safeSvg(str){const d=new DOMParser().parseFromString(str,'image/svg+xml');const root=d.documentElement;if(!root||root.nodeName!=='svg')return null;
  root.querySelectorAll('script,foreignObject,iframe,object,embed').forEach(n=>n.remove());
  root.querySelectorAll('*').forEach(n=>{[...n.attributes].forEach(a=>{if(/^on/i.test(a.name)||(/href$/i.test(a.name)&&!/^#/.test(a.value)))n.removeAttribute(a.name);});});
  [...root.attributes].forEach(a=>{if(/^on/i.test(a.name))root.removeAttribute(a.name);});
  return document.importNode(root,true);}
const isDark=()=>document.documentElement.getAttribute('data-theme')==='dark';
function figureEl(dg,user){const f=el('figure',{class:'diagram'+(user?' dg-user':''),contenteditable:'false','data-kind':dg.kind,'data-code':dg.code,'data-title':dg.title||'','data-caption':dg.caption||''},
    dg.title?el('div',{class:'dg-title',text:dg.title}):null,el('div',{class:'dg-view'}),dg.caption?el('figcaption',{class:'dg-cap',text:dg.caption}):null);return f;}
const SVGC={};async function renderFigure(f){const v=f.querySelector('.dg-view');if(!v)return;const ck=f.getAttribute('data-code')+isDark()+narrow();if(SVGC[ck]){v.replaceChildren(...SVGC[ck].map(x=>x.cloneNode(true)));return;}const kind=f.getAttribute('data-kind'),code=f.getAttribute('data-code')||'';
  if(kind==='svg'){const s=safeSvg(code);v.replaceChildren(s||el('p',{class:'muted',text:'Diagram unavailable'}));return;}
  v.replaceChildren(el('div',{class:'dg-load',text:'Drawing diagram…'}));
  try{const s=await fitSvg(code);if(s){const vb=(s.getAttribute('viewBox')||'').split(/[\s,]+/).map(Number);const nw=vb[2]||0;s.removeAttribute('height');s.setAttribute('width','100%');s.style.maxWidth=Math.min(nw||700,/^\s*(pie|xychart)/.test(code)?600:760)+'px';if(nw>640&&!narrow())s.style.minWidth='560px';}v.replaceChildren(s||el('p',{class:'muted',text:'Diagram unavailable'}));if(s&&s.style.minWidth)v.append(el('div',{class:'dg-swipe',text:'Swipe sideways to see the whole diagram →'}));if(s)SVGC[ck]=[...v.children].map(x=>x.cloneNode(true));}
  catch(e){v.replaceChildren(el('p',{class:'dg-err',text:e&&e.message==='load'?'Diagrams need an internet connection to draw.':'This flow has a syntax problem — edit it to fix.'}));}}
function hydrateDiagrams(root,id){if(!root)return;root.querySelectorAll('figure.diagram').forEach(f=>{
    if(f.classList.contains('dg-user')&&!f.querySelector('.dg-tools')){f.append(el('div',{class:'dg-tools'},
      el('button',{class:'btn sm ghost',onclick:e=>{e.stopPropagation();openFlowEditor(id,f);}},'Edit'),
      el('button',{class:'btn sm ghost',onclick:async e=>{e.stopPropagation();if(await ask('Delete this flow?','It will be removed from this chapter’s notes.','Delete')){f.remove();saveBody(id,root);toast('Flow deleted');}}},'Delete')));}
    renderFigure(f);});}
function flushDiagrams(t,idx,target){(DIAG[t.id]||[]).filter(d=>d.after===idx).forEach(d=>target.append(figureEl(d)));}
// ---- simple flow syntax → mermaid
function flowToMermaid(text,dir){const t=text.trim();if(!t)return '';
  if(/^(flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram|journey|gantt|timeline|mindmap|pie)\b/.test(t))return t;
  const ids=new Map();let n=0;const nodes=[];const edges=[];
  const shape=raw=>{let s=raw.trim();let l=s,o='["',c='"]';if(/^\(.*\)$/.test(s)){l=s.slice(1,-1);o='("';c='")';}else if(/^\{.*\}$/.test(s)){l=s.slice(1,-1);o='{"';c='"}';}else if(/^\[.*\]$/.test(s)){l=s.slice(1,-1);}
    l=l.trim().replace(/"/g,'#quot;');const key=l.toLowerCase();if(!ids.has(key)){const id='n'+(++n);ids.set(key,id);nodes.push(`  ${id}${o}${l}${c}`);}return ids.get(key);};
  for(const raw of t.split('\n')){const line=raw.trim();if(!line||line.startsWith('#'))continue;
    let label='';let body=line;const m=line.match(/^(.*?)\s*:\s*([^:>]+)$/);if(m&&m[1].includes('->')){body=m[1];label=m[2].trim();}
    const parts=body.split(/\s*-+>\s*/).filter(Boolean);if(parts.length<2){shape(parts[0]||line);continue;}
    for(let i=0;i<parts.length-1;i++){const a=shape(parts[i]),b=shape(parts[i+1]);const lb=(i===parts.length-2&&label)?`|"${label.replace(/"/g,'#quot;')}"|`:'';edges.push(`  ${a} -->${lb} ${b}`);}}
  return `flowchart ${dir||'LR'}\n${nodes.join('\n')}\n${edges.join('\n')}`;}
async function openFlowEditor(id,fig){
  const editing=!!fig;const title=el('input',{class:'field',placeholder:'Title (optional)',value:fig?fig.getAttribute('data-title'):''});
  const dirSel=el('select',{class:'field'},el('option',{value:'LR'},'Left → right'),el('option',{value:'TD'},'Top → down'));
  const src=el('textarea',{class:'field fl-src',rows:'6',placeholder:'Customer -> Mobile app -> API gateway -> Bank\nAPI gateway -> Fraud check : score\nFraud check -> {Approved?}'});
  if(fig){src.value=fig.getAttribute('data-src')||fig.getAttribute('data-code');dirSel.value=fig.getAttribute('data-dir')||'LR';}
  const prev=el('div',{class:'fl-prev'},el('p',{class:'muted',text:'Preview appears here'}));let tmr=null;
  const upd=()=>{clearTimeout(tmr);tmr=setTimeout(async()=>{const code=flowToMermaid(src.value,dirSel.value);if(!code){prev.replaceChildren(el('p',{class:'muted',text:'Preview appears here'}));return;}
    try{const svg=await mermaidSvg(code,isDark());const s=safeSvg(svg);prev.replaceChildren(s||el('p',{class:'dg-err',text:'Can’t draw this yet'}));}catch(e){prev.replaceChildren(el('p',{class:'dg-err',text:e&&e.message==='load'?'Needs an internet connection to draw.':'Can’t draw this yet — check the arrows (->).'}));}},350);};
  src.addEventListener('input',upd);dirSel.addEventListener('change',upd);if(fig)upd();
  const help=el('details',{class:'fl-help'},el('summary',{text:'How to write a flow'}),
    el('ul',null,el('li',{text:'One chain per line, steps joined by -> (e.g. App -> Gateway -> Bank).'}),
      el('li',{text:'Add a label to the last arrow with “ : label” (e.g. Gateway -> Bank : mTLS).'}),
      el('li',{text:'Use (Name) for a rounded step and {Question?} for a decision.'}),
      el('li',{text:'Same name = same box, so you can branch from earlier steps.'}),
      el('li',{text:'Advanced: paste any Mermaid diagram (starting with flowchart, sequenceDiagram…).'})));
  const body=el('div',{class:'fl-ed'},el('label',{text:'Title'}),title,el('label',{text:'Direction'}),dirSel,el('label',{text:'Steps'}),src,help,el('label',{text:'Preview'}),prev);
  const v=await modal({title:editing?'Edit flow':'Add a flow',body,buttons:[{label:'Cancel',value:null},{label:editing?'Save flow':'Add flow',value:'ok',primary:true}]});
  if(v!=='ok')return;const code=flowToMermaid(src.value,dirSel.value);if(!code)return;
  const nb=document.getElementById('notesBody');if(!nb)return;
  const nf=figureEl({kind:'mermaid',code,title:title.value.trim()},true);nf.setAttribute('data-src',src.value);nf.setAttribute('data-dir',dirSel.value);
  if(fig){fig.replaceWith(nf);}
  else{let target=null;const sel=window.getSelection();if(sel&&sel.rangeCount&&nb.contains(sel.anchorNode)){let n=sel.anchorNode;while(n&&n!==nb&&!(n.classList&&n.classList.contains('sec')))n=n.parentNode;if(n&&n!==nb)target=n;}
    if(lastFlowSec&&nb.contains(lastFlowSec))target=target||lastFlowSec;
    if(ED.keep&&nb.contains(ED.keep))ED.keep.after(nf);else if(target)target.append(nf);else nb.append(nf);}
  hydrateDiagrams(nb,current);saveBody(current,nb);nf.scrollIntoView({block:'center',behavior:'smooth'});toast(fig?'Flow updated':'Flow added');}
let lastFlowSec=null;
document.addEventListener('mousedown',e=>{const s=e.target.closest&&e.target.closest('#notesBody .sec');if(s)lastFlowSec=s;},true);
// ---- export: diagram → PNG
async function diagramPng(b){if(b.kind==='raster'){const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('img'));i.src=b.code;});const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0);return{url:c.toDataURL('image/png'),jpg:c.toDataURL('image/jpeg',0.85),w:img.naturalWidth/2,h:img.naturalHeight/2};}
  let svgStr;
  if(b.kind==='svg')svgStr=b.code;else svgStr=await mermaidSvg(b.code,false);
  const node=safeSvg(svgStr);if(!node)throw new Error('svg');
  let w=0,h=0;const vb=(node.getAttribute('viewBox')||'').split(/[\s,]+/).map(Number);if(vb.length===4){w=vb[2];h=vb[3];}
  if(!w){w=parseFloat(node.getAttribute('width'))||800;h=parseFloat(node.getAttribute('height'))||400;}
  node.setAttribute('width',w);node.setAttribute('height',h);node.removeAttribute('style');
  if(!node.getAttribute('xmlns'))node.setAttribute('xmlns','http://www.w3.org/2000/svg');
  const xml=new XMLSerializer().serializeToString(node);const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
  const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('img'));i.src=url;});
  const sc=2,c=document.createElement('canvas');c.width=Math.round(w*sc);c.height=Math.round(h*sc);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
  return{url:c.toDataURL('image/png'),jpg:c.toDataURL('image/jpeg',0.9),w,h};}
async function resolveImages(B){for(const b of B){if(b.k!=='img')continue;try{Object.assign(b,await diagramPng(b));}catch(e){b.failed=true;}}return B;}

// ---------- Book view (Kindle-style reader)
const RS=Object.assign({theme:(document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches))?'night':'paper',font:'serif',size:19,spacing:1.65,width:'normal'},lsGet('gk-reader',{}));
const RPOS=lsGet('gk-reader-pos',{});
let R=null;
function saveRS(){lsSet('gk-reader',RS);}
function loadReaderFont(){return;if(document.getElementById('rdFont'))return;const l=document.createElement('link');l.id='rdFont';l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;0,7..72,700;1,7..72,400&display=swap';document.head.append(l);}
function openReader(id,startAtEnd){const t=TOPICS.find(x=>x.id===(id||current));if(!t)return;loadReaderFont();closePop();hideSel();
  if(!R){R={};buildReaderShell();}
  R.t=t;R.atEnd=!!startAtEnd;document.body.classList.add('reading');R.root.classList.add('open');R.root.setAttribute('data-theme',RS.theme);setTimeout(()=>setThemeColor(getComputedStyle(R.root).backgroundColor),0);
  fillReader();}
function buildReaderShell(){
  const root=el('div',{class:'reader',id:'reader',role:'dialog','aria-label':'Book view'});
  const top=el('div',{class:'rd-top'},el('button',{class:'rd-btn',onclick:closeReader,title:'Close (Esc)','aria-label':'Close book view'},'✕'),
    el('div',{class:'rd-ttl'},el('span',{class:'rd-doc'}),el('strong',{class:'rd-name'})),
    el('button',{class:'rd-btn',title:'Contents',onclick:toggleToc},'☰'),el('button',{class:'rd-btn aa',title:'Display settings',onclick:toggleAa},'Aa'));
  const vp=el('div',{class:'rd-vp'});const content=el('div',{class:'rd-content'});vp.append(content);
  vp.addEventListener('click',e=>{if(e.target.closest('button,a,input,select,textarea,mark,figure,.cq,table'))return;const sel=window.getSelection();if(sel&&!sel.isCollapsed)return;
    const r=vp.getBoundingClientRect();const x=(e.clientX-r.left)/r.width;if(x<0.28)turn(-1);else if(x>0.72)turn(1);else if(TOUCH)root.classList.toggle('chrome');});
  const bar=el('div',{class:'rd-prog'},el('i'));
  const foot=el('div',{class:'rd-foot'},el('button',{class:'rd-btn sm',onclick:()=>chapter(-1),title:'Previous chapter'},'‹ Prev chapter'),el('span',{class:'rd-info'}),el('button',{class:'rd-btn sm',onclick:()=>chapter(1),title:'Next chapter'},'Next chapter ›'));
  const aa=el('div',{class:'rd-pop aa-pop'});const toc=el('div',{class:'rd-pop toc-pop'});
  root.append(top,vp,bar,foot,aa,toc);document.body.append(root);
  Object.assign(R,{root,vp,content,bar,foot,aa,toc,page:0,pages:1});
  addEventListener('resize',()=>{if(R.root.classList.contains('open'))layout(true);});
  let sx=null,sy=null;vp.addEventListener('touchstart',e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY;},{passive:true});
  vp.addEventListener('touchend',e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))turn(dx<0?1:-1);sx=null;},{passive:true});
  document.addEventListener('keydown',e=>{if(!R.root.classList.contains('open')||document.querySelector('.modal-bg'))return;
    if(e.key==='Escape'){if(R.aa.classList.contains('open')||R.toc.classList.contains('open')){R.aa.classList.remove('open');R.toc.classList.remove('open');}else closeReader();}
    else if(['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();turn(1);}else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();turn(-1);}});
}
function fillReader(){const t=R.t;const ts=TOPICS.filter(x=>x.doc===t.doc);const i=ts.findIndex(x=>x.id===t.id);
  R.root.querySelector('.rd-doc').textContent=t.doc;R.root.querySelector('.rd-name').textContent=t.title.replace(/^FINALE:\s*/,'');
  const words=(PLAIN[t.id]||'').split(/\s+/).length;R.words=words;
  const body=topicBody(t);body.className='rd-body';
  body.querySelectorAll('[contenteditable]').forEach(n=>n.removeAttribute('contenteditable'));
  const head=el('header',{class:'rd-chap'},el('div',{class:'rd-kicker',text:`${t.doc} · Chapter ${i+1} of ${ts.length}`}),el('h1',{text:t.title.replace(/^FINALE:\s*/,'')}),el('div',{class:'rd-rule'}));
  const mine=(store.notes[t.id]||{}).mine;
  R.content.replaceChildren(head,...(mine&&mine.trim()?[el('aside',{class:'rd-mine'},el('strong',{text:'My notes'}),el('p',{text:mine}))]:[]),body,
    el('div',{class:'rd-end'},el('p',{text:'End of chapter'}),i<ts.length-1?el('button',{class:'rd-next',onclick:()=>chapter(1)},`Next: ${ts[i+1].title.replace(/^FINALE:\s*/,'')} ›`):el('p',{class:'rd-done',text:`You’ve reached the end of ${t.doc}.`})));
  bindNotes(body,t.id);hydrateDiagrams(body,t.id);
  applyRS();
  const saved=RPOS[t.id];R.page=0;
  requestAnimationFrame(()=>{layout();if(R.atEnd)go2(R.pages-1);else if(saved&&saved<1)go2(Math.round(saved*(R.pages-1)));else go2(0);});
  // diagrams render async → relayout
  setTimeout(()=>layout(true),900);setTimeout(()=>layout(true),2500);
}
function applyRS(){const r=R.root;r.setAttribute('data-theme',RS.theme);setTimeout(()=>{if(r.classList.contains('open'))setThemeColor(getComputedStyle(r).backgroundColor);},0);r.style.setProperty('--rd-size',RS.size+'px');r.style.setProperty('--rd-lh',RS.spacing);
  r.style.setProperty('--rd-font',RS.font==='serif'?"'Literata', Georgia, 'Times New Roman', serif":"var(--font)");r.setAttribute('data-width',RS.width);}
function layout(keep){if(!R)return;const ratio=R.pages>1?R.page/(R.pages-1):0;
  const W=R.vp.clientWidth,H=R.vp.clientHeight;const two=W>=980&&RS.width!=='narrow';const G=two?72:40;
  const colW=two?(W-G)/2:W;R.step=W+G;
  Object.assign(R.content.style,{columnWidth:colW+'px',columnGap:G+'px',height:H+'px'});
  R.content.style.setProperty('--rd-colh',H+'px');
  R.pages=Math.max(1,Math.round((R.content.scrollWidth+G)/(W+G)));
  if(keep)R.page=Math.min(R.pages-1,Math.round(ratio*(R.pages-1)));go2(R.page);}
function go2(p){R.page=Math.max(0,Math.min(R.pages-1,p));R.content.style.transform=`translateX(${-R.page*R.step}px)`;
  const pct=R.pages>1?Math.round(R.page/(R.pages-1)*100):100;R.bar.firstChild.style.width=pct+'%';
  const left=Math.max(0,Math.round(R.words/200*(1-(R.pages>1?R.page/(R.pages-1):1))));
  R.foot.querySelector('.rd-info').textContent=`Page ${R.page+1} of ${R.pages} · ${pct}% · ${left?left+' min left in chapter':'chapter finished'}`;
  RPOS[R.t.id]=R.pages>1?R.page/(R.pages-1):0;lsSet('gk-reader-pos',RPOS);}
function turn(d){R.aa.classList.remove('open');R.toc.classList.remove('open');
  if(d>0&&R.page>=R.pages-1)return chapter(1);if(d<0&&R.page<=0)return chapter(-1,true);
  R.content.classList.add('anim');go2(R.page+d);}
function chapter(d,toEnd){const ts=TOPICS.filter(x=>x.doc===R.t.doc);const i=ts.findIndex(x=>x.id===R.t.id)+d;
  if(i<0||i>=ts.length){toast(d>0?'End of this subject':'Start of this subject');return;}
  current=ts[i].id;lsSet('gk-last',current);RPOS[current]=0;R.content.classList.remove('anim');openReader(current,toEnd);}
function closeReader(){if(!R)return;syncThemeColor();R.root.classList.remove('open','chrome');document.body.classList.remove('reading');R.aa.classList.remove('open');R.toc.classList.remove('open');
  if(view==='topic'){renderList();render();}}
function toggleAa(){R.toc.classList.remove('open');const p=R.aa;if(p.classList.toggle('open')){p.replaceChildren(
  el('div',{class:'aa-row'},el('span',{text:'Text size'}),el('div',{class:'aa-seg'},el('button',{onclick:()=>{RS.size=Math.max(14,RS.size-1);saveRS();applyRS();layout(true);}},'A−'),el('b',{text:String(RS.size)}),el('button',{onclick:()=>{RS.size=Math.min(28,RS.size+1);saveRS();applyRS();layout(true);}},'A+'))),
  el('div',{class:'aa-row'},el('span',{text:'Font'}),el('div',{class:'aa-seg'},...[['serif','Book'],['sans','Clean']].map(([k,l])=>el('button',{class:RS.font===k?'on':'',onclick:()=>{RS.font=k;saveRS();applyRS();toggleAa();toggleAa();layout(true);}},l)))),
  el('div',{class:'aa-row'},el('span',{text:'Spacing'}),el('div',{class:'aa-seg'},...[[1.45,'Tight'],[1.65,'Normal'],[1.9,'Loose']].map(([k,l])=>el('button',{class:RS.spacing===k?'on':'',onclick:()=>{RS.spacing=k;saveRS();applyRS();toggleAa();toggleAa();layout(true);}},l)))),
  el('div',{class:'aa-row'},el('span',{text:'Page'}),el('div',{class:'aa-seg'},...[['normal','Two pages'],['narrow','One page']].map(([k,l])=>el('button',{class:RS.width===k?'on':'',onclick:()=>{RS.width=k;saveRS();applyRS();toggleAa();toggleAa();layout(true);}},l)))),
  el('div',{class:'aa-row'},el('span',{text:'Theme'}),el('div',{class:'aa-themes'},...[['paper','Paper'],['sepia','Sepia'],['night','Night']].map(([k,l])=>el('button',{class:'th '+k+(RS.theme===k?' on':''),onclick:()=>{RS.theme=k;saveRS();applyRS();toggleAa();toggleAa();}},l)))));}}
function toggleToc(){R.aa.classList.remove('open');const p=R.toc;if(p.classList.toggle('open')){const ts=TOPICS.filter(x=>x.doc===R.t.doc);
  p.replaceChildren(el('div',{class:'toc-h',text:R.t.doc}),el('div',{class:'toc-list'},...ts.map((x,i)=>el('button',{class:'toc-i'+(x.id===R.t.id?' on':''),onclick:()=>{p.classList.remove('open');current=x.id;openReader(x.id);}},el('span',{class:'toc-n',text:String(i+1)}),el('span',{text:x.title.replace(/^FINALE:\s*/,'Finale: ')})))));
  const on=p.querySelector('.toc-i.on');if(on)on.scrollIntoView({block:'center'});}}

// ---------- Custom subjects & imported topics
const CUSTOM=Object.assign({subjects:{},topics:[]},lsGet('gk-custom',{}));
if(Array.isArray(CUSTOM.subjects))CUSTOM.subjects={};
const CPAL=['#D9480F','#0B7285','#2F9E44','#862E9C','#C2255C','#1864AB','#E67700','#5F3DC4'];
function cVar(name){let h=7;for(const c of name)h=(h*31+c.charCodeAt(0))|0;return '--d-u'+Math.abs(h).toString(36);}
function htmlText(h){const d=new DOMParser().parseFromString('<div>'+h+'</div>','text/html');return d.body.textContent.replace(/\s+/g,' ').trim();}
function applyCustom(){
  for(let i=TOPICS.length-1;i>=0;i--)if(TOPICS[i].custom){delete PLAIN[TOPICS[i].id];TOPICS.splice(i,1);}
  for(let i=DOCS.length-1;i>=0;i--)if(DOCS[i].custom)DOCS.splice(i,1);
  const live=CUSTOM.topics.filter(t=>!t.deleted).sort((a,b)=>(a.order||0)-(b.order||0));
  const names=[...new Set(live.map(t=>t.doc))];
  names.forEach(n=>{if(DOCS.some(d=>d.name===n))return;const s=CUSTOM.subjects[n]||{color:CPAL[0]};const v=cVar(n);document.documentElement.style.setProperty(v,s.color);DOCS.push({name:n,v,custom:true});});
  live.forEach(t=>{TOPICS.push({id:t.id,doc:t.doc,title:t.title,diff:t.diff||'Medium',notes:'',html:t.html,custom:true});PLAIN[t.id]=htmlText(t.html);});
  if(typeof rebuildDocSel==='function')rebuildDocSel();
}
function saveCustom(changedIds){CUSTOM.updated=new Date().toISOString();lsSet('gk-custom',CUSTOM);
  if(store.customCol){const col=store.customCol;col.doc('_subjects').set({subjects:CUSTOM.subjects,updated:CUSTOM.updated}).catch(()=>{});
    (changedIds||[]).forEach(id=>{const t=CUSTOM.topics.find(x=>x.id===id);if(t)col.doc(id).set(t).catch(()=>{});});}}
async function syncCustom(base){try{store.customCol=base.collection('custom');const snap=await store.customCol.limit(1000).get();let changed=false;const remoteIds=new Set();
  snap.docs.forEach(d=>{const v=d.data();if(!v)return;if(d.id==='_subjects'){Object.entries(v.subjects||{}).forEach(([k,s])=>{if(!CUSTOM.subjects[k]){CUSTOM.subjects[k]=s;changed=true;}});return;}
    const loc=CUSTOM.topics.find(t=>t.id===d.id);if(!loc||(loc.updated||'')<=(v.updated||''))remoteIds.add(d.id);if(!loc){CUSTOM.topics.push(v);changed=true;}else if((v.updated||'')>(loc.updated||'')){Object.assign(loc,v);changed=true;}});
  const up=CUSTOM.topics.filter(t=>!remoteIds.has(t.id)).map(t=>t.id);
  lsSet('gk-custom',CUSTOM);if(up.length||Object.keys(CUSTOM.subjects).length)saveCustom(up);
  if(changed){applyCustom();renderList();if(view!=='quiz')render();}}catch(e){console.warn('custom sync',e);}}
function deleteCustomTopic(id){const t=CUSTOM.topics.find(x=>x.id===id);if(!t)return;if(store.notes[id]){store.notes[id]={html:'',mine:'',updated:new Date().toISOString()};lsSet('gk-notes',store.notes);if(store.notesCol)store.notesCol.doc(id).set(store.notes[id]).catch(()=>{});}Object.keys(store.sets).filter(k=>k.startsWith(id+'_s')).forEach(k=>{delete store.sets[k];});if(INTV[id]){delete INTV[id];lsSet('gk-interview',INTV);}lsSet('gq-sets',store.sets);t.deleted=true;t.html='';t.updated=new Date().toISOString();saveCustom([id]);
  applyCustom();const nx=TOPICS.find(x=>x.doc===t.doc)||TOPICS[0];current=nx.id;renderList();render();toast('Chapter deleted');}
async function manageCustom(t){const ct=CUSTOM.topics.find(x=>x.id===t.id);if(!ct)return;
  const title=el('input',{class:'field',value:ct.title});const diff=el('select',{class:'field'},...['Easy','Medium','Hard'].map(d=>el('option',{value:d},d)));diff.value=ct.diff||'Medium';
  const v=await modal({title:'Imported chapter',body:el('div',null,el('label',{text:'Title'}),title,el('label',{text:'Difficulty'}),diff,el('p',{class:'hint',style:'margin-top:10px',text:`Subject: ${ct.doc}`})),buttons:[{label:'Delete chapter',value:'del'},{label:'Cancel',value:null},{label:'Save',value:'ok',primary:true}]});
  if(v==='ok'){ct.title=title.value.trim()||ct.title;ct.diff=diff.value;ct.updated=new Date().toISOString();saveCustom([ct.id]);applyCustom();renderList();render();}
  else if(v==='del'){if(await ask('Delete this chapter?',`“${ct.title}” and its notes will be removed from your Study Hub.`,'Delete'))deleteCustomTopic(ct.id);}}
// ---- import wizard
let IMP=null;
function loadMammoth(){if(window.mammoth)return Promise.resolve(window.mammoth);return new Promise((res,rej)=>{const s=document.createElement('script');s.src='vendor/ajax_libs_mammoth_1.8.0_mammoth.browser.min.js';s.onload=()=>res(window.mammoth);s.onerror=()=>rej(new Error('load'));document.head.append(s);});}
function compressImg(url){return new Promise(res=>{const i=new Image();i.onload=()=>{const max=900,sc=Math.min(1,max/i.width);const c=document.createElement('canvas');c.width=Math.round(i.width*sc);c.height=Math.round(i.height*sc);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',0.72));};i.onerror=()=>res(null);i.src=url;});}
async function goImport(){if(busy||!(await leaveQuiz()))return;view='import';try{history.replaceState(null,'','#import');}catch(e){}closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
function docBlocks(html){const d=new DOMParser().parseFromString('<div>'+html+'</div>','text/html');const B=[];
  const walk=n=>{[...n.children].forEach(c=>{const tg=c.tagName;const text=c.textContent.replace(/\s+/g,' ').trim();
    if(/^H[1-6]$/.test(tg)){if(text)B.push({t:'h',lvl:+tg[1],text});}
    else if(tg==='P'){const img=c.querySelector('img');if(img&&!text){if(img.getAttribute('src'))B.push({t:'img',src:img.getAttribute('src')});}else if(text){const bold=!!c.querySelector('strong')&&[...c.querySelectorAll('strong')].map(s=>s.textContent).join('').replace(/\s+/g,' ').trim()===text;B.push({t:'p',html:c.innerHTML,text,bold});}}
    else if(tg==='UL'||tg==='OL'){B.push({t:'list',tag:tg.toLowerCase(),html:c.innerHTML,text:[...c.querySelectorAll('li')].map(li=>li.textContent.replace(/\s+/g,' ').trim()).join(' · ')});}
    else if(tg==='TABLE'){B.push({t:'table',html:c.innerHTML,text});}
    else if(c.children.length)walk(c);else if(text)B.push({t:'p',html:c.innerHTML,text});});};
  walk(d.body.firstChild);return B;}
function splitByHeadings(B){const lv=[...new Set(B.filter(b=>b.t==='h').map(b=>b.lvl))].sort();if(!lv.length)return null;
  const tl=lv[0],sl=lv[1];const topics=[];
  B.forEach((b,i)=>{if(b.t==='h'&&b.lvl===tl)topics.push({start:i,title:b.text,sections:[]});else if(b.t==='h'&&b.lvl===sl&&topics.length)topics[topics.length-1].sections.push({start:i,title:b.text});});
  if(!topics.length)return null;if(topics[0].start>0&&B.slice(0,topics[0].start).some(b=>b.t!=='h'))topics.unshift({start:0,title:'Introduction',sections:[],synthetic:true});return topics;}
function splitByContent(B){const isNum=t=>/^(\d+[\.\)]\s+|(topic|chapter|module|unit|lesson|part)\s+\d+\b)/i.test(t);const isSub=t=>/^\d+\.\d+[\.\)]?\s+/.test(t);
  const short=b=>(b.t==='p'||b.t==='h')&&b.text.length<=90&&!/[.:;,]$/.test(b.text);
  const caps=b=>b.text.length>=4&&b.text===b.text.toUpperCase()&&/[A-Z]{3}/.test(b.text);
  let topicIdx=B.map((b,i)=>short(b)&&(isNum(b.text)||caps(b)||(b.t==='h'))&&!isSub(b.text)?i:-1).filter(i=>i>=0);
  let secIdx=B.map((b,i)=>short(b)&&(isSub(b.text)||b.bold)&&!topicIdx.includes(i)?i:-1).filter(i=>i>=0);
  if(!topicIdx.length){topicIdx=secIdx;secIdx=[];}
  if(!topicIdx.length)return [{start:0,title:(B.find(b=>b.text)||{text:'Imported notes'}).text.slice(0,60),sections:[]}];
  const topics=topicIdx.map(i=>({start:i,title:B[i].text.replace(/^(\d+[\.\)]\s+|(topic|chapter|module|unit|lesson|part)\s+\d+\s*[:\-–.]?\s*)/i,'').trim()||B[i].text,sections:[]}));
  secIdx.forEach(i=>{const tp=[...topics].reverse().find(t=>t.start<i);if(tp)tp.sections.push({start:i,title:B[i].text.replace(/^\d+\.\d+[\.\)]?\s+/,'')});});
  if(topics[0].start>0)topics.unshift({start:0,title:'Introduction',sections:[],synthetic:true});return topics;}
async function aiOnce(system,user,opts={}){const MT=opts.maxTokens||4096,SG=opts.signal;
  if(AI.provider==='gemini'){if(!AI.key)throw {msg:'Add your Gemini key in ✦ Ask AI → Settings first.'};if(!AI.model)await fetchModels();
    let r;try{r=await fetch(`${GEM}/models/${encodeURIComponent(AI.model)}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':AI.key},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:user}]}],generationConfig:{temperature:opts.temperature??0.2,maxOutputTokens:MT,responseMimeType:'application/json'}}),signal:SG});}catch(e){if(e&&e.name==='AbortError')throw e;throw {msg:'blocked'};}
    const j=await r.json().catch(()=>({}));if(!r.ok)throw {msg:(j.error&&j.error.message)||('Error '+r.status)};return ((((j.candidates||[])[0]||{}).content||{}).parts||[]).map(p=>p.text||'').join('');}
  if(AI.provider==='groq'){if(!AI.groqKey)throw {msg:'Add your Groq key in ✦ Ask AI → Settings first.'};if(!AI.groqModel)await fetchGroqModels();
    let r;try{r=await fetch(GROQ+'/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+AI.groqKey},body:JSON.stringify({model:AI.groqModel,temperature:opts.temperature??0.2,max_tokens:MT,response_format:{type:'json_object'},messages:[{role:'system',content:system},{role:'user',content:user}]}),signal:SG});}catch(e){if(e&&e.name==='AbortError')throw e;throw {msg:'blocked'};}
    const j=await r.json().catch(()=>({}));if(!r.ok)throw {msg:r.status===429?'Groq free limit reached — try again in a minute.':r.status===413?'This document is too long for the AI suggestion. Use “Suggest from content” instead.':(j.error&&j.error.message)||('Error '+r.status)};return (((j.choices||[])[0]||{}).message||{}).content||'';}
  if(!sample)throw {msg:'Choose Gemini or Groq in ✦ Ask AI → Settings to use AI suggestions here.'};
  const res=await sample([{role:'user',content:system+'\n\n'+user}],{cache:false,modelTier:'quick'});return res.text;}
async function splitByAI(B){const lines=B.map((b,i)=>`[${i}] ${b.t==='h'?'(H'+b.lvl+') ':b.bold?'(bold) ':b.t==='list'?'(list) ':b.t==='table'?'(table) ':b.t==='img'?'(image)':''}${(b.text||'').slice(0,90)}`).slice(0,700);
  const sys='You organise study notes. Given numbered paragraphs from a document, split them into study topics and sections. Reply with JSON only: {"topics":[{"start":<paragraph number where the topic starts>,"title":"short topic title (max 8 words)","sections":[{"start":<number>,"title":"short section title"}]}]}. Topics must be in order, cover the whole document, and start at 0. Prefer 300–1500 words per topic. Sections are optional and must start after their topic start. Titles must be plain, clear and based on the content.';
  const txt=await aiOnce(sys,lines.join('\n'));const m=txt.match(/\{[\s\S]*\}/);if(!m)throw {msg:'The AI reply could not be read. Try again.'};
  const j=JSON.parse(m[0]);const topics=(j.topics||[]).filter(t=>Number.isInteger(t.start)&&t.start>=0&&t.start<B.length).map(t=>({start:t.start,title:String(t.title||'Untitled').slice(0,90),sections:(t.sections||[]).filter(s=>Number.isInteger(s.start)&&s.start>t.start&&s.start<B.length).map(s=>({start:s.start,title:String(s.title||'').slice(0,90)}))}));
  topics.sort((a,b)=>a.start-b.start);if(!topics.length)throw {msg:'The AI didn’t suggest any chapters. Try again.'};if(topics[0].start!==0)topics[0].start=0;
  for(let i=1;i<topics.length;i++)if(topics[i].start<=topics[i-1].start)topics.splice(i--,1);return topics;}
function topicRange(i){const tp=IMP.topics[i];const end=i<IMP.topics.length-1?IMP.topics[i+1].start:IMP.blocks.length;return [tp.start,end];}
function blockHtml(b){if(b.t==='p')return `<p>${b.html}</p>`;if(b.t==='list')return `<${b.tag}>${b.html}</${b.tag}>`;if(b.t==='table')return `<div class="tbl"><table>${b.html}</table></div>`;if(b.t==='img')return `<p><img src="${b.src}" alt=""></p>`;if(b.t==='h')return `<p><strong>${b.text.replace(/</g,'&lt;')}</strong></p>`;return '';}
function buildTopicHtml(i){const tp=IMP.topics[i];const[s,e]=topicRange(i);const B=IMP.blocks;const secStarts=new Map(tp.sections.map(x=>[x.start,x.title]));
  let html='',open=false,n=0;let k=s;const first=B[s];if(first&&(first.t==='h'||(first.t==='p'&&first.text===tp.title)||secStarts.has(s)===false&&first.text&&first.text.replace(/^(\d+[\.\)]\s+|(topic|chapter|module|unit|lesson|part)\s+\d+\s*[:\-–.]?\s*)/i,'').trim()===tp.title))k=s+1;
  const lead=[];while(k<e&&!secStarts.has(k)){lead.push(B[k]);k++;}
  if(lead.length){const words=lead.map(b=>b.text||'').join(' ').split(/\s+/).length;
    if(lead.length===1&&lead[0].t==='p'&&words<120)html+=`<div class="short"><h4>Summary</h4><p>${lead[0].html}</p></div>`;
    else{n++;html+=`<section class="sec"><div class="sec-h"><span class="num">${n}</span><h3>Overview</h3></div>${lead.map(blockHtml).join('')}</section>`;}}
  for(;k<e;k++){const b=B[k];if(secStarts.has(k)){if(open)html+='</section>';n++;html+=`<section class="sec"><div class="sec-h"><span class="num">${n}</span><h3>${(secStarts.get(k)||b.text||'Section').replace(/</g,'&lt;')}</h3></div>`;open=true;
      if(b.t==='h'||(b.bold&&b.text===secStarts.get(k))||(/^\d+\.\d+/.test(b.text||'')&&b.text.length<=90))continue;}
    if(!open){n++;html+=`<section class="sec"><div class="sec-h"><span class="num">${n}</span><h3>Notes</h3></div>`;open=true;}
    html+=blockHtml(b);}
  if(open)html+='</section>';
  const frag=cleanHTML(html);const box=document.createElement('div');box.append(frag);return box.innerHTML;}
function impTopicStats(i){const[s,e]=topicRange(i);const bl=IMP.blocks.slice(s,e);return{words:bl.map(b=>b.text||'').join(' ').split(/\s+/).filter(Boolean).length,imgs:bl.filter(b=>b.t==='img').length,secs:IMP.topics[i].sections.length};}
async function impHandleFile(file){IMP={file:file.name,blocks:[],topics:[],mode:'headings',subjectMode:'existing',subject:(DOCS.find(d=>d.name===current&&false)||DOCS[0]).name,newName:'',newColor:CPAL[(DOCS.length)%CPAL.length],open:-1,loading:true};render();
  try{const m=await loadMammoth();const buf=await file.arrayBuffer();
    const res=await m.convertToHtml({arrayBuffer:buf},{convertImage:m.images.imgElement(async image=>{const b=await image.read('base64');const c=await compressImg(`data:${image.contentType};base64,${b}`);return {src:c||''};})});
    IMP.blocks=docBlocks(res.value);
    const subj=IMP.blocks.findIndex(b=>/^subject\s*:/i.test(b.text||''));if(subj>=0){const name=IMP.blocks[subj].text.replace(/^subject\s*:\s*/i,'').trim();IMP.blocks.splice(subj,1);const ex=DOCS.find(d=>d.name.toLowerCase()===name.toLowerCase());if(ex){IMP.subjectMode='existing';IMP.subject=ex.name;}else if(name){IMP.subjectMode='new';IMP.newName=name;}}
    if(!IMP.blocks.length)throw new Error('empty');
    const h=splitByHeadings(IMP.blocks);if(h){IMP.topics=h;IMP.mode='headings';}else{IMP.topics=splitByContent(IMP.blocks);IMP.mode='content';IMP.note='No headings found in this document, so chapters were suggested from the content. You can adjust them or try “Suggest with AI”.';}
    IMP.topics.forEach(t=>{t.include=true;t.diff='Medium';});IMP.loading=false;render();}
  catch(e){IMP.loading=false;IMP.error=e&&e.message==='load'?'Couldn’t load the Word reader — check your internet connection.':e&&e.message==='empty'?'This document seems to be empty.':'Couldn’t read this file. Make sure it is a .docx Word document.';render();}}
function impResplit(mode){if(!IMP)return;IMP.note='';if(mode==='headings'){const h=splitByHeadings(IMP.blocks);if(!h){toast('This document has no headings — try another option');return;}IMP.topics=h;}else IMP.topics=splitByContent(IMP.blocks);
  IMP.mode=mode;IMP.open=-1;IMP.topics.forEach(t=>{t.include=true;t.diff='Medium';});render();}
async function impAI(){if(!IMP)return;IMP.aiBusy=true;render();try{const t=await splitByAI(IMP.blocks);IMP.topics=t;IMP.mode='ai';IMP.open=-1;IMP.topics.forEach(x=>{x.include=true;x.diff='Medium';});IMP.note='';}
  catch(e){tell('AI suggestion didn’t work',e&&e.msg==='blocked'?(HOSTED?'This page can’t reach outside AI services from inside Claude. Use your GitHub site, or choose Claude in ✦ Ask AI → Settings.':'Couldn’t reach the AI service. Check your connection.'):(e&&e.msg)||'Please try again.');}
  IMP.aiBusy=false;render();}
function impStartAt(bi,kind){const ti=IMP.topics.findIndex((t,i)=>{const[s,e]=topicRange(i);return bi>=s&&bi<e;});if(ti<0)return;const b=IMP.blocks[bi];const title=(b.text||'New chapter').slice(0,80);
  if(kind==='topic'){if(IMP.topics.some(t=>t.start===bi))return;const tp=IMP.topics[ti];const moved=tp.sections.filter(s=>s.start>bi);tp.sections=tp.sections.filter(s=>s.start<bi);IMP.topics.splice(ti+1,0,{start:bi,title,sections:moved,include:true,diff:'Medium'});IMP.open=ti+1;}
  else{const tp=IMP.topics[ti];if(bi===tp.start||tp.sections.some(s=>s.start===bi))return;tp.sections.push({start:bi,title});tp.sections.sort((a,b)=>a.start-b.start);}
  render();}
function impMerge(i){if(i<=0)return;const a=IMP.topics[i-1],b=IMP.topics[i];a.sections=a.sections.concat([{start:b.start,title:b.title}],b.sections).sort((x,y)=>x.start-y.start);IMP.topics.splice(i,1);IMP.open=i-1;render();}
async function impCommit(){const subject=IMP.subjectMode==='new'?IMP.newName.trim():IMP.subject;if(!subject){tell('Subject needed','Type a name for the new subject.');return;}
  const inc=IMP.topics.map((t,i)=>[t,i]).filter(([t])=>t.include);if(!inc.length){tell('Nothing selected','Tick at least one chapter to add.');return;}
  if(IMP.subjectMode==='new'){if(DOCS.some(d=>d.name.toLowerCase()===subject.toLowerCase())){tell('Name already used','Choose “Existing subject” or a different name.');return;}CUSTOM.subjects[subject]={color:IMP.newColor};}
  const now=new Date().toISOString();const base=Date.now().toString(36);const ids=[];let order=CUSTOM.topics.length;const big=[];
  inc.forEach(([t,i],k)=>{const html=buildTopicHtml(i);const id=`U-${base}${k.toString(36)}`;ids.push(id);if(html.length>(HOSTED?240000:900000))big.push(t.title);
    CUSTOM.topics.push({id,doc:subject,title:t.title.trim()||'Untitled',diff:t.diff||'Medium',html,order:order++,source:IMP.file,created:now,updated:now});});
  saveCustom(ids);applyCustom();const first=ids[0];IMP=null;current=first;view='topic';tab='notes';try{history.replaceState(null,'','#'+first);}catch(e){}renderList();renderNav();render();window.scrollTo(0,0);
  toast(`${ids.length} chapter${ids.length>1?'s':''} added to ${subject}`);
  if(big.length)tell('Some chapters are very large',`${big.join(', ')} ${big.length>1?'are':'is'} large (mostly images) and may not sync to other devices. Consider splitting or removing images.`);}
function renderImport(){const m=$('#main'),w=el('div',{class:'wrap imp'});
  w.append(mBar('Import a Word file',()=>goView('account')),el('p',{class:'mlead',text:'Add your own chapters to a subject or a new one.'}));
  if(!IMP||(!IMP.blocks.length&&!IMP.loading)){
    const inp=el('input',{type:'file',accept:'.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',style:'display:none',onchange:e=>{const f=e.target.files[0];if(f)impHandleFile(f);}});
    const drop=el('label',{class:'imp-drop'},inp,el('div',{class:'imp-ic'},mi('file',40)),el('strong',{style:'font-size:17px',text:'Choose a Word file'}),el('span',{class:'muted',text:'.docx, or drag and drop it here'}));
    drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('over');});drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
    drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');const f=e.dataTransfer.files[0];if(f)impHandleFile(f);});
    w.append(drop);if(IMP&&IMP.error)w.append(el('p',{class:'dg-err',text:IMP.error}));
    w.append(el('section',{class:'card tips'},el('strong',{text:'For the best result'}),el('ul',{style:'padding-left:20px;line-height:1.6;margin-bottom:0'},
      el('li',{text:'Use Word’s Heading 1 style for each chapter and Heading 2 for sections inside a chapter.'}),
      el('li',{text:'No headings? The app can suggest chapters from the content, or with AI.'}),
      el('li',{text:'Optional: add a first line like “Subject: Indian History” to pick the subject automatically.'}),
      el('li',{text:'Paragraphs, bullet lists, tables and images are kept.'}))));
    const mine=CUSTOM.topics.filter(t=>!t.deleted);if(mine.length){const by={};mine.forEach(t=>(by[t.doc]=by[t.doc]||[]).push(t));
      w.append(el('section',{class:'card'},el('h3',{text:'Your imported chapters'}),...Object.entries(by).map(([d,ts])=>el('div',{class:'imp-mine'},el('strong',{text:`${d} (${ts.length})`}),el('div',{class:'chips'},...ts.map(t=>el('button',{class:'chip',onclick:()=>go(t.id)},t.title)))))));}
    m.replaceChildren(w);return;}
  if(IMP.loading){w.append(el('div',{class:'card'},el('p',{text:`Reading ${IMP.file}…`})));m.replaceChildren(w);return;}
  // subject
  const sub=el('section',{class:'card'},el('h3',{text:'1. Choose the subject'}));
  const seg=el('div',{class:'seg'},el('button',{role:'tab','aria-selected':String(IMP.subjectMode==='existing'),onclick:()=>{IMP.subjectMode='existing';render();}},'Existing subject'),el('button',{role:'tab','aria-selected':String(IMP.subjectMode==='new'),onclick:()=>{IMP.subjectMode='new';render();}},'New subject'));
  sub.append(seg);
  if(IMP.subjectMode==='existing'){const s=el('select',{class:'field'},...DOCS.map(d=>el('option',{value:d.name},d.name)));s.value=IMP.subject;s.onchange=()=>{IMP.subject=s.value;};sub.append(s);}
  else{const n=el('input',{class:'field',placeholder:'e.g. Product Management',value:IMP.newName});n.oninput=()=>{IMP.newName=n.value;};
    const cols=el('div',{class:'imp-cols'},...CPAL.map(c=>el('button',{class:'imp-col'+(IMP.newColor===c?' on':''),style:`background:${c}`,'aria-label':'Colour',onclick:()=>{IMP.newColor=c;render();}})));sub.append(n,el('label',{class:'imp-lbl',text:'Colour'}),cols);}
  w.append(sub);
  // split
  const sp=el('section',{class:'card'},el('h3',{text:'2. Check the chapters'}),el('p',{class:'muted',text:`From “${IMP.file}” — ${IMP.blocks.length} paragraphs. Choose how to split it into chapters:`}));
  sp.append(el('div',{class:'seg imp-modes'},
    el('button',{role:'tab','aria-selected':String(IMP.mode==='headings'),onclick:()=>impResplit('headings')},'Document headings'),
    el('button',{role:'tab','aria-selected':String(IMP.mode==='content'),onclick:()=>impResplit('content')},'Suggest from content'),
    el('button',{role:'tab','aria-selected':String(IMP.mode==='ai'),onclick:impAI,disabled:IMP.aiBusy},IMP.aiBusy?'Asking AI…':'✦ Suggest with AI')));
  if(IMP.note)sp.append(el('p',{class:'notice',text:IMP.note}));
  const list=el('div',{class:'imp-list'});
  IMP.topics.forEach((t,i)=>{const st=impTopicStats(i);const title=el('input',{class:'field imp-title',value:t.title});title.oninput=()=>{t.title=title.value;};
    const cb=el('input',{type:'checkbox'});cb.checked=t.include!==false;cb.onchange=()=>{t.include=cb.checked;};
    const diff=el('select',{class:'field imp-diff'},...['Easy','Medium','Hard'].map(d=>el('option',{value:d},d)));diff.value=t.diff||'Medium';diff.onchange=()=>{t.diff=diff.value;};
    const row=el('div',{class:'imp-t'+(t.include===false?' off':'')},el('label',{class:'imp-cb'},cb),el('span',{class:'imp-n',text:String(i+1)}),
      el('div',{class:'imp-main'},title,el('div',{class:'imp-meta'},`${st.words} words · ${st.secs} section${st.secs===1?'':'s'}${st.imgs?` · ${st.imgs} image${st.imgs>1?'s':''}`:''}`,t.sections.length?el('span',{class:'imp-secs',text:' — '+t.sections.map(s=>s.title).slice(0,4).join(' · ')+(t.sections.length>4?' …':'')}):null)),
      diff,el('div',{class:'imp-acts'},el('button',{class:'btn sm ghost',onclick:()=>{IMP.open=IMP.open===i?-1:i;render();}},IMP.open===i?'Hide':'Preview'),i>0?el('button',{class:'btn sm ghost',title:'Merge into the chapter above',onclick:()=>impMerge(i)},'Merge ↑'):null));
    list.append(row);
    if(IMP.open===i){const[s,e]=topicRange(i);const pv=el('div',{class:'imp-pv'},el('p',{class:'muted',text:'Tap “New chapter” or “New section” next to any paragraph to start one there.'}));
      for(let k=s;k<e;k++){const b=IMP.blocks[k];const isSec=t.sections.find(x=>x.start===k);
        const content=b.t==='img'?el('img',{src:b.src,alt:''}):el('div',{class:'imp-txt'+(b.t==='h'||b.bold?' hd':''),text:(b.t==='list'?'• ':b.t==='table'?'[table] ':'')+(b.text||'').slice(0,240)});
        pv.append(el('div',{class:'imp-b'+(k===s?' first':'')+(isSec?' sec':'')},isSec?el('span',{class:'imp-tag',text:'Section: '+isSec.title}):null,content,
          k===s?null:el('div',{class:'imp-bacts'},el('button',{class:'lnk',onclick:()=>impStartAt(k,'topic')},'New chapter'),isSec?el('button',{class:'lnk',onclick:()=>{t.sections=t.sections.filter(x=>x.start!==k);render();}},'Remove section'):el('button',{class:'lnk',onclick:()=>impStartAt(k,'section')},'New section'))));}
      list.append(pv);}});
  sp.append(list);w.append(sp);
  const n=IMP.topics.filter(t=>t.include!==false).length;const subjName=IMP.subjectMode==='new'?(IMP.newName||'new subject'):IMP.subject;
  w.append(el('div',{class:'imp-foot'},el('button',{class:'btn ghost',onclick:()=>{IMP=null;render();}},'Cancel'),el('button',{class:'btn primary',onclick:impCommit},`Add ${n} chapter${n===1?'':'s'} to ${subjName}`)));
  m.replaceChildren(w);}

// ================= Stars =================
const STARS=Object.assign({topics:{},questions:{},updated:''},lsGet('gk-stars',{}));
function saveStars(){STARS.updated=new Date().toISOString();lsSet('gk-stars',STARS);ssPush('stars');}
const isStarT=id=>!!STARS.topics[id];
const qKey=(k,q)=>k+'#'+(q.q||'').slice(0,80);
const isStarQ=(k,q)=>!!STARS.questions[qKey(k,q)];
function toggleStarT(id){if(STARS.topics[id])delete STARS.topics[id];else STARS.topics[id]=new Date().toISOString();saveStars();renderList();toast(isStarT(id)?'Chapter starred ★':'Star removed');}
function toggleStarQ(t,s,q){const k=setKey(t.id,s.n),key=qKey(k,q);if(STARS.questions[key])delete STARS.questions[key];else STARS.questions[key]={topic:t.id,set:s.n,ts:new Date().toISOString(),q:{type:q.type,q:q.q,options:q.options,answer:q.answer,explanation:q.explanation}};saveStars();toast(STARS.questions[key]?'Question starred ★':'Star removed');return !!STARS.questions[key];}
function starBtn(on,onclick,label){const b=el('button',{class:'starbtn'+(on?' on':''),title:on?'Remove star':'Star to revisit','aria-label':label||'Star','aria-pressed':String(on)},mi('star',21));b.onclick=e=>{e.stopPropagation();const r=onclick();if(typeof r==='boolean'){b.classList.toggle('on',r);b.setAttribute('aria-pressed',String(r));}};return b;}
async function syncMeta(base){try{store.metaCol=base.collection('meta');if(FB.user)return;syncQst();const d=await store.metaCol.doc('stars').get();const v=d&&d.exists?d.data():(d&&d.data?d.data():null);
  if(v&&(v.updated||'')>(STARS.updated||'')){Object.assign(STARS,v);lsSet('gk-stars',STARS);renderList();if(view==='starred')render();}else if(STARS.updated)store.metaCol.doc('stars').set(STARS).catch(()=>{});}catch(e){}}
async function goStarred(){if(busy||!(await leaveQuiz()))return;view='starred';try{history.replaceState(null,'','#starred');}catch(e){}closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
// ================= Set viewer =================
let SV=null;
function latestAttempt(k){const set=getSet(k);const since=set&&(set.updated||set.created)||'';return store.attempts.filter(a=>a.key===k&&a.answers&&(!since||new Date(a.ts).toISOString()>=since)).sort((a,b)=>b.ts-a.ts)[0]||null;}
function viewSet(t,s,filter){SV={t,s,filter:filter||'all',hide:false};view='setview';try{history.replaceState(null,'','#'+t.id);}catch(e){}render();window.scrollTo(0,0);}
function renderSetView(){const{t,s}=SV;const k=setKey(t.id,s.n),set=getSet(k);if(!set){view='topic';return render();}
  const at=latestAttempt(k);const m=$('#main'),w=el('div',{class:'wrap',style:'max-width:820px'});
  const wrong=at?set.questions.map((q,i)=>at.answers[i]!==q.answer?i:-1).filter(i=>i>=0):[];
  w.append(mBar('Questions',()=>{view='topic';tab='practice';render();window.scrollTo(0,0);}),el('p',{class:'msub',text:ttl(t)}),
    el('p',{class:'mlead',text:at?`Your latest attempt: ${at.pct}%, ${wrong.length} wrong.`:'You haven’t taken this test yet. The answers are shown so you can study them.'}));
  const seg=el('div',{class:'seg sv-seg'},...[['all',`All (${set.questions.length})`],['wrong',`Wrong (${wrong.length})`],['star','Starred']].map(([k2,l])=>el('button',{role:'tab','aria-selected':String(SV.filter===k2),disabled:k2==='wrong'&&!at,onclick:()=>{SV.filter=k2;render();}},l)));
  const hide=el('label',{class:'chk sv-hide'},el('input',{type:'checkbox',onchange:e=>{SV.hide=e.target.checked;render();}}),' Hide answers (test yourself)');hide.querySelector('input').checked=SV.hide;
  w.append(el('div',{class:'sv-bar'},seg,hide));
  let shown=0;
  set.questions.forEach((q,i)=>{const my=at?at.answers[i]:null;const isWrong=at&&my!==q.answer;
    if(SV.filter==='wrong'&&!isWrong)return;if(SV.filter==='star'&&!isStarQ(k,q))return;shown++;
    let rev=!SV.hide;const opts=el('ol',{type:'A',class:'sv-opts'});
    const paint=()=>{opts.replaceChildren(...q.options.map((o,j)=>el('li',{class:(rev&&j===q.answer?'ok ':'')+(rev&&at&&j===my&&my!==q.answer?'no':'')},o,rev&&at&&j===my?el('span',{class:'sv-you',text:my===q.answer?' ← your answer ✓':' ← your answer ✗'}):null)));why.hidden=!rev;};
    const why=el('p',{class:'muted sv-why',text:q.explanation});
    const card=el('div',{class:'sv-q'+(isWrong?' wrong':'')},el('div',{class:'sv-top'},el('span',{class:'sv-n',text:`${i+1}`}),el('span',{class:'pill',text:q.type==='scenario'?'Scenario':'Concept'}),
        at?el('span',{class:'pill '+(isWrong?'bad':'good'),text:my==null?'Not answered':isWrong?'Wrong':'Correct'}):null,starBtn(isStarQ(k,q),()=>toggleStarQ(t,s,q))),
      el('div',{class:'sv-h',text:q.q}),opts,why,
      el('div',{class:'sv-a'},SV.hide?el('button',{class:'btn sm',onclick:e=>{rev=!rev;paint();e.target.textContent=rev?'Hide answer':'Show answer';}},'Show answer'):null,
        el('button',{class:'btn sm ai-btn'+(isWrong?' strong':''),onclick:()=>explainWithAI(t,q,my)},isWrong?'✦ Explain my mistake':'✦ Explain with AI')));
    paint();w.append(card);});
  if(!shown)w.append(el('p',{class:'empty',text:SV.filter==='wrong'?'No wrong answers in your latest attempt.':'No starred questions in this set yet.'}));
  m.replaceChildren(w);}
// ================= Flashcards =================
const CARDS=lsGet('gk-cards',{});
function cardsFor(t){const out=[];const add=(id,kind,front,back)=>{if(front&&back&&front.length<300)out.push({id:t.id+':'+id,kind,front,back,topic:t});};
  if(!t.custom){if(chLazy(t))want([t.id]);t.notes.split('\n').forEach((l,i)=>{let m;
      if((m=l.match(/^@@LI\|\[\[b\]\](.{2,60}?)\[\[\/b\]\]\s*[:—–-]?\s*(.{12,})$/))){const term=m[1].replace(/[:.]$/,'').trim();if(term.split(/\s+/).length<=6)add('li'+i,'Key term',term,plain(m[2]));}
      else if((m=l.match(/^@@TR\|\[\[b\]\](.{2,60}?)\[\[\/b\]\]\|(.+?)(\||$)/))&&!/\[\[b\]\]/.test(m[2])){add('tr'+i,'What it means',m[1].replace(/[“”"]/g,''),plain(m[2]));}});
    const ls=t.notes.split('\n');ls.forEach((l,i)=>{if(l.startsWith('@@Q|')){const a=ls.slice(i+1).find(x=>x.startsWith('@@A|'));if(a){const qs=l.slice(4).split('|');const ans=plain(a.slice(4).split('|')[0]);add('q'+i,'Check yourself',plain(qs[0]),ans);}}});}
  else{const d=document.createElement('div');d.innerHTML=t.html||'';d.querySelectorAll('li,p').forEach((n,i)=>{const s=n.querySelector('strong');if(!s||n.firstChild!==s&&n.firstChild.firstChild!==s)return;const term=s.textContent.replace(/[:.]$/,'').trim();const rest=n.textContent.slice(s.textContent.length).replace(/^\s*[:—–-]\s*/,'').trim();if(term.split(/\s+/).length<=6&&rest.length>=12)add('c'+i,'Key term',term,rest);});
    d.querySelectorAll('tr').forEach((tr,i)=>{const c=tr.querySelectorAll('td');if(c.length>=2&&tr.parentNode.firstChild!==tr)add('ct'+i,'Key term',c[0].textContent.trim(),c[1].textContent.trim());});}
  {const nr=store.notes[t.id];if(!t.custom&&nr&&nr.html){const d=document.createElement('div');d.append(cleanHTML(nr.html));const hs=x=>{let h=0;for(const c of x)h=(h*31+c.charCodeAt(0))|0;return(h>>>0).toString(36);};[...d.children].filter(c=>!c.hasAttribute('data-cid')).forEach(c=>{let k=0;c.querySelectorAll('li,p').forEach(n=>{const s=n.querySelector('strong');if(!s||n.firstChild!==s)return;const term=s.textContent.replace(/[:.]\s*$/,'').trim();const rest=n.textContent.slice(s.textContent.length).replace(/^\s*[:—–-]\s*/,'').trim();if(term&&term.split(/\s+/).length<=6&&rest.length>=5){k++;add('u'+hs(term),'Key term',term,rest);}});c.querySelectorAll('tr').forEach(tr=>{const q=tr.querySelectorAll('td');if(q.length>=2&&q[0].textContent.trim()&&q[1].textContent.trim()){k++;add('u'+hs(q[0].textContent),'Key term',q[0].textContent.trim(),q[1].textContent.trim());}});const h=titleEl(c);if(!k&&h&&c.classList.contains('sec')){const x=c.cloneNode(true);x.querySelectorAll('.sec-h,figure').forEach(y=>y.remove());const tx=[...x.children].map(y=>y.textContent.trim()).filter(Boolean).join(' ');if(tx.length>=5&&tx.length<600)add('u'+hs(h.textContent),'My card',h.textContent.trim(),tx);}});}}
  const s1=getSet(setKey(t.id,1));if(s1)s1.questions.slice(0,10).forEach((q,i)=>add('s1'+i,'Scenario',q.q,q.options[q.answer]+(q.explanation?' — '+q.explanation:'')));
  const seen=new Set();return out.filter(c=>{const k=c.front.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;});}
let FC=null;
function openCards(scope){if(scope==='quick')return startQuick();{const t0=TOPICS.find(x=>x.id===current);const need=t0?(scope==='subject'?TOPICS.filter(x=>x.doc===t0.doc):[t0]).filter(chLazy):[];if(need.length){Promise.all(need.map(x=>loadCh(x.id))).then(()=>openCards(scope),chFail);return;}}const t=TOPICS.find(x=>x.id===current);if(!t)return;const topics=scope==='subject'?TOPICS.filter(x=>x.doc===t.doc):[t];
  let deck=topics.flatMap(cardsFor);if(!deck.length){tell('No flashcards yet','This chapter has no key terms or questions to turn into cards. Try “Whole subject”, or generate a practice set first.');return;}
  const score=c=>{const r=CARDS[c.id]||{k:0,m:0};return (r.m-r.k)+Math.random()*0.6;};deck.sort((a,b)=>score(b)-score(a));if(deck.length>40)deck=deck.slice(0,40);
  FC={deck,i:0,flip:false,known:[],missed:[],scope,t};drawCards();}
function drawCards(){let ov=document.getElementById('fc');if(!ov){ov=el('div',{class:'fc',id:'fc',role:'dialog','aria-label':'Flashcards'});document.body.append(ov);}
  document.body.classList.add('reading');ov.classList.add('open');setThemeColor(getComputedStyle(document.body).backgroundColor);const{deck,i}=FC;
  const close=mIb('x','Close cards',closeCards);
  if(i>=deck.length){ov.replaceChildren(el('div',{class:'fc-top'},close,el('strong',{text:'Flashcards'}),el('span')),
      el('div',{class:'fc-done'},el('div',{class:'fc-big',text:`${FC.known.length}/${deck.length}`}),el('p',{text:'cards you knew'}),
        FC.missed.length?el('button',{class:'btn primary',onclick:()=>{FC={...FC,deck:FC.missed,i:0,known:[],missed:[],flip:false};drawCards();}},`Practise the ${FC.missed.length} I missed`):el('p',{class:'muted',text:'Perfect round! 🎉'}),
        el('button',{class:'btn',onclick:()=>openCards(FC.scope)},'New shuffle'),FC.scope!=='subject'&&FC.scope!=='quick'?el('button',{class:'btn ghost',onclick:()=>openCards('subject')},`Whole subject: ${FC.t.doc}`):null,
        el('button',{class:'btn ghost',onclick:closeCards},'Done')));return;}
  const c=deck[i];const card=el('div',{class:'fc-card'+(FC.flip?' flipped':''),tabindex:'0'},
    el('div',{class:'fc-face front'},el('span',{class:'fc-kind',text:c.kind}),el('div',{class:'fc-text',text:c.front}),el('span',{class:'fc-hint',text:'Tap to see the answer'})),
    el('div',{class:'fc-face back'},el('span',{class:'fc-kind',text:c.topic.title.replace(/^FINALE:\s*/,'')}),el('div',{class:'fc-text sm',text:c.back}),el('span',{class:'fc-hint',text:'Swipe right if you knew it, left if not'})));
  card.onclick=()=>{FC.flip=!FC.flip;card.classList.toggle('flipped',FC.flip);};
  let sx=null,dx=0;card.addEventListener('pointerdown',e=>{sx=e.clientX;dx=0;card.setPointerCapture(e.pointerId);});
  card.addEventListener('pointermove',e=>{if(sx==null)return;dx=e.clientX-sx;if(Math.abs(dx)>8){card.style.transform=`translateX(${dx}px) rotate(${dx/18}deg)`;card.classList.toggle('lean-r',dx>40);card.classList.toggle('lean-l',dx<-40);}});
  card.addEventListener('pointerup',()=>{if(sx==null)return;const d=dx;sx=null;card.style.transform='';card.classList.remove('lean-r','lean-l');if(d>90)mark(true);else if(d<-90)mark(false);else if(Math.abs(d)>8){} });
  card.addEventListener('click',e=>{if(Math.abs(dx)>8){e.stopImmediatePropagation();}},true);
  ov.replaceChildren(el('div',{class:'fc-top'},close,mProg(i/deck.length*100,'Cards done'),el('strong',{style:'flex:none;font-size:14px',text:`${i+1} of ${deck.length}`})),
    el('div',{class:'fc-stage'},card),
    el('div',{class:'fc-acts'},el('button',{class:'btn',onclick:()=>mark(false)},'Not yet'),el('button',{class:'btn primary',onclick:()=>mark(true)},'I know it')));
  setTimeout(()=>card.focus(),30);}
function mark(knew){const c=FC.deck[FC.i];const r=CARDS[c.id]||{k:0,m:0};if(knew)r.k++;else r.m++;r.last=Date.now();CARDS[c.id]=r;lsSet('gk-cards',CARDS);ssPush('cards');(knew?FC.known:FC.missed).push(c);
  const card=document.querySelector('.fc-card');if(card){card.classList.add(knew?'out-r':'out-l');}setTimeout(()=>{FC.i++;FC.flip=false;drawCards();},220);}
function closeCards(){syncThemeColor();const ov=document.getElementById('fc');if(ov)ov.classList.remove('open');document.body.classList.remove('reading');FC=null;}
document.addEventListener('keydown',e=>{if(!FC||!document.getElementById('fc')?.classList.contains('open'))return;if(e.key==='Escape')closeCards();else if(e.key===' '||e.key==='Enter'){e.preventDefault();const c=document.querySelector('.fc-card');if(c){FC.flip=!FC.flip;c.classList.toggle('flipped',FC.flip);}}else if(e.key==='ArrowRight')mark(true);else if(e.key==='ArrowLeft')mark(false);});
// ================= Listen (text to speech) =================
const TTS=Object.assign({rate:1,voice:''},lsGet('gk-tts',{}));let TP=null;
function ttsChunks(body){const sel='.short p,.short h4,.sec-h h3,.sec>h3,.sec>h4,.short li,.sec>p,.sec li,.callout:not(pre),.tbl tr,figure.diagram .dg-title,.rd-mine';const out=[];
  body.querySelectorAll(sel).forEach(n=>{if(n.closest('.cq')||n.closest('.dg-view'))return;if(out.some(o=>o.el.contains(n)))return;let text=n.textContent.replace(/\s+/g,' ').trim();if(!text)return;
    if(n.classList.contains('dg-title'))text='Diagram: '+text;if(n.tagName==='TR')text=[...n.children].map(c=>c.textContent.trim()).join(', ');
    const parts=text.match(/[^.!?]+[.!?]*\s*/g)||[text];let buf='';parts.forEach(p=>{if((buf+p).length>220&&buf){out.push({el:n,text:buf.trim()});buf='';}buf+=p;});if(buf.trim())out.push({el:n,text:buf.trim()});});return out;}
function pickVoice(){const vs=speechSynthesis.getVoices();return vs.find(v=>v.name===TTS.voice)||vs.find(v=>/en[-_]IN/i.test(v.lang))||vs.find(v=>/^en[-_]GB/i.test(v.lang))||vs.find(v=>/^en/i.test(v.lang))||null;}
function startListen(){if(useNativeListen())return nativeListen(0);if(!('speechSynthesis' in window)){tell('Not supported','Your browser doesn’t support reading aloud.');return;}const body=document.getElementById('notesBody');if(!body)return;
  const chunks=ttsChunks(body);if(!chunks.length)return;stopListen(true);TP={chunks,i:0,playing:true,id:current};drawPlayer();speakNext();}
function speakNext(){if(!TP||!TP.playing)return;if(TP.i>=TP.chunks.length){stopListen();toast('Finished reading');return;}
  const c=TP.chunks[TP.i];document.querySelectorAll('.tts-cur').forEach(x=>x.classList.remove('tts-cur'));c.el.classList.add('tts-cur');c.el.scrollIntoView({block:'center',behavior:'smooth'});
  const u=new SpeechSynthesisUtterance(c.text);const v=pickVoice();if(v){u.voice=v;u.lang=v.lang;}else u.lang='en-IN';u.rate=TTS.rate;
  u.onend=()=>{if(TP&&TP.playing&&TP.cur===u){TP.err=0;TP.i++;speakNext();}};u.onerror=e=>{if(TP&&TP.cur===u&&e.error!=='interrupted'&&e.error!=='canceled'){TP.err=(TP.err||0)+1;if(TP.err>=3){stopListen();tell('Can’t read aloud','No voice is available on this device. On Android, install or enable “Speech Services by Google” in Settings → Text-to-speech.');return;}TP.i++;speakNext();}};
  TP.cur=u;speechSynthesis.speak(u);drawPlayer();}
function pauseListen(){if(!TP)return;if(TP.native)return nlPause();if(TP.playing){TP.playing=false;TP.cur=null;speechSynthesis.cancel();}else{TP.playing=true;speakNext();}drawPlayer();}
function jumpListen(d){if(!TP)return;if(TP.native)return nlJump(d);const curEl=TP.chunks[TP.i]&&TP.chunks[TP.i].el;const sec=n=>n&&n.closest('.sec,.short');let i=TP.i;
  if(d>0){const s=sec(curEl);while(i<TP.chunks.length&&sec(TP.chunks[i].el)===s)i++;}else{const s=sec(curEl);while(i>0&&sec(TP.chunks[i-1].el)===s)i--;if(i>0){const p=sec(TP.chunks[i-1].el);i--;while(i>0&&sec(TP.chunks[i-1].el)===p)i--;}}
  TP.i=Math.max(0,Math.min(TP.chunks.length-1,i));TP.cur=null;speechSynthesis.cancel();TP.playing=true;speakNext();}
function stopListen(silent){if(TP&&TP.native)nlStop();if(TP){TP.playing=false;TP.cur=null;}try{speechSynthesis.cancel();}catch(e){}TP=null;document.querySelectorAll('.tts-cur').forEach(x=>x.classList.remove('tts-cur'));const p=document.getElementById('ttsbar');if(p)p.remove();}
function drawPlayer(full){if(TP&&TP.native)return nlDraw(full);let p=document.getElementById('ttsbar');if(p&&p.dataset.built&&!full){const pos=p.querySelector('.tts-pos');if(pos)pos.textContent=TP?`${Math.min(TP.i+1,TP.chunks.length)}/${TP.chunks.length}`:'';const pl=p.querySelector('.play');if(pl){pl.textContent=TP&&TP.playing?'⏸':'▶';pl.title=TP&&TP.playing?'Pause':'Play';}return;}
  if(!p){p=el('div',{class:'ttsbar',id:'ttsbar'});document.body.append(p);}p.dataset.built='1';
  const rates=[0.8,1,1.2,1.4];const sp=el('select',{class:'field',title:'Speed','aria-label':'Speed'},...rates.map(r=>el('option',{value:r},r+'×')));sp.value=TTS.rate;sp.onchange=()=>{TTS.rate=+sp.value;lsSet('gk-tts',TTS);if(TP&&TP.playing){TP.cur=null;speechSynthesis.cancel();speakNext();}};
  const vs=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang));const vsel=el('select',{class:'field tts-v',title:'Voice','aria-label':'Voice'},el('option',{value:''},'Default voice'),...vs.map(v=>el('option',{value:v.name},`${v.name} (${v.lang})`)));vsel.value=TTS.voice;vsel.onchange=()=>{TTS.voice=vsel.value;lsSet('gk-tts',TTS);if(TP&&TP.playing){TP.cur=null;speechSynthesis.cancel();speakNext();}};
  p.replaceChildren(el('span',{class:'tts-ic'},mi('sound')),el('span',{class:'tts-pos',text:TP?`${Math.min(TP.i+1,TP.chunks.length)}/${TP.chunks.length}`:''}),
    el('button',{class:'rd-btn',title:'Previous section',onclick:()=>jumpListen(-1)},'⏮'),el('button',{class:'rd-btn play',title:TP&&TP.playing?'Pause':'Play',onclick:pauseListen},TP&&TP.playing?'⏸':'▶'),
    el('button',{class:'rd-btn',title:'Next section',onclick:()=>jumpListen(1)},'⏭'),sp,vsel,el('button',{class:'rd-btn',title:'Stop',onclick:()=>stopListen()},'✕'));}
if('speechSynthesis' in window)speechSynthesis.onvoiceschanged=()=>{if(document.getElementById('ttsbar'))drawPlayer(true);};
// ================= PWA install, updates & reminders =================
let installEvt=null;const STANDALONE=isNative()||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const IOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(view==='account')render();});
addEventListener('appinstalled',()=>{installEvt=null;toast('Study Hub installed');if(view==='home')render();});
const CAN_SW=!isNative()&&!HOSTED&&'serviceWorker' in navigator&&/^https?:/.test(location.protocol)&&!!document.querySelector('link[rel=manifest]');
let SWREG=null;
if(CAN_SW){navigator.serviceWorker.register('sw.js').then(r=>{SWREG=r;writeReminderData();checkReminder();}).catch(()=>{});
  REALM.on(navigator.serviceWorker,'message',e=>{if(e.data&&e.data.type==='updated'&&!window.__updShown){window.__updShown=true;const b=el('div',{class:'upd-bar'},el('span',{text:'A new version of Study Hub is ready.'}),el('button',{class:'btn sm primary',onclick:()=>location.reload()},'Reload'));document.body.append(b);}});}
async function installApp(){if(installEvt){installEvt.prompt();const r=await installEvt.userChoice;installEvt=null;if(r.outcome==='accepted')toast('Installing…');render();return;}
  tell('Install Study Hub',IOS?'On iPhone/iPad: open this site in Safari, tap the Share button, then “Add to Home Screen”.':STANDALONE?'Study Hub is already installed.':CAN_SW?'Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.':'Installing works on your GitHub site (not inside Claude or the offline file).');}
const REM=Object.assign({on:false,time:'20:00'},lsGet('gk-remind',{}));
function reminderPayload(){const days={};if(typeof PS!=='undefined'&&PS.enabled){for(let k=-1;k<15;k++){const d=new Date();d.setDate(d.getDate()+k);const ds=pYmd(d);const off=pDiff(ds,PS.start);if(off<0)continue;const lay=planLayout(Math.max(off,todayOff())).pos,its=PITEMS.filter(i=>lay[i.k]===off);
    const pend=its.filter(i=>!isDone(i));days[ds]={day:off+1,n:pend.filter(i=>i.type==='new').length,r:pend.filter(i=>i.type==='rev').length,t:pend.some(i=>i.type==='test')};}}
  return{on:REM.on,time:REM.time,plan:!!(typeof PS!=='undefined'&&PS.enabled),days};}
async function writeReminderData(){try{pushWidget();}catch(e){}if(isNative()){scheduleNative();return;}if(!CAN_SW||!('caches' in window))return;try{const c=await caches.open('gk-reminder');const old=await c.match('./__reminder.json');let last='';if(old){try{last=(await old.json()).last||'';}catch(e){}}
  const p=reminderPayload();p.last=last;p.name='Study Hub';p.side=HUB.label[REALM.space];p.other=HUB.otherInfo();await c.put('./__reminder.json',new Response(JSON.stringify(p),{headers:{'Content-Type':'application/json'}}));}catch(e){}}
function reminderText(){const p=reminderPayload(),ds=pYmd(new Date());return HUB.remind('Study Hub',p.plan,p.days[ds],ds,'text');}
async function checkReminder(){if(!REM.on||!('Notification' in window)||Notification.permission!=='granted')return;const[h,mi]=REM.time.split(':').map(Number);const now=new Date();if(now.getHours()*60+now.getMinutes()<h*60+mi)return;
  const today=pYmd(now);let last=lsGet('gk-remind-last','');try{const c=await caches.open('gk-reminder');const r=await c.match('./__reminder.json');if(r){const j=await r.json();if((j.last||'')>last)last=j.last;}}catch(e){}
  if(last===today)return;const m=reminderText();try{if(SWREG)await SWREG.showNotification(m.title,{body:m.body,icon:'icons/icon-192.png',badge:'icons/icon-192.png',tag:'gk-daily',data:{url:'./#timetable'}});else new Notification(m.title,{body:m.body});}catch(e){}
  lsSet('gk-remind-last',today);try{const c=await caches.open('gk-reminder');const p=reminderPayload();p.last=today;await c.put('./__reminder.json',new Response(JSON.stringify(p)));}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkReminder();}});
async function setReminder(on,time){if(isNative())return nativeReminder(on,time);REM.on=on;REM.time=time||REM.time;lsSet('gk-remind',REM);
  if(on){if(!('Notification' in window)){REM.on=false;lsSet('gk-remind',REM);tell('Not supported','This browser can’t show notifications.');return false;}
    const perm=await Notification.requestPermission();if(perm!=='granted'){REM.on=false;lsSet('gk-remind',REM);tell('Notifications blocked','Allow notifications for this site in your browser settings, then try again.');return false;}
    if(SWREG&&'periodicSync' in SWREG){try{const st=await navigator.permissions.query({name:'periodic-background-sync'});if(st.state==='granted')await SWREG.periodicSync.register('gk-daily',{minInterval:12*60*60*1000});}catch(e){}}}
  else if(SWREG&&'periodicSync' in SWREG){try{await SWREG.periodicSync.unregister('gk-daily');}catch(e){}}
  await writeReminderData();if(on)checkReminder();return true;}

// ================= Interview prep =================
const INTV=lsGet('gk-interview',{});{const b=REALM.data('intvdata');Object.keys(b).forEach(k=>{if(!INTV[k])INTV[k]=b[k];});}
function saveIntv(id){lsSet('gk-interview',Object.fromEntries(Object.entries(INTV).filter(([k,v])=>!v.builtin)));if(store.intvCol&&INTV[id])store.intvCol.doc(id).set(INTV[id]).catch(()=>{});}
async function syncIntv(base){try{store.intvCol=base.collection('interview');const snap=await store.intvCol.limit(1000).get();let ch=false;const remote=new Set();
  snap.docs.forEach(d=>{const v=d.data();if(!v)return;const loc=INTV[d.id];if(!loc||(loc.updated||'')<=(v.updated||''))remote.add(d.id);if(!loc||(v.updated||'')>(loc.updated||'')){INTV[d.id]=v;ch=true;}});
  Object.keys(INTV).filter(id=>!remote.has(id)).forEach(id=>store.intvCol.doc(id).set(INTV[id]).catch(()=>{}));
  if(ch){lsSet('gk-interview',INTV);if(view==='interview'||(view==='topic'&&tab==='interview'))render();}}catch(e){}}
function intvPrompt(t){const notes=t.custom?(PLAIN[t.id]||'').slice(0,12000):t.notes.split('\n').filter(l=>!l.startsWith('@@Q|')&&!l.startsWith('@@A|')).map(l=>plain(l.replace(/^@@\w+\|/,'').replace(/\|/g,' — '))).join('\n').slice(0,12000);
  return `You are a friendly teacher who checks understanding by asking people to explain things.
Write 6 interview questions about the topic "${t.title}" (subject: ${t.doc}), based on the study notes below.
Rules:
- Exactly 6 questions: 3 "concept" questions (explain / compare / why) and 3 "scenario" questions (an everyday situation: how would you explain it, what would you do). At least 2 must be scenario.
- Questions a real interviewer would ask a curious adult: focus on understanding, reasons, examples and different views.
- Mix levels: 2 Easy, 2 Medium, 2 Hard.
- For each question give a strong model answer in plain English (80–150 words), 3–5 key points the interviewer listens for, and 2 likely follow-up questions.
- Use the notes as the main source; examples from India are welcome.
Reply with JSON only, no other text:
{"questions":[{"type":"concept"|"scenario","level":"Easy"|"Medium"|"Hard","q":"question","answer":"model answer","points":["...","..."],"followups":["...","..."]}]}

STUDY NOTES:
${notes}`;}
function cleanIntv(raw){const arr=Array.isArray(raw)?raw:(raw&&raw.questions)||[];return arr.map(x=>({type:/scen/i.test(x.type||'')?'scenario':'concept',level:['Easy','Medium','Hard'].includes(x.level)?x.level:'Medium',q:String(x.q||x.question||'').trim(),answer:String(x.answer||'').trim(),
  points:(Array.isArray(x.points)?x.points:[]).map(String).filter(Boolean).slice(0,6),followups:(Array.isArray(x.followups)?x.followups:[]).map(String).filter(Boolean).slice(0,3)})).filter(x=>x.q.length>10&&x.answer.length>20).slice(0,8);}
async function genIntv(t,signal){const useClaude=AI.provider==='claude'||(!AI.key&&!AI.groqKey);let qs;
  for(let attempt=0;attempt<2;attempt++){
    if(useClaude){if(!sample)throw {msg:'Add a Gemini or Groq key in ✦ Ask AI → Settings.'};const r=await sample.json(intvPrompt(t),{signal,modelTier:'default'});qs=cleanIntv(r);}
    else{const txt=await aiOnce('You write realistic job-interview questions with model answers. Reply with JSON only.',intvPrompt(t),{maxTokens:6000,temperature:0.6,signal});qs=cleanIntv(parseJSONLoose(txt));}
    if(qs.length>=5&&qs.filter(q=>q.type==='scenario').length>=2)break;}
  if(qs.length<5)throw {msg:'The AI reply was incomplete. Try again.'};
  INTV[t.id]={topic:t.id,questions:qs,created:new Date().toISOString(),updated:new Date().toISOString(),provider:useClaude?'claude':AI.provider};saveIntv(t.id);return qs;}
let IQ=null; // queue {ids,i,done,fail,ctl,cur}
async function runIntvQueue(ids){if(IQ&&IQ.running)return;if(!aiReady()){tell('AI key needed','Add a Gemini or Groq key in ✦ Ask AI → Settings first.');return;}
  IQ={ids:[...ids],i:0,done:0,fail:[],running:true,ctl:new AbortController()};render();
  for(;IQ.i<IQ.ids.length&&IQ.running;IQ.i++){const t=TOPICS.find(x=>x.id===IQ.ids[IQ.i]);if(!t)continue;IQ.cur=t.title;render();
    let ok=false;for(let tries=0;tries<3&&!ok&&IQ.running;tries++){try{await genIntv(t,IQ.ctl.signal);ok=true;IQ.done++;}
      catch(e){if(e&&e.name==='AbortError')break;const lim=/limit|429|quota|rate/i.test((e&&e.msg)||'');if(lim&&tries<2){IQ.cur=`${t.title} — waiting for the free limit (30 s)…`;render();await new Promise(r=>setTimeout(r,30000));}
        else{IQ.fail.push({t,msg:e&&e.msg==='blocked'?(HOSTED?'Can’t reach Gemini/Groq inside Claude':'Couldn’t reach the AI service'):(e&&e.msg)||'Failed'});break;}}}
    if(IQ.running&&IQ.i<IQ.ids.length-1&&AI.provider==='groq')await new Promise(r=>setTimeout(r,4000));}
  const r=IQ;IQ.running=false;IQ.cur='';render();toast(`Interview questions ready for ${r.done} chapter${r.done===1?'':'s'}${r.fail.length?` · ${r.fail.length} failed`:''}`);}
function stopIntvQueue(){if(IQ){IQ.running=false;try{IQ.ctl.abort();}catch(e){}}}
let IVSEL=new Set(),IVDOC='';
async function goInterview(pre){if(busy||!(await leaveQuiz()))return;if(pre)IVSEL=new Set(pre);view='interview';try{history.replaceState(null,'','#interview');}catch(e){}closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
const IVOPEN={};
// excel
function qRows(set,ans){return set.questions.map((q,i)=>{const r={'Chapter ID':set.topic,'Chapter':set.title,'Document':set.doc,'Set':set.set,'Q#':i+1,'Type':q.type==='scenario'?'Scenario':'Concept','Question':q.q,'A':q.options[0],'B':q.options[1],'C':q.options[2],'D':q.options[3],'Correct answer':L[q.answer],'Explanation':q.explanation};
  if(ans){r['Your answer']=ans[i]==null?'':L[ans[i]];r['Result']=ans[i]===q.answer?'Correct':'Wrong';}return r;});}
const sheet=(rows,w)=>{const ws=XLSX.utils.json_to_sheet(rows);if(w)ws['!cols']=w.map(x=>({wch:x}));return ws;};
const QW=[9,30,20,5,5,10,70,32,32,32,32,9,60,11,9];
async function save(wb,filename){
  if(!window.XLSX){tell('Still loading','Excel export is still loading. Try again in a moment.');return;}
  const buf=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  await saveBlob(filename,new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
}
async function downloadSet(t,s,q){if(!await needLib('XLSX'))return;const set=getSet(setKey(t.id,s.n)),wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,sheet(qRows(set,q&&q.done?q.answers:null),QW),'Questions');
  const att=store.attempts.filter(a=>a.key===setKey(t.id,s.n));
  if(att.length)XLSX.utils.book_append_sheet(wb,sheet(att.map(a=>({'Date':new Date(a.date).toLocaleString(),'Correct':a.correct,'Total':a.total,'Score %':a.pct})),[22,9,9,9]),'My scores');
  save(wb,`${t.id}-Set${s.n}.xlsx`);}
$('#dlAll').addEventListener('click',async()=>{if(!await needLib('XLSX'))return;const wb=XLSX.utils.book_new();
  const sets=Object.values(Object.assign({},BUILTIN,store.sets)).sort((a,b)=>TOPICS.findIndex(t=>t.id===a.topic)-TOPICS.findIndex(t=>t.id===b.topic)||a.set-b.set);
  XLSX.utils.book_append_sheet(wb,sheet(sets.flatMap(s=>qRows(s)),QW),'All questions');
  const res=store.attempts.slice().sort((a,b)=>a.ts-b.ts).map(a=>({'Date':new Date(a.date).toLocaleString(),'Chapter ID':a.topic,'Chapter':a.title,'Document':a.doc,'Set':a.set,'Correct':a.correct,'Total':a.total,'Score %':a.pct,'Action':a.pct>=90?'Continue scheduled revision':a.pct>=70?'Revise weak areas':a.pct>=50?'Extra revision in 2–3 days':'Relearn and restart'}));
  XLSX.utils.book_append_sheet(wb,sheet(res.length?res:[{'Note':'No tests taken yet.'}],[20,9,34,20,5,8,7,8,26]),'My results');
  XLSX.utils.book_append_sheet(wb,sheet(TOPICS.map(t=>{const r={'Chapter ID':t.id,'Chapter':t.title,'Document':t.doc};SETS.forEach(s=>{const b=best(setKey(t.id,s.n));r[`Set ${s.n} best %`]=b==null?(getSet(setKey(t.id,s.n))?'Not taken':'Not created'):b;});return r;}),[9,40,22,12,12,12]),'Chapter summary');
  save(wb,'GK-Hub-Questions-and-Results.xlsx');});


// ================= Study Plus: revision checks, missed questions, mixed tests, progress, focus, Android =================
// Function declarations and `var` only, so code earlier in the script can call these safely.
function isNative(){return !!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());}
function CP(n){return isNative()&&window.Capacitor.Plugins?REALM.plugin(window.Capacitor.Plugins[n]||null):null;}
ICON.chart='<path d="M3 20h18"/><path d="M6 16v-5M11 16V6M16 16v-8M21 16v-3"/>';

// ---------- per-question memory: a missed question keeps coming back until answered right twice in a row
var QST=Object.assign({updated:'',q:{}},lsGet('gk-qstat',{}));
function qid(topic,q){return topic+'|'+String(q.q||'').slice(0,80);}
function qstOf(topic,q){return QST.q[qid(topic,q)]||null;}
function isMissed(s){return !!(s&&s.w>0&&s.s<2);}
function saveQst(){QST.updated=new Date().toISOString();lsSet('gk-qstat',QST);ssPush('qstat');}
async function syncQst(){try{const d=await store.metaCol.doc('qstat').get();const v=d&&d.exists?d.data():null;
  if(v&&(v.updated||'')>(QST.updated||'')){QST.q=v.q||{};QST.updated=v.updated;lsSet('gk-qstat',QST);if(view==='progress'||view==='revise')render();}
  else if(QST.updated)store.metaCol.doc('qstat').set(QST).catch(()=>{});}catch(e){}}
function recordAnswers(qz){try{const now=Date.now();let ch=false;
  qz.set.questions.forEach((q,i)=>{const a=qz.answers[i];if(a==null)return;const topic=q.__t||qz.t.id;if(!TOPICS.some(t=>t.id===topic))return;
    const k=qid(topic,q);const s=QST.q[k]||(QST.q[k]={w:0,s:0,n:0});s.n++;s.ts=now;
    if(a===q.answer){if(s.w>0)s.s++;}else{s.w++;s.s=0;}ch=true;});
  if(ch)saveQst();}catch(e){}}
function chapterQs(id){const out=[],seen=new Set();SETS.forEach(s=>{const set=getSet(setKey(id,s.n));if(set&&set.questions)set.questions.forEach(q=>{const k=String(q.q||'').slice(0,80);if(seen.has(k))return;seen.add(k);out.push(Object.assign({},q,{__t:id}));});});return out;}
function missedQs(id){return chapterQs(id).filter(q=>isMissed(qstOf(id,q)));}
function missedCount(id){return missedQs(id).length;}
function shuffleA(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
// missed questions first, then the ones seen least recently
function pickFor(id,n){const all=chapterQs(id);const miss=shuffleA(all.filter(q=>isMissed(qstOf(id,q))));const ms=new Set(miss);
  const rest=shuffleA(all.filter(q=>!ms.has(q))).sort((a,b)=>((qstOf(id,a)||{}).ts||0)-((qstOf(id,b)||{}).ts||0));
  return miss.concat(rest).slice(0,n);}
function startCustom(t,name,questions,custom){if(!questions.length){tell('No questions yet','This chapter has no practice questions to draw from.');return;}
  quiz={t,s:{n:custom.kind,name},set:{questions},i:0,answers:new Array(questions.length).fill(null),done:false,onlyWrong:false,custom};
  view='quiz';closeMenu();renderNav();render();window.scrollTo(0,0);}
// ---------- revision check: key points, then 5 questions; 70% completes the revision
var RV=null;
function startRevision(it){if(typeof it==='string')it={topic:it};RV={it};view='revise';try{history.replaceState(null,'','#'+it.topic);}catch(e){}
  closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
function rememberPoints(id){const t=TOPICS.find(x=>x.id===id);if(!t)return[];if(chLazy(t)){want([id]);return[];}const L=String(t.notes||'').split('\n');const i=L.findIndex(l=>/^## Remember this/.test(l));
  if(i<0)return[];const out=[];for(let k=i+1;k<L.length&&!/^## /.test(L[k]);k++){const m=L[k].match(/^@@LI\|(.*)$/);if(m)out.push(m[1]);}return out;}
function startRevisionQuiz(it){const t=TOPICS.find(x=>x.id===it.topic);const qs=pickFor(t.id,5);
  startCustom(t,'Revision check',qs,{kind:'rev',
    retake:()=>startRevisionQuiz(it),back:()=>it.k&&isDone(it)?goHome():startRevision(it),get backLabel(){return it.k&&isDone(it)?'Back to Home':'Back to revision';},
    onSubmit:qz=>{qz.custom.passed=qz.pct>=70;if(qz.custom.passed&&it.k&&!isDone(it))toggleDone(it,true);},
    result:qz=>qz.custom.passed?['Revision complete',it.k?'Marked done in your timetable. Any question you missed will come back next time.':'Nice. Any question you missed will come back next time.']:
      ['Not yet: 70% needed','Re-read the key points and try again. The questions you missed will be asked again.']});}

// ---------- mixed tests across chapters
function learnedIds(){const ids=new Set();if(PS.enabled)PITEMS.forEach(it=>{if((it.type==='new'||it.type==='rev')&&isDone(it))ids.add(it.topic);});
  store.attempts.forEach(a=>ids.add(a.topic));TOPICS.forEach(t=>{if(practised(t))ids.add(t.id);});return TOPICS.filter(t=>ids.has(t.id)).map(t=>t.id);}
function scopeForTest(it){const o=effOff(it);const news=PITEMS.filter(x=>x.type==='new');
  if(/final/i.test(it.text||''))return{ids:TOPICS.map(t=>t.id),title:'Final test'};
  if(/week/i.test(it.text||'')){const ids=news.filter(x=>effOff(x)<=o&&effOff(x)>o-7).map(x=>x.topic);return{ids:ids.length?ids:learnedIds(),title:'Weekly quiz'};}
  const ids=news.filter(x=>effOff(x)<=o).map(x=>x.topic);return{ids:ids.length?ids:learnedIds(),title:/month/i.test(it.text||'')?(it.text.split(':')[0]):'Test'};}
function startMixed(opts={}){const ids=(opts.ids&&opts.ids.length?opts.ids:learnedIds()).filter(id=>chapterQs(id).length);
  if(!ids.length){tell('Nothing to mix yet','Learn or practise at least one chapter first. The mixed test then draws questions from every chapter you’ve covered.');return;}
  const n=opts.n||20,pools=shuffleA(ids).map(id=>pickFor(id,n)),qs=[];
  for(let r=0;qs.length<n&&pools.some(p=>p.length>r);r++)pools.forEach(p=>{if(qs.length<n&&p[r])qs.push(p[r]);});
  const title=opts.title||'Mixed test';
  startCustom({id:'MIX',title,doc:'Mixed'},`${title} · ${ids.length} chapter${ids.length>1?'s':''}`,shuffleA(qs),{kind:'mix',
    retake:()=>startMixed(opts),back:opts.back||goPractise,backLabel:opts.backLabel||'Back to Practise',
    onSubmit:()=>{if(opts.item&&!isDone(opts.item))toggleDone(opts.item,true);}});}
function startMissed(){const qs=[];TOPICS.forEach(t=>qs.push(...missedQs(t.id)));
  if(!qs.length){tell('Nothing to re-check','You have no missed questions waiting. Nicely done.');return;}
  startCustom({id:'MIX',title:'Missed questions',doc:'Mixed'},'Missed questions',shuffleA(qs).slice(0,20),{kind:'miss',retake:startMissed,back:goPractise,backLabel:'Back to Practise'});}

// ---------- timetable hooks
function planCheck(it,cb){if(cb.checked&&!isDone(it)&&it.type==='rev'){cb.checked=false;startRevision(it);return;}
  if(cb.checked&&!isDone(it)&&it.type==='test'){cb.checked=false;const sc=scopeForTest(it);startMixed({ids:sc.ids,title:sc.title,item:it,back:()=>goPlan(true),backLabel:'Back to Home'});return;}
  const snap=planSnap(),on=cb.checked;toggleDone(it,on);undoToast(on?'Marked as done':'Marked as not done',snap);}
// ---------- Progress screen
async function goProgress(){if(busy||!(await leaveQuiz()))return;view='progress';try{history.replaceState(null,'','#progress');}catch(e){}closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
// ---------- focus mode and reading position
function exitFocus(silent){if(!document.body.classList.contains('focus'))return;document.body.classList.remove('focus');const b=document.getElementById('focusExit');if(b)b.remove();if(!silent)window.scrollTo({top:Math.max(0,scrollY)});}
function toggleFocus(){if(document.body.classList.contains('focus')){exitFocus();return;}if(view!=='topic')return;
  document.body.classList.add('focus');closeMenu();
  if(!document.getElementById('focusExit'))document.body.append(el('button',{id:'focusExit',class:'btn focus-exit',onclick:()=>exitFocus(),title:'Exit focus mode (F or Esc)'},'✕ Exit focus'));
  readBar();}
var READPOS=lsGet('gk-read-pos',{}),readT=null;
function notesGeom(){const b=document.getElementById('notesBody');if(!b||view!=='topic'||tab!=='notes')return null;const r=b.getBoundingClientRect();return{b,top:r.top+scrollY,h:Math.max(1,r.height)};}
function readBar(){let bar=document.getElementById('readBar');const g=notesGeom();
  if(!g){if(bar)bar.remove();return;}if(!bar){bar=el('div',{id:'readBar'},el('i'));document.body.append(bar);}
  const p=Math.min(1,Math.max(0,(scrollY+innerHeight*0.35-g.top)/g.h));bar.firstChild.style.width=(p*100).toFixed(1)+'%';return p;}
addEventListener('scroll',()=>{const p=readBar();if(p==null)return;clearTimeout(readT);readT=setTimeout(()=>{const g=notesGeom();if(!g)return;
  const q=Math.min(1,Math.max(0,(scrollY-g.top+80)/g.h));if(q<0.03&&!READPOS[current])return;READPOS[current]={p:+q.toFixed(4),ts:Date.now()};lsSet('gk-read-pos',READPOS);ssPush('readpos',8000);
  const c=document.getElementById('resumeChip');if(c&&q>0.03)c.remove();},400);},{passive:true});
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='f'||e.key==='F'){if(view==='topic'&&tab==='notes'&&!document.querySelector('.modal-bg')){e.preventDefault();toggleFocus();}}
  else if(e.key==='Escape'&&document.body.classList.contains('focus'))exitFocus();});
try{history.scrollRestoration='manual'}catch(e){}
function afterTopic(){readBar();nsAfter();const g=notesGeom();if(!g)return;const s=READPOS[current];
  if(s&&s.p>0.04&&s.p<0.97&&scrollY<200&&!document.getElementById('resumeChip')){
    const chip=el('div',{id:'resumeChip',class:'resume'},el('span',{text:`You stopped about ${Math.round(s.p*100)}% through this chapter.`}),
      el('button',{class:'btn sm primary',onclick:()=>{const g2=notesGeom();if(g2)window.scrollTo({top:g2.top+s.p*g2.h-80,behavior:'smooth'});chip.remove();}},'Continue reading'),
      el('button',{class:'btn sm ghost',onclick:()=>chip.remove(),'aria-label':'Dismiss'},'✕'));
    g.b.before(chip);}}

// ---------- Android app: saving files, reminders, read-aloud, sign-in
async function blobB64(blob){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=()=>rej(r.error);r.readAsDataURL(blob);});}
async function nativeSave(filename,blob){const FS=CP('Filesystem'),SH=CP('Share');
  if(!FS){tell('Download didn’t complete','Saving files needs the latest Study Hub app.');return false;}
  try{const data=await blobB64(blob);let saved='';
    try{await FS.writeFile({path:'GKHub/'+filename,data,directory:'DOCUMENTS',recursive:true});saved='Documents/GKHub';}catch(e){}
    const share=async()=>{const c=await FS.writeFile({path:filename,data,directory:'CACHE'});if(SH)await SH.share({title:filename,files:[c.uri],dialogTitle:'Open, save or send '+filename});};
    if(saved){if(SH&&await ask('Saved',`${filename} was saved to ${saved} on your phone. You can also open it or send it to another app.`,'Open or share'))await share().catch(()=>{});}
    else if(SH)await share();else{tell('Download didn’t complete','This phone didn’t allow saving the file.');return false;}
    return true;}catch(e){if(!/cancel/i.test(String(e&&(e.message||e))))tell('Download didn’t complete',(e&&e.message)||'Please try again.');return false;}}
async function nativeReminder(on,time){REM.on=on;REM.time=time||REM.time;lsSet('gk-remind',REM);const LN=CP('LocalNotifications');
  if(!LN){REM.on=false;lsSet('gk-remind',REM);tell('Not available','Reminders need the latest Study Hub app.');return false;}
  if(on){let p=await LN.checkPermissions().catch(()=>({display:'denied'}));if(p.display!=='granted')p=await LN.requestPermissions().catch(()=>({display:'denied'}));
    if(p.display!=='granted'){REM.on=false;lsSet('gk-remind',REM);tell('Notifications are blocked','Allow notifications for Study Hub in your phone’s Settings → Apps → Study Hub → Notifications, then turn the reminder on again.');return false;}}
  await scheduleNative();return true;}
async function scheduleNative(){const LN=CP('LocalNotifications');if(!LN)return;
  try{const pend=await LN.getPending();if(pend&&pend.notifications&&pend.notifications.length)await LN.cancel({notifications:pend.notifications.map(n=>({id:n.id}))});}catch(e){}
  if(!REM.on)return;const[h,mi]=String(REM.time||'20:00').split(':').map(Number);const p=reminderPayload();const list=[];
  for(let k=0;k<14;k++){const d=new Date();d.setDate(d.getDate()+k);d.setHours(h,mi,0,0);if(d<=new Date())continue;const day=p.days[pYmd(d)];
    const m=HUB.remind('Study Hub',p.plan,day,pYmd(d),'native');if(!m)continue;const title=m.title,body=m.body;
    list.push({id:7000+k,title,body,schedule:{at:d},smallIcon:'ic_stat_study',iconColor:'#4353FF',extra:{url:'#timetable'}});}
  if(list.length){try{await LN.schedule({notifications:list});}catch(e){}}}
async function nativeTestNotif(m){const LN=CP('LocalNotifications');if(!LN)return;
  try{await LN.schedule({notifications:[{id:6999,title:m.title,body:m.body,schedule:{at:new Date(Date.now()+3000)},smallIcon:'ic_stat_study',iconColor:'#4353FF',extra:{url:'#timetable'}}]});}catch(e){}}
function nativeTTS(){const T=CP('TextToSpeech');if(!T)return;let gen=0;
  window.SpeechSynthesisUtterance=function(text){this.text=String(text||'');this.lang='en-IN';this.rate=1;this.pitch=1;this.volume=1;this.voice=null;};
  const ss={speaking:false,pending:false,paused:false,onvoiceschanged:null,getVoices:()=>[],
    speak(u){const g=++gen;ss.speaking=true;try{u.onstart&&u.onstart({});}catch(e){}
      T.speak({text:u.text,lang:(u.voice&&u.voice.lang)||u.lang||'en-IN',rate:Math.max(.5,Math.min(2,u.rate||1)),pitch:u.pitch||1,volume:u.volume==null?1:u.volume,category:'playback'})
        .then(()=>{if(g!==gen)return;ss.speaking=false;try{u.onend&&u.onend({});}catch(e){}})
        .catch(e=>{if(g!==gen)return;ss.speaking=false;try{u.onerror&&u.onerror({error:String(e)});}catch(x){}});},
    cancel(){gen++;ss.speaking=false;T.stop().catch(()=>{});},pause(){ss.cancel();},resume(){}};
  try{Object.defineProperty(window,'speechSynthesis',{value:ss,configurable:true,writable:true});}catch(e){window.speechSynthesis=ss;}}
function authErr(e){const c=(e&&e.code)||'';
  if(/operation-not-allowed/.test(c))return tell('One setting needed in Firebase','Email sign-in isn’t switched on yet. In the Firebase console open Authentication → Sign-in method → Email/Password, turn it on and save. Then try again.');
  if(/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c))return tell('Wrong email or password','If you normally sign in with Google, first open the website on a computer, sign in with Google, open Account, tap Manage and choose “Set app password”.');
  if(/email-already-in-use|credential-already-in-use/.test(c))return tell('Email already registered','This email already has an account. Use Sign in instead, or reset the password.');
  if(/weak-password/.test(c))return tell('Password too short','Use at least 6 characters.');
  if(/invalid-email|missing-email/.test(c))return tell('Check the email','Enter the full email address of your account.');
  if(/requires-recent-login/.test(c))return tell('Please sign in again','For security, sign out and sign back in, then set the password again.');
  if(/network/.test(c))return tell('No connection','Check your internet connection and try again.');
  return tell('Sign-in failed',(e&&e.message)||'Please try again.');}
async function setAppPassword(u){const pw=el('input',{class:'field',type:'password',placeholder:'New app password (6+ characters)',autocomplete:'new-password'}),
    pw2=el('input',{class:'field',type:'password',placeholder:'Repeat password',autocomplete:'new-password',style:'margin-top:8px'});
  const has=(u.providerData||[]).some(p=>p.providerId==='password');
  const v=await modal({title:has?'Change app password':'Set app password',body:el('div',null,el('p',{class:'hint',style:'margin:0 0 12px',text:`Google sign-in doesn’t work inside the Android app. Set a password here, then in the app sign in with ${u.email} and this password to get the same progress.`}),pw,pw2),
    buttons:[{label:'Cancel',value:null},{label:'Save password',value:true,primary:true}]});
  if(!v)return;if(pw.value.length<6)return tell('Password too short','Use at least 6 characters.');if(pw.value!==pw2.value)return tell('Passwords don’t match','Type the same password twice.');
  try{if(has)await FB.A.updatePassword(u,pw.value);else await FB.A.linkWithCredential(u,FB.A.EmailAuthProvider.credential(u.email,pw.value));
    tell('App password saved',`In the Study Hub Android app, tap Sign in and use ${u.email} with this password.`);}catch(e){authErr(e);}}
async function accountMenu(u){const at=FB.synced?FB.synced.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'not yet';
  const v=await modal({title:'Signed in',body:el('div',null,el('p',null,el('strong',{text:u.email||u.displayName})),el('p',{class:'hint',text:`Last synced: ${at}. Use this same account on your other devices.`})),
    buttons:[{label:'Sign out',value:'out'},...(isNative()?[]:[{label:'Set app password',value:'pw'}]),{label:'Sync now',value:'sync',primary:true}]});
  if(v==='sync'){await ssNow(true);return;}
  if(v==='pw')setAppPassword(u);else if(v==='out'){await FB.A.signOut(FB.auth);toast('Signed out');}}
if(isNative()){document.documentElement.classList.add('native');nativeTTS();
  const LN=CP('LocalNotifications');if(LN){try{LN.addListener('localNotificationActionPerformed',()=>{if(PS.enabled)goPlan();else goHome();});}catch(e){}if(REM.on)scheduleNative();}
  const APP=CP('App');if(APP){try{APP.addListener('backButton',()=>{if(document.querySelector('.modal-bg')){document.querySelector('.modal-bg').click();return;}if(document.querySelector('.pop')){closePop();return;}if(ED.card||ED.whole){edDone();return;}
    if(FC&&document.getElementById('fc')?.classList.contains('open')){closeCards();return;}if(NSQ){nsClose();return;}
    if(document.body.classList.contains('focus')){exitFocus();return;}if(document.getElementById('sidebar').classList.contains('open')){closeMenu();return;}
    if(view==='quiz'&&quiz&&quiz.custom){const c=quiz.custom;leaveQuiz().then(ok=>{if(ok)c.back();});return;}
    if(view==='labs'&&LB.sub){goLabs();return;}
    if(mUp())return;if(view!=='home')goHome();else APP.exitApp();});}catch(e){}}}

// ---------- Why the other options are wrong
function whyList(q,my){if(!q||!Array.isArray(q.whyWrong))return null;const rows=[];
  q.options.forEach((o,j)=>{if(j===q.answer||!q.whyWrong[j])return;rows.push(el('li',{class:j===my?'yours':''},el('span',{class:'wk',text:L[j]}),el('span',null,j===my?el('em',{text:'Your answer: '}):null,q.whyWrong[j])));});
  if(!rows.length)return null;
  return el('div',{class:'why-not'},el('strong',{text:'Why not the others'}),el('ul',null,...rows));}

// ---------- Haptic buzz on answers (Android app only)
function buzz(ok){if(!isNative())return;const H=CP('Haptics');try{if(H){if(ok)H.impact({style:'LIGHT'});else H.notification({type:'ERROR'});}else if(navigator.vibrate)navigator.vibrate(ok?18:[30,60,30]);}catch(e){}}

// ---------- Minutes left today on the Timetable tab
function itemMins(it){return it.type==='new'?25:it.type==='rev'?8:it.type==='lab'?(it.go==='news'?15:5):15;}
function fmtMins(m){if(m<60)return m+'m';const h=Math.floor(m/60),r=m%60;return h+'h'+(r?' '+r+'m':'');}
function pendLabel(){if(!PS.enabled)return 0;const t=todayOff();const its=PITEMS.filter(it=>effOff(it)<=t&&!isDone(it));if(!its.length)return 0;return fmtMins(its.reduce((s,it)=>s+itemMins(it),0));}

// ---------- Chapters load on demand: notes and diagrams live in data/ch/<id>.json, not in the start-up file
var CH_VER='__inline__',CHL={},CHP={},CHW=null,CHFAILED=0;
function chOn(){return CH_VER.indexOf('__')<0;}
function chLazy(t){return !!(t&&chOn()&&!t.custom&&!CHL[t.id]);}
function chFill(id,o){const t=TOPICS.find(x=>x.id===id);if(!t||CHL[id])return;t.notes=o.notes||'';DIAG[id]=o.diag||[];PLAIN[id]=mkPlain(t);CHL[id]=1;}
function chGet(u){return fetch(u+'?v='+CH_VER).then(r=>{if(!r.ok)throw new Error('http '+r.status);return r.json();});}
function loadCh(id){const t=TOPICS.find(x=>x.id===id);if(!chLazy(t))return Promise.resolve();if(CHP.all)return CHP.all;
  return CHP[id]||(CHP[id]=chGet('data/ch/'+encodeURIComponent(id)+'.json').then(o=>chFill(id,o)).catch(()=>{delete CHP[id];return loadAll();}));}
function loadAll(){if(!TOPICS.some(chLazy))return Promise.resolve();
  return CHP.all||(CHP.all=chGet('data/ch/all.json').then(o=>{Object.keys(o).forEach(id=>chFill(id,o[id]));}).catch(e=>{delete CHP.all;throw e;}));}
function chFail(){if(CHFAILED++)return;tell('Couldn’t open the chapter','The chapter isn’t saved on this device yet and there’s no internet connection. Connect once and it will be kept for offline use.');}
// Sync code that finds a chapter missing asks for it here; the screen redraws once it arrives.
function want(ids){const p=ids==='all'?loadAll():Promise.all(ids.map(loadCh));p.then(()=>{clearTimeout(CHW);CHW=setTimeout(()=>{
    if(query&&query.trim().length>=2&&typeof renderList==='function')renderList();
    if(view==='topic'||document.querySelector('.modal-bg')||document.getElementById('fc')&&document.getElementById('fc').offsetParent)return;
    if(mTyping())return;const y=scrollY;render();window.scrollTo(0,y);},40);},()=>{});}
// Before drawing a chapter, make sure its notes are here.
function chGate(){if(view!=='topic')return false;const t=TOPICS.find(x=>x.id===current);if(!chLazy(t))return false;
  const m=$('#main'),id=current;m.replaceChildren(el('div',{class:'ch-loading'},el('span',{class:'ch-spin'}),el('p',{text:'Opening '+t.title+'…'})));
  loadCh(id).then(()=>{if(view==='topic'&&current===id)render();},()=>{if(view!=='topic'||current!==id)return;m.replaceChildren(el('div',{class:'ch-loading'},
    el('p',{text:'This chapter isn’t saved on this device yet and there’s no internet connection.'}),el('button',{class:'btn primary',onclick:()=>render()},'Try again')));});
  return true;}
// After the first screen is up, quietly fetch everything so offline use keeps working (the web app caches it; no parsing happens).
function chWarm(){if(!chOn()||isNative())return;const go=()=>{try{fetch('data/ch/all.json?v='+CH_VER).catch(()=>{});}catch(e){}};
  if('requestIdleCallback'in window)requestIdleCallback(go,{timeout:8000});else setTimeout(go,4000);}
setTimeout(chWarm,2500);

// ---------- Quick cards: 5-minute decks from "Remember this"
function rememberCards(t){const out=[];if(chLazy(t)){want([t.id]);return out;}if(!t||!t.notes)return out;const ls=t.notes.split('\n');let on=false;
  ls.forEach((l,i)=>{if(l.startsWith('## ')){on=/^## (STEP \d+ )?Remember this/i.test(l);return;}if(!on||!l.startsWith('@@LI|'))return;
    const m=l.match(/^@@LI\|\[\[b\]\](.{2,90}?)\[\[\/b\]\](.*)$/);if(!m)return;const lead=plain(m[1]).replace(/[.,:;]+$/,'').trim();const full=plain(l.slice(5)).trim();
    if(lead&&full.length>lead.length+8)out.push({id:t.id+':rm'+i,kind:'Remember this',front:lead,back:full,topic:t});});
  return out;}
function quickSrc(){const ids=learnedIds();return ids.length?TOPICS.filter(t=>ids.includes(t.id)):TOPICS.filter(t=>t.id===(current||TOPICS[0].id));}
function quickPool(){return quickSrc().flatMap(rememberCards);}
function startQuick(){const need=quickSrc().filter(chLazy);if(need.length){(need.length>4?loadAll():Promise.all(need.map(x=>loadCh(x.id)))).then(startQuick,chFail);return;}const pool=quickPool();if(!pool.length){tell('No cards yet','Quick cards come from the “Remember this” box of chapters you have learned. Learn your first chapter, then try again.');return;}
  const now=Date.now();const score=c=>{const r=CARDS[c.id];if(!r)return 2+Math.random();const age=(now-(r.last||0))/86400000;return (r.m-r.k)*1.5+Math.min(age,14)/7+Math.random()*0.5;};
  const deck=pool.map(c=>[score(c),c]).sort((a,b)=>b[0]-a[0]).slice(0,12).map(x=>x[1]);
  FC={deck,i:0,flip:false,known:[],missed:[],scope:'quick',t:{id:'QUICK',title:'Quick cards',doc:'Quick cards'}};drawCards();}

// ---------- Find in notes, with highlighted matches
var NSQ=null;
function nsClear(){document.querySelectorAll('mark.nsh').forEach(m=>{const p=m.parentNode;p.replaceChild(document.createTextNode(m.textContent),m);p.normalize();});}
function nsRe(q){return new RegExp('(^|[^\\p{L}\\p{N}])('+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','giu');}
function nsApply(q){nsClear();const b=document.getElementById('notesBody');if(!b||!q||q.length<2)return[];
  b.querySelectorAll('span.hit').forEach(h=>{const p=h.parentNode;p.replaceChild(document.createTextNode(h.textContent),h);p.normalize();});const re=nsRe(q);const hits=[];
  const tw=document.createTreeWalker(b,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('svg,script,style,button,.nsbar,.mermaid,mark')?NodeFilter.FILTER_REJECT:(nsRe(q).test(n.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP)});
  const nodes=[];while(tw.nextNode())nodes.push(tw.currentNode);
  nodes.forEach(n=>{const s=n.nodeValue;let last=0,mt;const f=document.createDocumentFragment();re.lastIndex=0;
    while((mt=re.exec(s))){const i=mt.index+mt[1].length;if(i>last)f.append(s.slice(last,i));const m=el('mark',{class:'nsh',text:s.slice(i,i+mt[2].length)});f.append(m);hits.push(m);last=i+mt[2].length;}
    if(last<s.length)f.append(s.slice(last));n.parentNode.replaceChild(f,n);});
  return hits;}
function nsGo(k){if(!NSQ||!NSQ.hits.length)return;NSQ.i=(k+NSQ.hits.length)%NSQ.hits.length;NSQ.hits.forEach((m,x)=>m.classList.toggle('cur',x===NSQ.i));
  const m=NSQ.hits[NSQ.i];const sec=m.closest('details');if(sec&&!sec.open)sec.open=true;
  const r=m.getBoundingClientRect();window.scrollTo({top:Math.max(0,scrollY+r.top-innerHeight*0.35),behavior:'smooth'});nsBar();}
function nsBar(){let bar=document.getElementById('nsBar');if(!NSQ||view!=='topic'||tab!=='notes'){if(bar)bar.remove();return;}
  const cs=document.getElementById('chSearch');if(cs){if(bar)bar.remove();const n=NSQ.hits.length;cs.querySelector('.cs-n').textContent=!NSQ.q||NSQ.q.length<2?'':n?`${NSQ.i+1}/${n}`:'No matches';cs.classList.toggle('active',!!(NSQ.q&&NSQ.q.length>=2));const ci=cs.querySelector('.cs-in');if(ci&&document.activeElement!==ci&&ci.value!==NSQ.q)ci.value=NSQ.q;return;}
  if(!bar){const inp=el('input',{class:'field',type:'search',placeholder:'Find in this chapter','aria-label':'Find in this chapter'});
    inp.addEventListener('input',()=>{clearTimeout(inp._t);inp._t=setTimeout(()=>{NSQ.q=inp.value.trim();NSQ.hits=nsApply(NSQ.q);NSQ.i=0;if(NSQ.hits.length)nsGo(0);else nsBar();},180);});
    inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();nsGo(NSQ.i+(e.shiftKey?-1:1));}else if(e.key==='Escape'){e.preventDefault();nsClose();}});
    bar=el('div',{id:'nsBar',class:'nsbar',role:'search'},el('span',{class:'ns-ic','aria-hidden':'true'},mi('search',17)),inp,el('span',{class:'ns-n'}),
      el('button',{class:'btn sm ghost',title:'Previous match (Shift+Enter)','aria-label':'Previous match',onclick:()=>nsGo(NSQ.i-1)},'‹'),
      el('button',{class:'btn sm ghost',title:'Next match (Enter)','aria-label':'Next match',onclick:()=>nsGo(NSQ.i+1)},'›'),
      el('button',{class:'btn sm ghost',title:'Close (Esc)','aria-label':'Close search',onclick:nsClose},'✕'));
    document.body.append(bar);inp.value=NSQ.q||'';}
  const n=NSQ.hits.length;bar.querySelector('.ns-n').textContent=!NSQ.q||NSQ.q.length<2?'':n?`${NSQ.i+1} of ${n}`:'No matches';}
function nsClose(){NSQ=null;nsClear();const b=document.getElementById('nsBar');if(b)b.remove();}
function openFind(q){if(view!=='topic')return;{const ci=document.querySelector('#chSearch .cs-in');if(ci){if(tab==='notes'){{const cb=document.getElementById('cbar');cb.classList.remove('away');if(!q&&cb.classList.contains('find')&&!ci.value){cb.classList.remove('find');return;}cb.classList.add('find');}if(q){ci.value=q;ci.dispatchEvent(new Event('input'));}else{ci.focus();ci.scrollIntoView({block:'nearest'});}return;}}}if(tab!=='notes'){tab='notes';render();}NSQ={id:current,q:q||'',hits:[],i:0};NSQ.hits=nsApply(NSQ.q);nsBar();
  if(NSQ.hits.length)nsGo(0);setTimeout(()=>{const i=document.querySelector('#nsBar input');if(i&&!q)i.focus();},40);}
function goFound(id,q){go(id,'notes');setTimeout(()=>{if(current===id&&view==='topic')openFind(q);},60);}
function nsAfter(){if(!NSQ)return;if(NSQ.id!==current||tab!=='notes'){nsClose();return;}NSQ.hits=nsApply(NSQ.q);NSQ.i=Math.min(NSQ.i,Math.max(0,NSQ.hits.length-1));NSQ.hits.forEach((m,x)=>m.classList.toggle('cur',x===NSQ.i));nsBar();}
function matchCount(t,q){if(!q||q.length<2)return 0;let txt=topicText(t);try{(DIAG[t.id]||[]).forEach(d=>{txt+=' \n '+(d.title||'')+' \n '+(d.caption||'');});}catch(e){}return (txt.match(nsRe(q))||[]).length;}
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable||e.altKey)return;
  if((e.key==='/'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'))&&view==='topic'&&!document.querySelector('.modal-bg')&&!(FC&&document.getElementById('fc')?.classList.contains('open'))){e.preventDefault();openFind(NSQ&&NSQ.q||'');}});

// ================= Android extras =================
function SN(){return CP('StudyNative');}

// ---------- Firebase: keep changes on the device while offline, sync when back online
function fbStore(F,app){try{if(F.initializeFirestore&&F.persistentLocalCache){const opt=F.persistentMultipleTabManager?{tabManager:F.persistentMultipleTabManager()}:{};return F.initializeFirestore(app,{localCache:F.persistentLocalCache(opt)});}}catch(e){console.warn('Offline cache unavailable',e);}return F.getFirestore(app);}
function fbSet(p){return Promise.race([p,new Promise(r=>setTimeout(r,3500))]);}
function fbOffline(e){return !navigator.onLine||/unavailable|offline|network|deadline/i.test(String((e&&(e.code||e.message))||''));}
function netMark(){document.documentElement.classList.toggle('is-offline',!navigator.onLine);const b=document.getElementById('authBtn');
  if(b&&FB.user)b.title=navigator.onLine?'Signed in · progress syncs to your account':'Offline · changes are saved on this device and sync when you’re back online';}
addEventListener('offline',()=>{netMark();if(FB.user)toast('Offline · your progress is saved on this device');});
addEventListener('online',async()=>{netMark();if(await ssNow())toast('Back online · progress synced');netMark();});

// ================= Live sync =================
// Plan, stars, question stats, flashcards, games and reading place are one document each. Every save reads the
// cloud copy, merges and writes it back in one transaction, so two devices never overwrite each other.
// Scores, quizzes, notes, imported chapters and interview answers are separate documents, watched live.
var SSB=null,SST={},SSBUSY={},SSOFF=[],SSHID=0;
function ssCanon(v){if(Array.isArray(v))return '['+v.map(ssCanon).join()+']';if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+ssCanon(v[k])).join()+'}';return JSON.stringify(v===undefined?null:v);}
function ssSame(a,b){const c=o=>{const{rev,updated,...x}=o||{};return ssCanon(x);};return ssCanon(a)===ssCanon(b)||c(a)===c(b);}
function ssKeys(o){const r={};Object.keys(o||{}).forEach(k=>r[k]=1);return r;}
// ticks and stars: b = keys both sides had at the last sync, so a missing key means "removed", not "never seen"
function ssMarks(b,l,r){l=l||{};r=r||{};const o={};new Set([...Object.keys(l),...Object.keys(r)]).forEach(k=>{const L=k in l,R=k in r;if(L&&R)o[k]=l[k]<r[k]?l[k]:r[k];else if(!b||!(k in b))o[k]=L?l[k]:r[k];});return o;}
function ssNewest(l,r,t){const o={...r};Object.keys(l||{}).forEach(k=>{const a=l[k],b=o[k];if(!b||(a[t]||0)>(b[t]||0)||((a[t]||0)===(b[t]||0)&&ssCanon(a)>ssCanon(b)))o[k]=a;});return o;}
function ssFill(o,n){Object.keys(o).forEach(k=>{if(!(k in n))delete o[k];});Object.assign(o,n);}
function ssLate(a,b){return (a||'')>(b||'')?a||'':b||'';}
var SSD={
  plan:{at:['plan','state'],get:()=>{const{done,updated,rev,...s}=PS;return{s,done,updated:updated||''};},
    base:v=>({s:v.s,done:ssKeys(v.done)}),
    // older app versions stored the plan fields side by side
    pack:v=>({...v,s:{...v.s,mv:JSON.stringify(v.s.mv||{}),was:JSON.stringify(v.s.was||{})}}),read:v=>{const un=o=>{['mv','was'].forEach(k=>{if(typeof o[k]==='string'){try{o[k]=JSON.parse(o[k]);}catch(e){o[k]={};}}});return o;};if(v.s)return{...v,s:un({...v.s})};const{done,updated,rev,...s}=v;return{s:un(s),done:done||{},updated,rev};},
    merge:(b,l,r)=>{const L=ssCanon(l.s),R=ssCanon(r.s);let s=r.s;
      if(L!==R){if(b)s=L===ssCanon(b.s)?r.s:R===ssCanon(b.s)?l.s:(l.updated||'')>(r.updated||'')?l.s:r.s;
        else s=Object.keys(l.done||{}).length>Object.keys(r.done||{}).length?l.s:r.s;}
      return{s,done:ssMarks(b&&b.done,l.done,r.done),updated:ssLate(l.updated,r.updated)};},
    put:v=>{ssFill(PS,{...v.s,done:v.done,updated:v.updated});lsSet('gk-plan',PS);buildPlan();calMonth=null;if(typeof writeReminderData==='function')writeReminderData();}},
  stars:{at:['meta','stars'],get:()=>({topics:STARS.topics,questions:STARS.questions,updated:STARS.updated||''}),
    base:v=>({topics:ssKeys(v.topics),questions:ssKeys(v.questions)}),
    merge:(b,l,r)=>{const o={topics:ssMarks(b&&b.topics,l.topics,r.topics),questions:{},updated:ssLate(l.updated,r.updated)};
      Object.keys(ssMarks(b&&b.questions,ssKeys(l.questions),ssKeys(r.questions))).forEach(k=>o.questions[k]=(r.questions||{})[k]||l.questions[k]);return o;},
    put:v=>{Object.assign(STARS,v);lsSet('gk-stars',STARS);}},
  qstat:{at:['meta','qstat'],get:()=>({q:QST.q,updated:QST.updated||''}),merge:(b,l,r)=>({q:ssNewest(l.q,r.q,'ts'),updated:ssLate(l.updated,r.updated)}),
    put:v=>{QST.q=v.q;QST.updated=v.updated;lsSet('gk-qstat',QST);}},
  cards:{at:['meta','cards'],get:()=>({m:CARDS}),merge:(b,l,r)=>({m:ssNewest(l.m,r.m,'last')}),put:v=>{ssFill(CARDS,v.m);lsSet('gk-cards',CARDS);}},
  readpos:{at:['meta','readpos'],get:()=>({m:READPOS}),merge:(b,l,r)=>({m:ssNewest(l.m,r.m,'ts')}),put:v=>{ssFill(READPOS,v.m);lsSet('gk-read-pos',READPOS);}},
  labs:{at:['meta','labs'],get:()=>({best:LABST.best,n:LABST.n,days:LABST.days,news:LABST.news}),
    merge:(b,l,r)=>{const mx=(x,y)=>{const o={...y};Object.keys(x||{}).forEach(k=>o[k]=Math.max(x[k],o[k]||0));return o;};const ns={};[...(l.news||[]),...(r.news||[])].forEach(n=>{const k=n.ts;if(!ns[k]||ssCanon(n)>ssCanon(ns[k]))ns[k]=n;});
      return{best:mx(l.best,r.best),n:mx(l.n,r.n),days:{...r.days,...l.days},news:Object.values(ns).sort((p,q)=>q.ts-p.ts)};},
    put:v=>{Object.assign(LABST,v);lsSet('gk-labs',LABST);}}
};
function ssPush(name,wait){if(typeof FB==='undefined'||!SSD||!FB.user)return;clearTimeout(SST[name]);SST[name]=setTimeout(()=>{SST[name]=0;ssSync(name).catch(()=>{});},wait||600);}
async function ssSync(name){if(!FB.user||!SSB)return;const D=SSD[name],uid=FB.user.uid;
  if(SSBUSY[name]){SSBUSY[name]=2;return;}SSBUSY[name]=1;
  try{const{F,fs}=FB,ref=F.doc(fs,'gkhub',uid,...D.at),mine=fbClean(D.get()),b=SSB.d[name]||{};let out,rev;
    await F.runTransaction(fs,async tx=>{const sn=await tx.get(ref);let r=sn.exists()?await fbRead(sn,x=>tx.get(x)):null;if(r&&D.read)r=D.read(r);
      out=r?fbClean(D.merge(b.v,mine,r)):mine;rev=(r&&r.rev)||0;
      if(r&&rev&&ssSame(out,r))return;rev=Date.now()+Math.random();fbWrite(tx,ref,D.pack?D.pack({...out,rev}):{...out,rev});});
    if(!FB.user||FB.user.uid!==uid||!SSB)return;
    // anything ticked while the transaction ran is kept and sent next
    const now=fbClean(D.get()),keep=D.base?D.base(mine):null,fin=ssSame(now,mine)?out:fbClean(D.merge(keep,now,out));
    SSB.d[name]={rev,v:D.base?D.base(out):undefined};lsSet('gk-sync-base',SSB);
    if(!ssSame(fin,now)){D.put(fin);ssPaint();}
    if(!ssSame(fin,out))SSBUSY[name]=2;SSB.dirty=(SSB.dirty||[]).filter(x=>x!==name);FB.synced=syncedNow();
  }catch(e){if(SSB&&!(SSB.dirty||[]).includes(name))(SSB.dirty=SSB.dirty||[]).push(name);if(!fbOffline(e))console.warn('Sync',name,e);throw e;}
  finally{const again=SSBUSY[name]===2;SSBUSY[name]=0;if(again)ssPush(name,300);}}
async function ssAll(){await Promise.all(Object.keys(SSD).map(ssSync));}
// Redraw only screens where nothing is being typed, played or answered.
var ssPaintT=0;function ssPaint(){clearTimeout(ssPaintT);ssPaintT=setTimeout(()=>{try{renderList();renderNav();if(['quiz','labs','topic','interview','backup','import','setview','revise','settings','signin'].includes(view)||document.querySelector('.modal-bg')||busy||mTyping())return;const y=scrollY;render();window.scrollTo(0,y);}catch(e){console.warn(e);}},150);}
var SSC={
  attempts:(id,v)=>{if(!v.ts||store.attempts.some(a=>a.ts===v.ts))return;store.attempts.push(v);store.attempts.sort((a,b)=>a.ts-b.ts);return()=>lsSet('gq-attempts',store.attempts);},
  sets:(id,v)=>{if(!v.questions||ssCanon(v)===ssCanon(store.sets[id]))return;store.sets[id]=v;return()=>lsSet('gq-sets',store.sets);},
  notes:(id,v)=>{const l=store.notes[id];if(l&&(v.updated||'')<=(l.updated||''))return;if(ED.id===id&&(ED.card||ED.whole))return;store.notes[id]=v;return()=>{lsSet('gk-notes',store.notes);if(view==='topic'&&current===id&&!document.querySelector('.modal-bg')&&!busy){const y=scrollY;render();window.scrollTo(0,y);}};},
  custom:(id,v)=>{if(id==='_subjects'){let ch=false;Object.entries(v.subjects||{}).forEach(([k,x])=>{if(!CUSTOM.subjects[k]){CUSTOM.subjects[k]=x;ch=true;}});if(!ch)return;}
    else{const l=CUSTOM.topics.find(t=>t.id===id);if(l&&(v.updated||'')<=(l.updated||''))return;if(l)Object.assign(l,v);else CUSTOM.topics.push(v);}
    return()=>{lsSet('gk-custom',CUSTOM);applyCustom();if(!TOPICS.some(t=>t.id===current)){current=TOPICS[0].id;if(view==='topic')goHome();}};},
  interview:(id,v)=>{const l=INTV[id];if(l&&(v.updated||'')<=(l.updated||''))return;INTV[id]=v;return()=>lsSet('gk-interview',Object.fromEntries(Object.entries(INTV).filter(([k,x])=>!x.builtin)));}
};
function ssStart(uid){ssStop();SSB=lsGet('gk-sync-base',null);if(!SSB||SSB.uid!==uid)SSB={uid,d:{}};const{F,fs}=FB,bad=e=>console.warn('Live sync stopped',e&&e.code);
  Object.keys(SSC).forEach(c=>SSOFF.push(F.onSnapshot(F.collection(fs,'gkhub',uid,c),async qs=>{const saves=new Map();
    for(const ch of qs.docChanges()){if(ch.type==='removed'||ch.doc.metadata.hasPendingWrites)continue;try{const v=await fbRead(ch.doc);if(!v||!FB.user||FB.user.uid!==uid)continue;const f=SSC[c](ch.doc.id,v);if(f)saves.set(c==='notes'?ch.doc.id:c,f);}catch(e){}}
    if(saves.size){saves.forEach(f=>f());FB.synced=syncedNow();ssPaint();}},bad)));
  Object.keys(SSD).forEach(n=>SSOFF.push(F.onSnapshot(F.doc(fs,'gkhub',uid,...SSD[n].at),sn=>{if(!sn.exists()||sn.metadata.hasPendingWrites)return;const rv=sn.data().rev||0,seen=(SSB&&SSB.d[n]||{}).rev||0;
    if(rv?rv!==seen:!sn.metadata.fromCache)ssSync(n).catch(()=>{});},bad)));}
function ssStop(){SSOFF.forEach(f=>{try{f();}catch(e){}});SSOFF=[];Object.values(SST).forEach(clearTimeout);SST={};SSB=null;FB.synced=null;}
async function ssNow(tellMe){if(!FB.user||FB.syncing)return false;const u=FB.user;FB.syncing=true;renderAuth();let ok=false;
  try{await syncBase(fbBase(u.uid));if(FB.user===u){FB.synced=syncedNow();ok=true;}}catch(e){if(tellMe)tell('Couldn’t sync',fbOffline(e)?'Check your internet connection and try again.':`Firebase answered: ${(e&&(e.code||e.message))||e}`);}
  FB.syncing=false;renderAuth();if(ok&&tellMe)toast('Synced');return ok;}
// Leaving: send what is waiting. Coming back: reconnect at once instead of waiting for the retry timer.
document.addEventListener('visibilitychange',()=>{if(!FB.user)return;if(document.hidden){SSHID=Date.now();Object.keys(SST).forEach(n=>{if(SST[n]){clearTimeout(SST[n]);SST[n]=0;ssSync(n).catch(()=>{});}});return;}
  if(Date.now()-SSHID>15000){const{F,fs}=FB;F.disableNetwork(fs).then(()=>F.enableNetwork(fs)).then(ssAll).catch(()=>{});}});
setInterval(()=>{if(FB.user&&SSB&&navigator.onLine&&!document.hidden)(SSB.dirty||[]).slice().forEach(n=>ssSync(n).catch(()=>{}));},30000);

// ---------- "Update available" (Android app installed from GitHub)
const GH_REPO='vishalrajpurohit98/Tech-Project-Manager';
async function appBuild(){const A=CP('App');if(!A||!A.getInfo)return 0;try{const i=await A.getInfo();return parseInt(i.build,10)||0;}catch(e){return 0;}}
async function checkUpdate(manual){return;if(!isNative())return;const now=Date.now();if(!manual&&now-(+lsGet('gk-upd-check',0)||0)<6*36e5)return;lsSet('gk-upd-check',now);
  try{const mine=await appBuild();const r=await fetch(`https://api.github.com/repos/${GH_REPO}/releases/tags/apk-latest`,{headers:{Accept:'application/vnd.github+json'}});if(!r.ok)throw new Error('http');
    const j=await r.json();const m=/build\s+(\d+)/i.exec(j.name||'');const latest=m?+m[1]:0;const a=(j.assets||[]).find(x=>/\.apk$/i.test(x.name||''));
    if(latest&&mine&&latest>mine&&a){if(!manual&&+lsGet('gk-upd-skip',0)===latest)return;showUpdate(latest,mine,a.browser_download_url);}
    else if(manual)tell('You’re up to date',`You have build ${mine||'?'}, the latest version.`);}
  catch(e){if(manual)tell('Couldn’t check for updates','Check your internet connection and try again.');}}
function showUpdate(latest,mine,url){const old=document.getElementById('appUpd');if(old)old.remove();
  const bar=el('div',{class:'upd-bar',id:'appUpd',role:'status'},el('span',{text:`Update available: build ${latest} (you have ${mine}).`}),
    el('button',{class:'btn sm primary',onclick:()=>{openExternal(url);bar.remove();tell('Downloading the update','When the download finishes, open StudyHub.apk and tap Update. Your progress stays on the phone.');}},'Download'),
    el('button',{class:'btn sm ghost',onclick:()=>{lsSet('gk-upd-skip',latest);bar.remove();}},'Later'));document.body.append(bar);}
function openExternal(url){const S=SN();if(S&&S.openUrl)S.openUrl({url}).catch(()=>window.open(url,'_blank'));else window.open(url,'_blank');}

// ---------- gkhub:// links: app shortcuts, widget, notifications
var LAST_ROUTE={u:'',t:0};
function routeUrl(u){const m=/^gkhub:\/\/([^/?#]*)\/?([^?#]*)/i.exec(u||'');if(!m)return;const now=Date.now();if(LAST_ROUTE.u===u&&now-LAST_ROUTE.t<2500)return;LAST_ROUTE={u,t:now};
  if(LOCK.locked){LOCK.after=()=>routeUrl(u);return;}
  const a=m[1].toLowerCase(),b=decodeURIComponent(m[2]||'');
  try{if(a==='today'||a==='plan')goPlan();else if(a==='quick')goHome();else if(a==='resume')resumeLast();else if(a==='start')startNext();
    else if(a==='chapter'&&b){if(TOPICS.some(t=>t.id===b)){if(current!==b)go(b,'notes');}else HUB.toOther(b);}else if(a==='progress')goProgress();else if(a==='labs')goLabs();}catch(e){console.warn('route',e);}}
function resumeLast(){const ids=Object.entries(READPOS).filter(([id,v])=>TOPICS.some(t=>t.id===id)&&v&&v.p<0.97).sort((x,y)=>(y[1].ts||0)-(x[1].ts||0));
  if(!ids.length){toast('Nothing to continue yet · here’s today’s plan');goPlan();return;}const[id,s]=ids[0];go(id,'notes');
  setTimeout(()=>{const g=notesGeom();if(g)window.scrollTo({top:Math.max(0,g.top+g.h*s.p-90)});const c=document.getElementById('resumeChip');if(c)c.remove();},450);}
function nextPlanItem(){if(typeof PS==='undefined'||!PS.enabled)return null;const t=todayOff();return PITEMS.filter(it=>effOff(it)<=t&&!isDone(it)).sort((x,y)=>effOff(x)-effOff(y)||'nrt'.indexOf(x.type[0])-'nrt'.indexOf(y.type[0]))[0]||null;}
// ---------- Home-screen widget feed
function itemLabel(it){return it.type==='new'?'Learn · '+topicTitle(it.topic):it.type==='rev'?'Revise · '+topicTitle(it.topic):(it.text||'Test');}
function widgetDays(){const out=[];if(typeof PS==='undefined'||!PS.enabled)return out;const t0=todayOff();
  for(let k=0;k<15;k++){const off=t0+k;if(off<0)continue;const d=new Date();d.setDate(d.getDate()+k);
    const lay=planLayout(off).pos;const its=k===0?PITEMS.filter(it=>effOff(it)<=off&&(effOff(it)===off||!isDone(it))):PITEMS.filter(it=>lay[it.k]===off);const pend=its.filter(i=>!isDone(i));
    const n=pend.filter(i=>i.type==='new').length,r=pend.filter(i=>i.type==='rev').length,tt=pend.some(i=>i.type==='test');
    const line=[n?`${n} new chapter${n>1?'s':''}`:'',r?`${r} revision${r>1?'s':''}`:'',tt?'a test':'',pend.some(i=>i.type==='lab')?'a game':''].filter(Boolean).join(' + ');
    const nx=pend.slice().sort((a,b)=>effOff(a)-effOff(b))[0];
    out.push({date:pYmd(d),day:off+1,line,mins:pend.reduce((s,i)=>s+itemMins(i),0),done:its.length>0&&!pend.length,free:!its.length,over:k===0?pend.filter(i=>effOff(i)<off).length:0,next:nx?itemLabel(nx):''});}
  return out;}
var WGT_T=null;
function pushWidget(){const S=SN();if(!S||!S.setWidget)return;clearTimeout(WGT_T);WGT_T=setTimeout(()=>{try{S.setWidget({json:JSON.stringify(HUB.widget({plan:!!(typeof PS!=='undefined'&&PS.enabled),days:widgetDays(),updated:Date.now()}))}).catch(()=>{});}catch(e){}},250);}

// ---------- Notes text size
var NZ=Math.max(.85,Math.min(1.6,+lsGet('gk-fs',1)||1));
function applyZoom(){const b=document.getElementById('notesBody');if(b)b.style.zoom=String(NZ);}
function closeTextSize(){const p=document.getElementById('nzPop');if(p)p.remove();}
function openTextSize(btn){if(document.getElementById('nzPop')){closeTextSize();return;}NZ=Math.max(.85,Math.min(1.6,+lsGet('gk-fs',1)||1));
  const pct=()=>Math.round(NZ*100);const val=el('b',{class:'nz-val',text:pct()+'%'});
  const r=el('input',{type:'range',min:'85',max:'160',step:'5','aria-label':'Notes text size'});r.value=pct();
  const set=v=>{NZ=Math.max(.85,Math.min(1.6,Math.round(v)/100));lsSet('gk-fs',NZ);applyZoom();val.textContent=pct()+'%';r.value=pct();readBar();};
  r.addEventListener('input',()=>set(+r.value));
  const pop=el('div',{id:'nzPop',class:'nz-pop',role:'dialog','aria-label':'Text size'},
    el('div',{class:'nz-row'},el('button',{class:'nz-a sm',title:'Smaller','aria-label':'Smaller',onclick:()=>set(pct()-5)},'A'),r,el('button',{class:'nz-a lg',title:'Larger','aria-label':'Larger',onclick:()=>set(pct()+5)},'A')),
    el('div',{class:'nz-row'},el('span',{class:'muted',text:'Notes text size'}),val,el('button',{class:'btn sm ghost',onclick:()=>set(100)},'Reset')));
  document.body.append(pop);const b=btn.getBoundingClientRect();const below=b.bottom+8+pop.offsetHeight<=innerHeight-8;pop.style.top=Math.round(below?b.bottom+8:Math.max(8,b.top-8-pop.offsetHeight))+'px';pop.style.left=Math.round(Math.max(8,Math.min(innerWidth-pop.offsetWidth-8,b.right-pop.offsetWidth)))+'px';
  setTimeout(()=>{const off=e=>{if(!document.getElementById('nzPop')){document.removeEventListener('pointerdown',off,true);return;}if(!pop.contains(e.target)&&!btn.contains(e.target)){closeTextSize();document.removeEventListener('pointerdown',off,true);}};document.addEventListener('pointerdown',off,true);},0);}

// ---------- Listen in the Android app: natural voice, keeps playing with the screen off
var LV=Object.assign({mode:'phone',voice:'Kore',speed:1,phoneVoice:''},lsGet('gk-listen2',{}));
var LISTEN_JS=false;
var PHONEV=null;
async function loadPhoneVoices(){const S=SN();if(PHONEV||!S||!S.listenVoices)return PHONEV;try{PHONEV=await S.listenVoices();}catch(e){PHONEV={voices:[]};}return PHONEV;}
function localeName(tag){try{return new Intl.DisplayNames(['en'],{type:'language'}).of(tag);}catch(e){return tag;}}
function voiceLabel(v){let n=String(v.name||'');const loc=String(v.locale||'');n=n.replace(new RegExp('^'+loc.replace(/[-_]/g,'[-_]')+'[-_]?','i'),'').replace(/^[a-z]{2,3}[-_][a-z]{2,3}[-_]/i,'').replace(/^x[-_]/i,'').replace(/[-_](local|network|language)$/i,'')||v.name;
  return `${localeName(loc)} · ${n}${v.network?' · online':''}`;}
function phoneVoiceOptions(){const d=PHONEV||{voices:[]};const vs=(d.voices||[]).filter(v=>/^en/i.test(v.locale||'')&&v.installed!==false)
    .sort((a,b)=>String(a.locale).localeCompare(String(b.locale))||(b.quality||0)-(a.quality||0)||String(a.name).localeCompare(String(b.name))).slice(0,60);
  const eng=d.engineLabel?` · ${d.engineLabel}`:'';const opts=[el('option',{value:'phone:'},`Phone’s chosen voice${eng}`)];
  vs.forEach(v=>opts.push(el('option',{value:'phone:'+v.name},voiceLabel(v))));
  if(LV.phoneVoice&&!vs.some(v=>v.name===LV.phoneVoice))opts.push(el('option',{value:'phone:'+LV.phoneVoice},LV.phoneVoice));return opts;}
function phoneWho(){if(!LV.phoneVoice)return PHONEV&&PHONEV.engineLabel?`Phone voice · ${PHONEV.engineLabel}`:'Phone voice';const v=(PHONEV&&PHONEV.voices||[]).find(x=>x.name===LV.phoneVoice);return v?voiceLabel(v):'Phone voice';}
const NVOICES=[['Kore','firm, clear'],['Charon','informative'],['Sulafat','warm'],['Achird','friendly'],['Puck','upbeat'],['Aoede','breezy'],['Iapetus','clear'],['Sadaltager','knowledgeable'],['Gacrux','mature'],['Vindemiatrix','gentle']];
function useNativeListen(){const S=SN();return !!(isNative()&&S&&S.listenStart&&!LISTEN_JS);}
function listenFallback(why){if(LISTEN_JS)return;LISTEN_JS=true;const at=TP&&TP.native?TP.segs[TP.i]:null;if(TP&&TP.native){nlStop();TP.nativeDone=true;}TP=null;const p=document.getElementById('ttsbar');if(p)p.remove();
  toast(why||'Switched to the simple reader');if(view==='topic'&&tab==='notes'){startListen();if(at&&TP&&!TP.native&&TP.chunks){TP.i=Math.max(0,at.start);try{speechSynthesis.cancel();}catch(e){}speakNext();}}}
function listenSegments(chunks){const segs=[];let cur=null;
  chunks.forEach((c,i)=>{const cap=segs.length===0?320:1100;if(cur&&cur.text.length+c.text.length+1>cap){segs.push(cur);cur=null;}if(!cur)cur={text:'',start:i,end:i};cur.text+=(cur.text?' ':'')+c.text;cur.end=i;});
  if(cur)segs.push(cur);return segs;}
async function ttsModels(){const tag=(AI.key||'').slice(-6);const c=lsGet('gk-tts-models',null);if(c&&c.key===tag&&Date.now()-c.ts<7*864e5&&c.list&&c.list.length)return c.list;
  let list=[];try{const r=await fetch(`${GEM}/models?pageSize=1000`,{headers:{'x-goog-api-key':AI.key}});if(r.ok){const j=await r.json();
    list=(j.models||[]).filter(m=>/tts/i.test(m.name||'')&&(!m.supportedGenerationMethods||m.supportedGenerationMethods.includes('generateContent'))).map(m=>m.name.replace(/^models\//,''));}}catch(e){}
  const score=id=>gemVersion(id)*10-(/pro/.test(id)?40:0)-(/lite/.test(id)?2:0)-(/preview|exp/.test(id)?1:0);list.sort((a,b)=>score(b)-score(a));
  ['gemini-3.8-flash-tts','gemini-3.1-flash-tts-preview','gemini-2.5-flash-preview-tts','gemini-3.8-flash-lite-tts'].forEach(m=>{if(!list.includes(m))list.push(m);});
  lsSet('gk-tts-models',{ts:Date.now(),key:tag,list});return list;}
async function nativeListen(startAt){const S=SN();const body=document.getElementById('notesBody');if(!body)return;const chunks=ttsChunks(body);if(!chunks.length)return;
  stopListen(true);const segs=listenSegments(chunks);const t=TOPICS.find(x=>x.id===current);let mode=LV.mode;
  if(mode==='natural'&&!AI.key){mode='phone';if(!lsGet('gk-listen-keytip',false)){lsSet('gk-listen-keytip',true);
    tell('The natural voice needs a Gemini key','Reading with the phone’s voice for now. To hear the natural voice, add your free Gemini API key in the AI tutor (✨) settings, then press Listen again.');}}
  TP={native:true,chunks,segs,i:Math.max(0,Math.min(segs.length-1,startAt||0)),playing:true,id:current,state:'preparing',src:mode};drawPlayer(true);hlSeg();
  const models=mode==='natural'?await ttsModels():[];if(!TP||!TP.native)return;
  const myTP=TP;clearTimeout(window.__lsWatch);window.__lsWatch=setTimeout(()=>{if(TP===myTP&&TP&&TP.native&&!TP.played&&TP.playing)listenFallback('Reading with the simple reader');},mode==='natural'?30000:9000);
  try{await S.listenStart({title:t?t.title.replace(/^FINALE:\s*/,''):'Study Hub',chapterId:current,segments:segs.map(s=>s.text),index:TP.i,mode,key:mode==='natural'?AI.key:'',models,voice:LV.voice,phoneVoice:LV.phoneVoice||'',speed:LV.speed});}
  catch(e){listenFallback('Reading with the simple reader');}}
var LSN=false;
function listenEvents(){const S=SN();if(LSN||!S||!S.addListener)return;LSN=true;
  S.addListener('listen',s=>{if(!s)return;if(s.message)toast(s.message);if(!TP||!TP.native)return;
    if(s.state==='error'){listenFallback();return;}
    if(s.state==='stopped'){TP.nativeDone=true;stopListen(true);return;}
    if(s.state==='playing')TP.played=true;
    if(s.state==='ended'){TP.nativeDone=true;stopListen(true);toast('Finished reading');return;}
    if(typeof s.index==='number')TP.i=s.index;TP.state=s.state;TP.playing=s.state==='playing'||s.state==='preparing';if(s.source)TP.src=s.source;hlSeg();drawPlayer();});}
function hlSeg(){if(!TP||!TP.native)return;document.querySelectorAll('.tts-cur').forEach(x=>x.classList.remove('tts-cur'));const s=TP.segs[TP.i];if(!s||TP.id!==current||view!=='topic')return;
  const c=TP.chunks[s.start];if(c&&c.el&&document.contains(c.el)){c.el.classList.add('tts-cur');if(document.visibilityState==='visible')c.el.scrollIntoView({block:'center',behavior:'smooth'});}}
function nlPause(){const S=SN();if(!TP)return;if(TP.playing){TP.playing=false;TP.state='paused';S.listenPause().catch(()=>{});}else{TP.playing=true;TP.state='preparing';S.listenResume().catch(()=>{});}drawPlayer();}
function nlJump(d){const S=SN();if(!TP)return;TP.i=Math.max(0,Math.min(TP.segs.length-1,TP.i+d));TP.playing=true;TP.state='preparing';S.listenJump({index:TP.i}).catch(()=>{});hlSeg();drawPlayer();}
function nlStop(){const S=SN();if(!TP||TP.nativeDone)return;TP.nativeDone=true;try{S&&S.listenStop&&S.listenStop().catch(()=>{});}catch(e){}}
function nlDraw(full){let p=document.getElementById('ttsbar');if(!TP){if(p)p.remove();return;}
  const status=TP.state==='preparing'?'Preparing…':`${Math.min(TP.i+1,TP.segs.length)}/${TP.segs.length}`;const who=TP.src==='natural'?`Natural · ${LV.voice}`:phoneWho();
  if(p&&p.dataset.native&&!full){p.querySelector('.tts-pos').textContent=status;p.querySelector('.tts-who').textContent=who;const pl=p.querySelector('.play');pl.textContent=TP.playing?'⏸':'▶';pl.title=TP.playing?'Pause':'Play';return;}
  if(!p){p=el('div',{class:'ttsbar',id:'ttsbar'});document.body.append(p);}p.dataset.built='1';p.dataset.native='1';
  const sp=el('select',{class:'field',title:'Speed','aria-label':'Speed'},...[0.8,1,1.2,1.4,1.6].map(r=>el('option',{value:r},r+'×')));sp.value=LV.speed;
  sp.onchange=()=>{LV.speed=+sp.value;lsSet('gk-listen2',LV);const S=SN();S&&S.listenSpeed&&S.listenSpeed({speed:LV.speed}).catch(()=>{});};
  const vs=el('select',{class:'field tts-nv',title:'Voice','aria-label':'Voice'},el('optgroup',{label:'Natural voices (Gemini)'},...NVOICES.map(([n,d])=>el('option',{value:'natural:'+n},`${n} · ${d}`))),el('optgroup',{label:'Phone voices (free, no limit)'},...phoneVoiceOptions()));
  if(!PHONEV)loadPhoneVoices().then(()=>{if(TP&&TP.native&&document.getElementById('ttsbar'))nlDraw(true);});
  vs.value=LV.mode==='phone'?'phone:'+(LV.phoneVoice||''):'natural:'+LV.voice;
  vs.onchange=()=>{const v=vs.value;if(v.startsWith('phone:')){LV.mode='phone';LV.phoneVoice=v.slice(6);}else{LV.mode='natural';LV.voice=v.slice(8);}lsSet('gk-listen2',LV);nativeListen(TP?TP.i:0);};
  p.replaceChildren(el('span',{class:'tts-ic'},mi('sound')),el('span',{class:'tts-pos',text:status}),
    el('button',{class:'rd-btn',title:'Previous part','aria-label':'Previous part',onclick:()=>nlJump(-1)},'⏮'),
    el('button',{class:'rd-btn play',title:TP.playing?'Pause':'Play',onclick:pauseListen},TP.playing?'⏸':'▶'),
    el('button',{class:'rd-btn',title:'Next part','aria-label':'Next part',onclick:()=>nlJump(1)},'⏭'),sp,vs,el('span',{class:'tts-who muted',text:who}),
    el('button',{class:'rd-btn',title:'Stop','aria-label':'Stop',onclick:()=>stopListen()},'✕'));}

// ---------- Share to Study Hub (text, links and PDFs from other apps)
const PDFJS='vendor/ajax_libs_pdf.js_3.11.174_pdf.min.js',PDFW='vendor/ajax_libs_pdf.js_3.11.174_pdf.worker.min.js';
// Export tools come from a CDN on the web. If one failed to load (first visit offline, flaky network), try again on demand.
var LIBS={XLSX:'vendor/ajax_libs_xlsx_0.18.5_xlsx.full.min.js',JSZip:'vendor/ajax_libs_jszip_3.10.1_jszip.min.js',jspdf:['vendor/ajax_libs_jspdf_2.5.1_jspdf.umd.min.js','vendor/ajax_libs_jspdf-autotable_3.8.2_jspdf.plugin.autotable.min.js']},LIBP={};
function needLib(name,quiet){if(window[name])return Promise.resolve(true);
  /* loaded the first time an export is asked for, one file after another; a second tap waits for the same load */
  if(LIBP[name])return LIBP[name];
  var load=[].concat(LIBS[name]).reduce((q,u)=>q.then(()=>loadScript(u+(u.indexOf('http')===0?'?retry='+Date.now():''))),Promise.resolve());
  return LIBP[name]=Promise.race([load,new Promise((r,j)=>setTimeout(j,15000))]).then(()=>!!window[name],()=>false).then(ok=>{delete LIBP[name];return ok;}).then(ok=>{if(!ok&&!quiet)tell('Couldn’t make the file','The Excel tool didn’t load. Check your internet connection and try again.');return ok;});}
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('load'));document.head.append(s);});}
async function pdfText(b64){if(!window.pdfjsLib)await loadScript(PDFJS);window.pdfjsLib.GlobalWorkerOptions.workerSrc=PDFW;
  const bin=atob(b64);const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const doc=await window.pdfjsLib.getDocument({data:bytes}).promise;const out=[];let len=0,cut=false;
  for(let i=1;i<=doc.numPages;i++){const pg=await doc.getPage(i);const tc=await pg.getTextContent();
    const s=tc.items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join('').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').replace(/[ \t]{2,}/g,' ').trim();
    if(s){out.push(s);len+=s.length;}if(len>40000){cut=i<doc.numPages;break;}}
  return{text:out.join('\n\n'),pages:doc.numPages,cut};}
function b64Text(b64){const bin=atob(b64);const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);return new TextDecoder().decode(bytes);}
function chapterSelect(def){const sel=el('select',{class:'field','aria-label':'Chapter'});const docs=[...new Set(TOPICS.map(t=>t.doc||'Chapters'))];
  docs.forEach(d=>{const g=el('optgroup',{label:d});TOPICS.filter(t=>(t.doc||'Chapters')===d).forEach(t=>g.append(el('option',{value:t.id},t.title.replace(/^FINALE:\s*/,''))));sel.append(g);});
  sel.value=TOPICS.some(t=>t.id===def)?def:TOPICS[0].id;return sel;}
async function takeShare(){const S=SN();if(!S||!S.takeShare)return;try{const d=await S.takeShare();if(d&&(d.text||d.file))handleShare(d);}catch(e){}}
async function handleShare(d){if(LOCK.locked){LOCK.after=()=>handleShare(d);return;}
  const parts=[];if(d.subject&&!(d.text||'').includes(d.subject))parts.push(d.subject);if(d.text)parts.push(d.text);
  const ta=el('textarea',{class:'field share-ta',rows:'9','aria-label':'Text to add'});ta.value=parts.join('\n').trim();
  const info=el('p',{class:'hint share-info'});let src='';const f=d.file;
  if(f){src=f.name||'';
    if(f.error==='too-large')info.textContent=`“${f.name}” is too large to add (over 25 MB).`;
    else if(f.error)info.textContent=`Couldn’t open “${f.name||'the file'}”.`;
    else if(/pdf/i.test(f.mime||'')||/\.pdf$/i.test(f.name||'')){info.textContent=`Reading “${f.name||'PDF'}”…`;
      pdfText(f.data).then(r=>{ta.value=(ta.value?ta.value+'\n\n':'')+r.text;info.textContent=r.text?`${f.name||'PDF'} · ${r.pages} page${r.pages>1?'s':''}${r.cut?' · first part only (long PDF)':''}. You can edit the text below.`:`No text found in “${f.name}”. It may be a scanned image.`;})
        .catch(()=>{info.textContent='Couldn’t read text from this PDF.';});}
    else if(/^text\//i.test(f.mime||'')){try{ta.value=(ta.value?ta.value+'\n\n':'')+b64Text(f.data);}catch(e){}}
    else info.textContent=`“${f.name||'This file'}” can’t be added. Study Hub takes text, links and PDFs.`;}
  const sel=chapterSelect(lsGet('gk-share-last','')||current||'');
  const v=await modal({title:'Add to Study Hub',body:el('div',{class:'share-body'},el('label',{text:'Chapter'}),sel,info,el('label',{text:'Text for My notes'}),ta),buttons:[{label:'Cancel',value:null},{label:'Add to My notes',value:'add',primary:true}]});
  if(v!=='add')return;const text=ta.value.trim();if(!text){toast('Nothing to add');return;}const id=sel.value;lsSet('gk-share-last',id);
  const rec=noteRec(id);const stamp=new Date().toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  rec.mine=((rec.mine||'')+`\n\n— Shared ${stamp}${src?' · '+src:''}\n${text}`).trim();persistNote(id,true);
  go(id,'notes');setTimeout(()=>{const m=document.querySelector('.mine');if(m){const t=m.querySelector('textarea');if(t)t.value=rec.mine;m.scrollIntoView({block:'center',behavior:'smooth'});}},500);toast('Added to My notes');}

// ---------- Fingerprint lock
var LOCK={on:!!lsGet('gk-lock',false),locked:false,bg:0,busy:false,after:null};
function BIO(){return CP('BiometricAuthNative');}
async function bioState(){const B=BIO();if(!B)return{ok:false,why:'Fingerprint lock needs the latest Android app.'};
  try{const r=await B.checkBiometry();if(r&&(r.isAvailable||r.deviceIsSecure))return{ok:true,r};return{ok:false,why:'Set up a fingerprint, face unlock or screen lock on your phone first.'};}catch(e){return{ok:false,why:'Fingerprint isn’t available on this phone.'};}}
async function bioAuth(reason){const B=BIO();if(!B)return true;LOCK.busy=true;
  try{await B.internalAuthenticate({reason,androidTitle:reason,androidSubtitle:'Use your fingerprint, face or phone PIN',allowDeviceCredential:true,androidConfirmationRequired:false,cancelTitle:'Cancel'});return true;}
  catch(e){return false;}finally{setTimeout(()=>{LOCK.busy=false;},800);}}
function lockScreen(){LOCK.locked=true;if(document.getElementById('appLock'))return;document.documentElement.classList.add('app-locked');
  document.body.append(el('div',{id:'appLock',class:'app-lock',role:'dialog','aria-label':'Study Hub is locked'},el('div',{class:'al-box'},Object.assign(el('div',{class:'al-logo'}),{innerHTML:document.querySelector('.logo i').innerHTML}),el('h2',{text:'Study Hub is locked'}),
    el('p',{class:'muted',text:'Use your fingerprint, face or phone PIN to open.'}),el('button',{class:'btn primary',onclick:()=>unlock()},'Unlock'))));}
async function unlock(){if(LOCK.busy)return;if(await bioAuth('Unlock Study Hub'))unlocked();}
function unlocked(){LOCK.locked=false;LOCK.bg=0;const o=document.getElementById('appLock');if(o)o.remove();document.documentElement.classList.remove('app-locked');const f=LOCK.after;LOCK.after=null;if(f)setTimeout(f,50);}
async function setLock(on,sw){if(on){const st=await bioState();if(!st.ok){if(sw)sw.checked=false;tell('Can’t turn on the lock',st.why);return;}
    if(!(await bioAuth('Turn on fingerprint lock'))){if(sw)sw.checked=false;return;}}
  LOCK.on=on;lsSet('gk-lock',on);toast(on?'Fingerprint lock on':'Fingerprint lock off');}

// ---------- Android rows in Modules
// ---------- Start-up in the Android app
function androidInit(){netMark();if(!isNative())return;
  if(LOCK.on&&BIO()&&!REALM.soft){lockScreen();setTimeout(unlock,350);}
  const A=CP('App');
  if(A&&A.addListener){try{A.addListener('appUrlOpen',e=>setTimeout(()=>routeUrl(e&&e.url),60));}catch(e){}
    try{A.addListener('appStateChange',s=>{if(!s)return;if(!s.isActive){if(!LOCK.busy)LOCK.bg=Date.now();return;}
      if(LOCK.on&&LOCK.bg&&!LOCK.busy&&Date.now()-LOCK.bg>60e3){lockScreen();unlock();}LOCK.bg=0;pushWidget();checkUpdate();});}catch(e){}}
  const S=SN();if(S&&S.addListener){listenEvents();try{S.addListener('share',()=>takeShare());}catch(e){}}
  pushWidget();setTimeout(()=>{takeShare();checkUpdate();},1500);}
androidInit();

// ---------- Android status bar follows the app's top bar colour
function toHex(c){c=String(c||'').trim();if(/^#[0-9a-f]{6}$/i.test(c))return c.toUpperCase();if(/^#[0-9a-f]{3}$/i.test(c))return ('#'+c.slice(1).split('').map(x=>x+x).join('')).toUpperCase();
  const m=c.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);if(!m)return null;return '#'+[m[1],m[2],m[3]].map(x=>(+x).toString(16).padStart(2,'0')).join('').toUpperCase();}
function nativeStatusBar(c){if(!isNative())return;const SB=CP('StatusBar');const hex=toHex(c);if(!SB||!hex)return;
  const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);const dark=(0.299*r+0.587*g+0.114*b)<140;
  try{SB.setOverlaysWebView&&SB.setOverlaysWebView({overlay:false}).catch(()=>{});SB.setBackgroundColor({color:hex}).catch(()=>{});SB.setStyle({style:dark?'DARK':'LIGHT'}).catch(()=>{});}catch(e){}}
if(isNative())setTimeout(()=>{try{syncThemeColor();}catch(e){}},300);

// ---------- Search inside the chapter (always-visible bar)
function chapterSearch(){const inp=el('input',{class:'field cs-in',type:'search',placeholder:'Search this chapter…','aria-label':'Search this chapter',enterkeyhint:'search'});
  const n=el('span',{class:'cs-n'});const prev=el('button',{class:'btn sm ghost',title:'Previous match','aria-label':'Previous match',onclick:()=>nsGo((NSQ?NSQ.i:0)-1)},'‹');
  const next=el('button',{class:'btn sm ghost',title:'Next match','aria-label':'Next match',onclick:()=>nsGo((NSQ?NSQ.i:0)+1)},'›');
  const clear=el('button',{class:'btn sm ghost cs-x',title:'Clear','aria-label':'Clear search',onclick:()=>{const e=!inp.value;inp.value='';run();if(e){inp.blur();box.parentNode.classList.remove('find');}else inp.focus();}},'✕');
  const box=el('div',{class:'csearch',id:'chSearch',role:'search'},mi('search',19),inp,n,prev,next,clear);
  const run=()=>{const q=inp.value.trim();if(q.length<2){if(NSQ)nsClose();box.classList.remove('active');n.textContent='';return;}
    NSQ={id:current,q,hits:[],i:0,inline:true};NSQ.hits=nsApply(q);box.classList.add('active');if(NSQ.hits.length)nsGo(0);else nsBar();};
  inp.addEventListener('input',()=>{clearTimeout(inp._t);inp._t=setTimeout(run,200);});
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(NSQ&&NSQ.hits.length)nsGo(NSQ.i+(e.shiftKey?-1:1));else run();}else if(e.key==='Escape'){inp.value='';run();inp.blur();box.parentNode.classList.remove('find');}});
  if(NSQ&&NSQ.id===current&&NSQ.q){inp.value=NSQ.q;box.classList.add('active');}
  return box;}

// ---------- "Needs review" in the chapter's top-right corner
// keep the scroll-to-top button clear of the Listen player
try{new MutationObserver(()=>document.body.classList.toggle('has-tts',!!document.getElementById('ttsbar'))).observe(document.body,{childList:true});}catch(e){}

var GK={
cap:{Afghanistan:'Kabul',Bangladesh:'Dhaka',Bhutan:'Thimphu',China:'Beijing',India:'New Delhi',Indonesia:'Jakarta',Iran:'Tehran',Iraq:'Baghdad',Japan:'Tokyo',Jordan:'Amman',Kazakhstan:'Astana',Kuwait:'Kuwait City',Laos:'Vientiane',Lebanon:'Beirut',Malaysia:'Kuala Lumpur',Mongolia:'Ulaanbaatar',Myanmar:'Naypyidaw',Nepal:'Kathmandu','North Korea':'Pyongyang',Oman:'Muscat',Pakistan:'Islamabad',Philippines:'Manila',Qatar:'Doha','Saudi Arabia':'Riyadh','South Korea':'Seoul','Sri Lanka':'Sri Jayawardenepura Kotte',Syria:'Damascus',Thailand:'Bangkok','Turkey':'Ankara','United Arab Emirates':'Abu Dhabi',Uzbekistan:'Tashkent',Vietnam:'Hanoi',Yemen:'Sanaa',Cambodia:'Phnom Penh',
Austria:'Vienna',Belgium:'Brussels',Bulgaria:'Sofia',Croatia:'Zagreb',Denmark:'Copenhagen',Finland:'Helsinki',France:'Paris',Germany:'Berlin',Greece:'Athens',Hungary:'Budapest',Iceland:'Reykjavik',Ireland:'Dublin',Italy:'Rome',Netherlands:'Amsterdam',Norway:'Oslo',Poland:'Warsaw',Portugal:'Lisbon',Romania:'Bucharest',Russia:'Moscow',Serbia:'Belgrade',Spain:'Madrid',Sweden:'Stockholm',Switzerland:'Bern',Ukraine:'Kyiv','United Kingdom':'London',Belarus:'Minsk',
Algeria:'Algiers',Angola:'Luanda',Egypt:'Cairo',Ethiopia:'Addis Ababa',Ghana:'Accra',Kenya:'Nairobi',Libya:'Tripoli',Madagascar:'Antananarivo',Mali:'Bamako',Morocco:'Rabat',Mozambique:'Maputo',Namibia:'Windhoek',Nigeria:'Abuja',Rwanda:'Kigali',Senegal:'Dakar',Somalia:'Mogadishu',Sudan:'Khartoum',Tanzania:'Dodoma',Tunisia:'Tunis',Uganda:'Kampala',Zambia:'Lusaka',Zimbabwe:'Harare',
Canada:'Ottawa',Cuba:'Havana',Mexico:'Mexico City','United States of America':'Washington, D.C.',Panama:'Panama City',Guatemala:'Guatemala City',Argentina:'Buenos Aires',Bolivia:'Sucre',Brazil:'Brasília',Chile:'Santiago',Colombia:'Bogotá',Ecuador:'Quito',Paraguay:'Asunción',Peru:'Lima',Uruguay:'Montevideo',Venezuela:'Caracas',Australia:'Canberra','New Zealand':'Wellington','Papua New Guinea':'Port Moresby'},
states:[['Andhra Pradesh','Amaravati'],['Arunachal Pradesh','Itanagar'],['Assam','Dispur'],['Bihar','Patna'],['Chhattisgarh','Raipur'],['Goa','Panaji'],['Gujarat','Gandhinagar'],['Haryana','Chandigarh'],['Himachal Pradesh','Shimla'],['Jharkhand','Ranchi'],['Karnataka','Bengaluru'],['Kerala','Thiruvananthapuram'],['Madhya Pradesh','Bhopal'],['Maharashtra','Mumbai'],['Manipur','Imphal'],['Meghalaya','Shillong'],['Mizoram','Aizawl'],['Nagaland','Kohima'],['Odisha','Bhubaneswar'],['Punjab','Chandigarh'],['Rajasthan','Jaipur'],['Sikkim','Gangtok'],['Tamil Nadu','Chennai'],['Telangana','Hyderabad'],['Tripura','Agartala'],['Uttar Pradesh','Lucknow'],['Uttarakhand','Dehradun'],['West Bengal','Kolkata']],
fal:[
['“Don’t listen to his plan for the park. He is divorced.”','Ad hominem','His private life says nothing about the plan.'],
['“You want fewer cars in the centre? So you want to ban all cars!”','Straw man','The view was changed into a more extreme one.'],
['“If we allow one day of home office, soon nobody will work at all.”','Slippery slope','No reason is given why one step must lead to the last.'],
['“Millions of people use this oil, so it must cure hair loss.”','Appeal to popularity','Popular is not the same as true.'],
['“This actor recommends the medicine, so it works.”','Appeal to authority','An actor is not an expert on medicine.'],
['“You are either with us or against us.”','False choice','There are other positions between and beside the two.'],
['“This book is true because it says so itself.”','Circular reasoning','The reason only repeats the claim.'],
['“Two taxi drivers were rude, so people in this city are rude.”','Hasty generalisation','Two cases are far too few.'],
['“I carried an onion in my pocket and did not get sick. Onions prevent illness.”','Post hoc','It came first, but that does not make it the cause.'],
['“Why do you criticise our roads? What about their hospitals?”','Whataboutism','Another problem does not answer the first.'],
['“She is only a student, so her numbers about the lake must be wrong.”','Ad hominem','Check the numbers, not her status.'],
['“You say we should test the water more often? So you think everybody here is a poisoner!”','Straw man','Nobody said that.'],
['“If we give children pocket money, they will become gamblers.”','Slippery slope','The chain of steps is missing.'],
['“Everybody is buying this share, so it is safe.”','Appeal to popularity','Many people can be wrong at the same time.'],
['“A famous physicist says this diet is best.”','Appeal to authority','Expert in physics, not in nutrition.'],
['“Either we build the dam or the state stays poor forever.”','False choice','Other projects are possible too.'],
['“He is the best leader because nobody leads better.”','Circular reasoning','“Best” is explained with “best”.'],
['“My neighbour’s electric scooter broke down. Electric vehicles are useless.”','Hasty generalisation','One case is not a pattern.'],
['“The new mayor came and then it rained well. He brings luck.”','Post hoc','The weather does not follow elections.'],
['“You say I am late? You were late last month too!”','Whataboutism','That may be true, but it does not answer the point.']],
myth:[
['The Great Wall of China is easily seen from the Moon.',0,'It is long but narrow. From the Moon it cannot be seen with the naked eye.'],
['We use only 10% of our brain.',0,'Scans show activity in almost all areas during a day.'],
['Sound cannot travel through empty space.',1,'Sound needs a medium such as air, water or metal.'],
['Hindi is India’s national language.',0,'India has no national language. Hindi is the Union’s official language, with English also used.'],
['Lightning never strikes the same place twice.',0,'Tall buildings are hit many times a year.'],
['India has more people than China.',1,'According to UN estimates, since 2023.'],
['Sugar makes children hyperactive.',0,'Controlled studies did not find this effect.'],
['A day on Venus is longer than its year.',1,'It turns once in about 243 Earth days and goes round the Sun in about 225.'],
['Antibiotics help against flu.',0,'Flu is caused by a virus. Antibiotics act on bacteria.'],
['The Amazon rainforest makes 20% of the oxygen we breathe.',0,'It uses almost as much as it makes. It matters for climate, water and species.'],
['Bananas grow on trees.',0,'The banana plant is a giant herb without wood.'],
['Octopuses have three hearts.',1,'Two serve the gills, one the rest of the body.'],
['Napoleon was unusually short.',0,'He was about 1.68 to 1.70 m, average for his time. French inches were longer.'],
['Cracking your knuckles causes arthritis.',0,'Studies have not found such a link. The sound comes from gas bubbles.'],
['The Rajya Sabha can be dissolved.',0,'It is a permanent house. A third of its members leave every two years.'],
['Hot water can sometimes freeze faster than cold.',1,'Reported as the Mpemba effect. It depends on conditions, and scientists still debate it.'],
['Einstein failed mathematics at school.',0,'He was very good at it from early on.'],
['Chilli came to India from the Americas.',1,'The Portuguese brought it after 1498.'],
['Goldfish remember only for three seconds.',0,'Experiments show that they remember for months.'],
['The Sun is a star.',1,'A medium-sized one, about 4.6 billion years old.'],
['Humans come from chimpanzees.',0,'Both share an ancestor that lived about 6 to 7 million years ago.'],
['You lose most of your body heat through your head.',0,'About 7 to 10%, in line with its share of the skin.'],
['A Zero FIR can be filed at any police station.',1,'It is then passed on to the right station.'],
['Vikings wore helmets with horns.',0,'No such battle helmet has been found. The picture comes from 19th-century opera.'],
['Honey can keep for a very long time.',1,'It holds little water and is acidic, so germs hardly grow. Not suitable for babies under one year.'],
['Bats are blind.',0,'They can see, and many also use echoes.'],
['Seasons come from the Earth’s changing distance to the Sun.',0,'They come from the tilt of the Earth’s axis.'],
['Sanskrit is one of the classical languages of India.',1,'Eleven languages now have this status.'],
['Muscle turns into fat when you stop training.',0,'They are different tissues. Muscle shrinks and fat may increase.'],
['The Nile flows from south to north.',1,'It ends in the Mediterranean Sea.'],
['Your tongue has separate zones for sweet, salty and bitter.',0,'All areas can taste everything. The map came from a misread study.'],
['Moonlight is reflected sunlight.',1,'The Moon makes no light of its own.'],
['Shaving makes hair grow back thicker.',0,'The cut end only feels blunter.'],
['Ambedkar led the committee that drafted the Constitution.',1,'He was chairman of the drafting committee.'],
['Bulls get angry at the colour red.',0,'They hardly see red. The moving cloth provokes them.'],
['India’s first woman President was Pratibha Patil.',1,'She held office from 2007 to 2012.']],
ref:{
'Indian states':null,
'Capitals':null,
'Constitution':[['Art. 14','Equality before the law',''],['Art. 15','No discrimination','Religion, race, caste, sex, place of birth'],['Art. 17','End of untouchability',''],['Art. 19','Six freedoms','Speech, assembly, movement and more'],['Art. 21','Life and liberty','Includes privacy'],['Art. 21A','Education','Age 6 to 14'],['Art. 25','Freedom of religion',''],['Art. 32','Supreme Court for rights','“Heart and soul”'],['Art. 44','Uniform civil code','Directive Principle'],['Art. 51A','Fundamental Duties','Eleven'],['Art. 226','High Court for rights',''],['Art. 280','Finance Commission',''],['Art. 324','Election Commission',''],['Art. 352','National emergency',''],['Art. 356','President’s Rule',''],['Art. 368','Amending the Constitution','']],
'Firsts in India':[['President','Dr Rajendra Prasad',''],['Prime Minister','Jawaharlal Nehru',''],['Woman Prime Minister','Indira Gandhi',''],['Woman President','Pratibha Patil',''],['Tribal President','Droupadi Murmu',''],['Nobel Prize','Rabindranath Tagore',''],['Man in space','Rakesh Sharma',''],['Woman on Everest','Bachendri Pal',''],['Woman IPS officer','Kiran Bedi',''],['Individual Olympic gold','Abhinav Bindra',''],['Woman Supreme Court judge','Fathima Beevi',''],['Satellite','Aryabhata',''],['Feature film','Raja Harishchandra',''],['Woman teacher of a girls’ school','Savitribai Phule','']],
'Inventions':[['Paper','China',''],['Zero as a number','India',''],['Printing press','Gutenberg',''],['Telescope for the sky','Galileo',''],['Vaccination','Edward Jenner',''],['Telephone','Alexander Graham Bell',''],['Practical light bulb','Thomas Edison',''],['X-rays','Wilhelm Röntgen',''],['Radio','Marconi, J. C. Bose and others',''],['Aeroplane','Wright brothers',''],['Penicillin','Alexander Fleming',''],['Transistor','Bell Labs',''],['World Wide Web','Tim Berners-Lee','']],
'Numbers':[['8+ billion','People on Earth',''],['193','UN members',''],['195','Countries often counted','193 plus Vatican and Palestine'],['28 + 8','States and union territories',''],['543','Elected Lok Sabha seats',''],['245','Rajya Sabha seats',''],['22','Eighth Schedule languages',''],['8,849 m','Everest',''],['300,000 km/s','Speed of light',''],['206','Bones in an adult',''],['118','Known elements',''],['4%','RBI inflation target','2 to 6% range'],['3,682','Tigers in India','2022 estimate']],
'Helplines':[['112','Emergency',''],['108','Ambulance','Most states'],['1930','Cyber fraud',''],['181','Women',''],['1098','Children',''],['14416','Tele-MANAS','Mental health'],['15100','Legal aid',''],['1950','Voters',''],['1906','Gas leak',''],['1915','Consumers',''],['139','Railways','']]
}};
GK.ref['Indian states']=GK.states.map(s=>[s[0],s[1],'']);GK.ref['Capitals']=Object.keys(GK.cap).sort().map(c=>[c==='Turkey'?'Türkiye':c,GK.cap[c],'']);
var SOC={ref:GK.ref};

// ================= GK Play: map quiz, capitals, timeline, fallacies, myths, news diary, reference =================
var LABST=lsGet('gk-labs',{best:{},n:{},days:{},news:[]});['best','n','days'].forEach(k=>{if(!LABST[k])LABST[k]={};});if(!Array.isArray(LABST.news))LABST.news=[];
var LB={sub:null},GMAP=null;
function saveLabs(){LABST.days[pYmd(new Date())]=1;lsSet('gk-labs',LABST);ssPush('labs');}
function labPlanDone(go){const its=PITEMS.filter(i=>i.type==='lab'&&i.go===go&&!isDone(i)&&effOff(i)<=todayOff()+1).sort((a,b)=>effOff(a)-effOff(b));if(!its.length)return;PS.done[its[0].k]=new Date().toISOString();savePlan();renderNav();}
async function goLabs(sub){if(busy||!(await leaveQuiz()))return;view='labs';LB.sub=sub||null;LB.g=null;try{history.replaceState(null,'','#labs');}catch(e){}closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
function labRoute(g){goLabs(g);}
const pick=(a,n)=>shuffleA(a).slice(0,n);const cName=c=>c==='Turkey'?'Türkiye':c==='United States of America'?'United States':c;
const GAMES={map:{ic:'map',c:'acc',t:'Map quiz',d:'Which country is highlighted?'},caps:{ic:'column',c:'warn',t:'Capitals',d:'Countries and Indian states'},fal:{ic:'bulb',c:'acc',t:'Spot the fallacy',d:'Name the mistake in everyday arguments'},myth:{ic:'quest',c:'warn',t:'Fact or myth',d:'Popular claims: true or false?'}};
function renderLabs(){const s=LB.sub;const m=$('#main'),w=el('div',{class:'wrap labs'});if(s==='ref')refView(w);else if(s==='news')newsView(w);else if(GAMES[s])gameView(w,s);else labHub(w);m.replaceChildren(w);}
function gMap(){return GMAP||(GMAP=REALM.data('gkmap'));}
function mapSvg(name){const f=gMap(),c=f.find(x=>x.n===name);let[x0,y0,x1,y1]=c.b;const cx=(x0+x1)/2,cy=(y0+y1)/2;let W=Math.max((x1-x0)*2.2,48),H=Math.max((y1-y0)*2.2,34);if(W/H<1.4)W=H*1.4;else H=W/1.4;W=Math.min(W,360);H=Math.min(H,W/1.4);
  let vx=Math.max(-180,Math.min(180-W,cx-W/2)),vy=Math.max(-90,Math.min(60-H+30,cy-H/2));const NS='http://www.w3.org/2000/svg';const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox',`${vx} ${vy} ${W} ${H}`);s.setAttribute('class','gk-map');s.setAttribute('role','img');s.setAttribute('aria-label','Map with one country highlighted');
  f.forEach(x=>{const p=document.createElementNS(NS,'path');p.setAttribute('d',x.d);p.setAttribute('stroke-width',W/500);p.setAttribute('class',x.n===name?'on':'');if(x.n!==name)s.prepend(p);else s.append(p);});
  if(Math.max(x1-x0,y1-y0)<W/22){const r=document.createElementNS(NS,'circle');r.setAttribute('cx',cx);r.setAttribute('cy',cy);r.setAttribute('r',W/22);r.setAttribute('class','ring');r.setAttribute('stroke-width',W/220);s.append(r);}return s;}
const wrongOf=(all,right,n)=>pick([...new Set(all.filter(x=>x!==right))],n);
function makeQ(k){if(k==='map'){const f=gMap(),pool=Object.keys(GK.cap).filter(c=>f.some(x=>x.n===c&&(!LB.cont||x.c===LB.cont)));return pick(pool,10).map(c=>{const same=f.filter(x=>x.c===f.find(y=>y.n===c).c&&GK.cap[x.n]).map(x=>cName(x.n));let w=wrongOf(same,cName(c),3);if(w.length<3)w=[...w,...wrongOf(Object.keys(GK.cap).map(cName),cName(c),6).filter(x=>!w.includes(x))].slice(0,3);return{map:c,q:'Which country is highlighted?',o:shuffleA([cName(c),...w]),a:cName(c),why:`Capital: ${GK.cap[c]}.`};});}
  if(k==='caps'){const st=LB.capSet==='states';if(st)return pick(GK.states,10).map(s=>({q:`What is the capital of ${s[0]}?`,o:shuffleA([s[1],...wrongOf(GK.states.map(x=>x[1]),s[1],3)]),a:s[1],why:s[0]==='Punjab'||s[0]==='Haryana'?'Chandigarh is shared by Punjab and Haryana and is itself a union territory.':s[0]==='Assam'?'Dispur is part of the city of Guwahati.':''}));
    return pick(Object.keys(GK.cap),10).map(c=>({q:`What is the capital of ${cName(c)}?`,o:shuffleA([GK.cap[c],...wrongOf(Object.values(GK.cap),GK.cap[c],3)]),a:GK.cap[c],why:{Bolivia:'Sucre is the constitutional capital; the government sits in La Paz.','Sri Lanka':'Colombo is the largest city and commercial capital.',Yemen:'Because of the war the recognised government works from Aden.',Indonesia:'A new capital, Nusantara, is being built on Borneo.'}[c]||''}));}
  if(k==='fal'){const names=[...new Set(GK.fal.map(f=>f[1]))];return pick(GK.fal,8).map(f=>({q:f[0],o:shuffleA([f[1],...wrongOf(names,f[1],3)]),a:f[1],why:f[2]}));}
  return pick(GK.myth,12).map(f=>({q:f[0],o:['Fact','Myth'],a:f[1]?'Fact':'Myth',why:f[2]}));}
// ---- Reference
// ================= Backup and restore: files only, no internet =================
var BK=Object.assign({auto:true,last:0,lastAuto:0},lsGet('gk-backup',{}));
const BK_SKIP=/^(?:gk|sh)-(backup|sync-base|gemini-(key|models?)|groq-(key|models?)|tts-models|upd-(check|skip)|lock|listen-keytip)$/;
function bkKeys(){const o=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^(gk-|gq-|sh-|mcq-)/.test(k)&&!BK_SKIP.test(k))o.push(k);}return o.sort();}
function bkData(){const d={};bkKeys().forEach(k=>d[k]=localStorage.getItem(k));return{app:'GK Hub',format:1,created:new Date().toISOString(),data:d};}
function bkStats(d){const g=(k,f)=>{try{return JSON.parse(d[k]);}catch(e){return f;}};const a=[...(g('gq-attempts',[])||[]),...(g('mcq-attempts',[])||[])],n={...(g('gk-notes',{})||{}),...(g('sh-notes',{})||{})},l=g('gk-labs',{})||{},p={done:{...((g('gk-plan',{})||{}).done||{}),...((g('sh-plan',{})||{}).done||{})}};
  return[`${a.length} test result${a.length===1?'':'s'}`,`${Object.keys(n).length} chapter${Object.keys(n).length===1?'':'s'} with your notes`,`${Object.values(l.n||{}).reduce((a,b)=>a+b,0)} games`,`${Object.keys(p.done||{}).length} timetable ticks`].join(' · ');}
const b64e=u=>{let s='';const a=new Uint8Array(u);for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode.apply(null,a.subarray(i,i+8192));return btoa(s);};
const b64d=s=>{const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;};
async function bkKey(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function bkLock(o,pw){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await bkKey(pw,salt),new TextEncoder().encode(JSON.stringify(o)));return{app:'GK Hub',format:1,created:o.created,locked:true,salt:b64e(salt),iv:b64e(iv),box:b64e(ct)};}
async function bkOpen(o,pw){const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64d(o.iv)},await bkKey(pw,b64d(o.salt)),b64d(o.box));return JSON.parse(new TextDecoder().decode(pt));}
function bkName(){const d=new Date();return`StudyHub-backup-${pYmd(d)}-${String(d.getHours()).padStart(2,'0')}${String(d.getMinutes()).padStart(2,'0')}.json`;}
async function bkSave(){const p1=el('input',{class:'field',type:'password',placeholder:'Password (optional)',autocomplete:'new-password','aria-label':'Password'}),p2=el('input',{class:'field',type:'password',placeholder:'Repeat the password',autocomplete:'new-password','aria-label':'Repeat the password'});
  const v=await modal({title:'Back up now',body:el('div',null,el('p',{text:'Creates one file with your scores, notes, highlights and timetables from both Tech and GK, plus the games. AI keys and the fingerprint-lock setting are not included.'}),p1,p2,el('p',{class:'hint',text:'If you set a password, the file can only be opened with it. It cannot be recovered.'})),buttons:[{label:'Cancel',value:null},{label:'Create backup',value:true,primary:true}]});
  if(!v)return;if(p1.value!==p2.value){tell('Passwords don’t match','Type the same password twice.');return;}
  let o=bkData();try{if(p1.value)o=await bkLock(o,p1.value);}catch(e){tell('Backup not created','This device could not lock the file. Try again without a password.');return;}
  const ok=await saveBlob(bkName(),new Blob([JSON.stringify(o)],{type:'application/json'}));if(ok){BK.last=Date.now();lsSet('gk-backup',BK);toast('Backup created ✓');if(view==='backup')render();}}
function bkPick(){const f=el('input',{type:'file',style:'display:none'});f.onchange=async()=>{const x=f.files&&f.files[0];f.remove();if(x)bkRestore(await x.text().catch(()=>''));};document.body.append(f);f.click();}
async function bkRestore(txt){let o;try{o=JSON.parse(txt);}catch(e){}if(!o||o.app!=='GK Hub'||(!o.data&&!o.locked)){tell('Not a Study Hub backup','Choose a file whose name starts with StudyHub-backup, GKHub-backup or auto-backup.');return;}
  if(o.locked){const pw=el('input',{class:'field',type:'password',placeholder:'Backup password','aria-label':'Backup password'});const v=await modal({title:'This backup is locked',body:el('div',null,el('p',{text:'Enter the password you chose when you created it.'}),pw),buttons:[{label:'Cancel',value:null},{label:'Open',value:true,primary:true}]});if(!v)return;try{o=await bkOpen(o,pw.value);}catch(e){tell('Wrong password','The file could not be opened with this password. Nothing was changed.');return;}}
  const when=new Date(o.created);const v=await modal({title:'Restore this backup?',body:el('div',null,el('p',{text:'Created '+(isNaN(when)?'on an unknown date':when.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}))}),el('p',{text:bkStats(o.data)}),el('p',{class:'hint',text:'Replace: this phone will match the backup exactly. Merge: keeps what is on this phone and adds what is missing.'})),buttons:[{label:'Cancel',value:null},{label:'Merge',value:'merge'},{label:'Replace',value:'replace',primary:true}]});
  if(!v)return;const before=bkData().data;const good=k=>/^(gk-|gq-|sh-|mcq-)/.test(k)&&!BK_SKIP.test(k)&&typeof o.data[k]==='string',hasTech=Object.keys(o.data).some(k=>/^(sh-|mcq-)/.test(k));
  try{if(v==='replace'){bkKeys().filter(k=>hasTech||!/^(sh-|mcq-)/.test(k)).forEach(k=>localStorage.removeItem(k));Object.keys(o.data).filter(good).forEach(k=>localStorage.setItem(k,o.data[k]));}
    else Object.keys(o.data).filter(good).forEach(k=>{const cur=localStorage.getItem(k);localStorage.setItem(k,cur==null?o.data[k]:bkMerge(k,cur,o.data[k]));});}
  catch(e){bkKeys().forEach(k=>localStorage.removeItem(k));Object.keys(before).forEach(k=>localStorage.setItem(k,before[k]));tell('Restore failed','There was not enough space, or the file is damaged. Your data on this phone is unchanged.');return;}
  await tell('Restore complete','The app will now reload.');location.hash='#home';location.reload();}
function bkMerge(k,a,b){k=k.replace(/^sh-/,'gk-').replace(/^mcq-/,'gq-');try{const x=JSON.parse(a),y=JSON.parse(b);if(k==='gq-attempts'){const s=new Set(x.map(q=>q.ts));return JSON.stringify([...x,...y.filter(q=>!s.has(q.ts))].sort((p,q)=>p.ts-q.ts));}
    if(k==='gk-notes'){const o={...y};Object.keys(x).forEach(i=>{if(!o[i]||(x[i].updated||'')>=(o[i].updated||''))o[i]=x[i];});return JSON.stringify(o);}
    if(k==='gk-labs'){const o={...y,...x,best:{...y.best},n:{...y.n},days:{...y.days,...x.days}};for(const g in x.best||{})o.best[g]=Math.max(x.best[g],o.best[g]||0);for(const g in x.n||{})o.n[g]=Math.max(x.n[g],o.n[g]||0);const t=new Set((x.news||[]).map(q=>q.ts));o.news=[...(x.news||[]),...(y.news||[]).filter(q=>!t.has(q.ts))].sort((p,q)=>q.ts-p.ts);return JSON.stringify(o);}
    const dm=(p,q)=>{if(p&&q&&typeof p==='object'&&typeof q==='object'&&!Array.isArray(p)&&!Array.isArray(q)){const o={...q};Object.keys(p).forEach(i=>o[i]=i in q?dm(p[i],q[i]):p[i]);return o;}return p;};
    if(k==='gk-plan'){const o={...x,done:{...y.done,...x.done}};return JSON.stringify(o);}return JSON.stringify(dm(x,y));}catch(e){return a;}}
async function autoBackup(){if(!isNative()||!BK.auto||Date.now()-(BK.lastAuto||0)<20*36e5)return;const FS=CP('Filesystem');if(!FS)return;const d=bkData();if(!d.data['gq-attempts']&&!d.data['gk-notes']&&!d.data['gk-labs']&&!d.data['mcq-attempts']&&!d.data['sh-notes'])return;
  try{const p=await FS.checkPermissions();if(p&&p.publicStorage&&p.publicStorage!=='granted')return;}catch(e){}
  const data=await blobB64(new Blob([JSON.stringify(d)]));const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date().getDay()];
  for(const n of[`auto-backup-${day}.json`,`auto-backup-${pYmd(new Date())}.json`]){try{await FS.writeFile({path:'GKHub/auto/'+n,data,directory:'DOCUMENTS',recursive:true});BK.lastAuto=Date.now();lsSet('gk-backup',BK);return;}catch(e){}}}
async function goBackup(){if(busy||!(await leaveQuiz()))return;view='backup';try{history.replaceState(null,'','#backup');}catch(e){}closeMenu();renderList();renderNav();render();window.scrollTo(0,0);}
const PLINFO={'6':['6 months','2 new chapters a week, about 20 minutes a day'],'3':['3 months','4 new chapters a week, about 30 minutes a day']};
function setPlanLen(n){if(PS.len===n)return;const learned=PITEMS.filter(i=>i.type==='new'&&isDone(i)).length;PS.len=n;alignPlan(learned);}
function alignPlan(learned){PS.moves={};PS.mv={};PS.was={};PS.nos={};PS.skipd={};PS.from=pToday();PS.skip=0;PS.cv=2;buildPlan();
  if(learned){const nx=PITEMS.filter(i=>i.type==='new'&&!isDone(i)).sort((a,b)=>a.od-b.od)[0];if(nx){PS.start=pAdd(pToday(),-nx.od);PS.skip=nx.od;buildPlan();PITEMS.filter(i=>i.od<nx.od&&!isDone(i)).forEach((i,k)=>{PS.moves[i.k]=nx.od+Math.floor(k/2);});}}
  else PS.start=pToday();calMonth=null;selDay=null;openDay=null;savePlan();}
if(lsGet('gk-plan',null)&&PS.cv!==2)alignPlan(PITEMS.filter(i=>i.type==='new'&&isDone(i)).length);else PS.cv=2;
async function choosePlan(first){let v=PS.len;const box=el('div',{class:'gk-plans',role:'radiogroup','aria-label':'Length of the plan'});const draw=()=>box.replaceChildren(...['6','3'].map(n=>el('button',{type:'button',role:'radio','aria-checked':String(v===n),class:'lb-opt'+(v===n?' sel':''),onclick:()=>{v=n;draw();}},el('strong',null,PLINFO[n][0],n==='6'?mPill('Recommended','acc'):null),el('span',{text:PLINFO[n][1]}))));draw();
  const ok=await modal({cls:first?'mfirst':'',top:first?mLogo():null,title:first?'How fast do you want to learn?':'Change your timetable',body:el('div',null,el('p',{text:first?'Both plans have all 45 chapters, the most useful ones first. You can change this at any time.':'Chapters and revisions you have ticked stay ticked. The plan continues with your next new chapter today.'}),box),buttons:first?[{label:'Start my plan',value:true,primary:true}]:[{label:'Cancel',value:null},{label:'Use this plan',value:true,primary:true}]});
  if(ok){const ch=PS.len!==v;setPlanLen(v);if(ch)toast(v+'-month plan is on');}if(ok||first)savePlan();refreshPlanUI();}
if(!lsGet('gk-plan',null))setTimeout(()=>choosePlan(true),300);
function aiFlag(){try{document.documentElement.classList.toggle('no-ai',!aiReady());}catch(e){}}aiFlag();setInterval(aiFlag,1500);
setTimeout(()=>{autoBackup().catch(()=>{});},4000);

// ================= Note editor: edit any card in place, formatting bar, cards, undo =================
var ED={card:null,whole:false,body:null,id:null,range:null,ctx:null,hist:null,bar:null,t:null,keep:null};
const CARD_SEL='.short,.sec,.callout,.tbl,figure.diagram';
const CTYPE={sec:['Normal card','📄'],short:['Key points','⭐'],ex:['Example','💬'],think:['Think of it like this','💡'],rem:['Remember','📌'],table:['Table','▦'],pic:['Picture','🖼️']};
const LBL={ex:'Example',think:'Think of it like this',rem:'Remember'};
const EI={plus:'<path d="M12 5v14M5 12h14"/>',pen:'<path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5z"/><path d="M13.5 7l3.5 3.5"/>',dots:'<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
  ul:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',ol:'<path d="M10 6h10M10 12h10M10 18h10M4 4.5l1.5-.8V8M3.6 11h2.4l-2.4 3H6M3.6 17H6l-1.4 1.6c1.8.2 1.4 2.4-.8 2"/>',
  table:'<path d="M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14"/>',pic:'<path d="M4 5h16v14H4z"/><circle cx="9" cy="10" r="1.6"/><path d="M5 18l5-4 3 2 4-4 3 3"/>',flow:'<path d="M4 4h6v5H4zM14 15h6v5h-6zM7 9v8.500h7"/>',
  undo:'<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>',redo:'<path d="M16 5l4 4-4 4"/><path d="M20 9H10a5.500 5.500 0 0 0 0 11h3"/>',clear:'<path d="M6 5h12M12 5l-2 9M5 20h7M15 15l5 5M20 15l-5 5"/>',hl:'<path d="M5 15l9-10 5 4.500L10 19H5z"/><path d="M4 22h16"/>'};
const edSvg=n=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.innerHTML=EI[n];return s;};
const kidsOf=b=>[...b.children].filter(c=>!c.classList.contains('ed-ui'));
const cardOf=n=>{const b=ED.body||document.getElementById('notesBody');if(!b||!n)return null;n=n.nodeType===3?n.parentNode:n;while(n&&n.parentNode!==b)n=n.parentNode;return n&&!n.classList.contains('ed-ui')?n:null;};
const typeOf=c=>c.classList.contains('short')?'short':c.classList.contains('sec')?'sec':c.classList.contains('callout')?['think','rem','ex'].find(k=>c.classList.contains(k))||'ex':null;
const titleEl=c=>c.querySelector(':scope > .sec-h h3')||c.querySelector(':scope > h4:first-child')||c.querySelector(':scope > b:first-child');
const cardName=c=>{const h=titleEl(c);return h&&h.textContent.trim()||(c.textContent||'').trim().slice(0,40)||'Card';};
// ---- original cards, so that one can be restored
function origCards(id){const t=TOPICS.find(x=>x.id===id);if(!t)return[];const d=document.createElement('div');d.append(renderNotes(t));[...d.children].forEach((c,i)=>c.setAttribute('data-cid','o'+i));return[...d.children];}
function edSetup(body,id){ED.body=body;ED.id=id;ED.card=null;ED.whole=false;ED.keep=null;edCloseBar();document.body.classList.remove('ed-on');if(!ED.hist||ED.hist.id!==id)ED.hist=null;
  const ks=kidsOf(body),or=origCards(id);
  if(!(store.notes[id]&&store.notes[id].html))ks.forEach((c,i)=>c.setAttribute('data-cid','o'+i));
  else if(!ks.some(c=>c.hasAttribute('data-cid'))){const used=new Set();ks.forEach(c=>{const o=or.find(x=>!used.has(x)&&x.className.split(' ')[0]===c.className.split(' ')[0]&&cardName(x)===cardName(c));if(o){used.add(o);c.setAttribute('data-cid',o.getAttribute('data-cid'));if(o.classList.contains('sec-rem'))c.classList.add('sec-rem');}});}
  body.querySelectorAll('table').forEach(x=>{if(!x.querySelector(':scope > tbody,:scope > thead')){const y=el('tbody');y.append(...x.childNodes);x.append(y);}});
  body.addEventListener('beforeinput',edBefore);body.addEventListener('input',edInput);body.addEventListener('keydown',edKey);body.addEventListener('paste',edPaste);body.addEventListener('click',edClick);body.addEventListener('drop',e=>{if(ED.card||ED.whole)e.preventDefault();});
  edDecorate();}
const ui=(tag,p,...k)=>{const e=el(tag,p,...k);e.classList.add('ed-ui');e.setAttribute('contenteditable','false');return e;};
function edDecorate(){const b=ED.body;if(!b)return;b.querySelectorAll('.ed-ui').forEach(x=>x.remove());if(ED.whole)return;
  const ks=kidsOf(b);ks.forEach(c=>{if(c.matches(CARD_SEL)&&c!==ED.card){const x=ui('div',{class:'ed-tools'},el('button',{type:'button','aria-label':'Edit card: '+cardName(c),title:'Edit this card',onclick:e=>{e.stopPropagation();edStart(c);}},edSvg('pen')),el('button',{type:'button','aria-label':'More for card: '+cardName(c),title:'Move, copy, change or delete',onclick:e=>{e.stopPropagation();edMenu(c,e.currentTarget);}},edSvg('dots')));c.append(x);}
    if(c!==ks[ks.length-1])c.after(ui('div',{class:'ed-gap'},el('button',{type:'button','aria-label':'Add a card here',title:'Add a card here',onclick:()=>edAdd(c)},edSvg('plus'))));});
  const have=new Set(ks.map(c=>c.getAttribute('data-cid')));const lost=(store.notes[ED.id]||{}).html?origCards(ED.id).filter(o=>!have.has(o.getAttribute('data-cid'))):[];
  b.append(ui('div',{class:'ed-end'},el('button',{type:'button',class:'btn',onclick:()=>edAdd(kidsOf(b).pop()||null)},'＋ Add card'),lost.length?el('button',{type:'button',class:'btn ghost',onclick:()=>edLost(lost)},`Bring back ${lost.length} deleted`):null));edMarkEdited();}
function edMarkEdited(){const on=!!(store.notes[ED.id]||{}).html;document.querySelectorAll('.ed-mark').forEach(x=>x.hidden=!on);}
function edSave(){saveBody(ED.id,ED.body);edMarkEdited();}
// ---- history
const EBLK='p,li,td,th,h3,h4,pre';
const elKids=n=>[...n.children].filter(c=>!c.classList.contains('ed-ui'));
function caretPos(){const s=getSelection();if(!s.rangeCount)return null;const r=s.getRangeAt(0),c=cardOf(r.startContainer);if(!c)return null;let b=r.startContainer.nodeType===3?r.startContainer.parentNode:r.startContainer;b=b.closest(EBLK);if(!b||!c.contains(b))b=c;const q=document.createRange();q.selectNodeContents(b);q.setEnd(r.startContainer,r.startOffset);const path=[];for(let n=b;n!==c;n=n.parentNode)path.unshift(elKids(n.parentNode).indexOf(n));return{i:kidsOf(ED.body).indexOf(c),path,o:q.toString().length};}
function setCaret(c,o,path){let b=c;if(path)for(const k of path){const n=elKids(b)[k];if(!n)break;b=n;}const w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('.ed-ui,.dg-view')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});let n,last=null;while((n=w.nextNode())){last=n;if(o<=n.nodeValue.length)break;o-=n.nodeValue.length;}const r=document.createRange();if(last){r.setStart(last,Math.min(o,last.nodeValue.length));}else{r.selectNodeContents(b);}r.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(r);}
const txWalk=c=>document.createTreeWalker(c,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('.ed-ui,.dg-view')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
function posOf(c,n,o){if(n.nodeType!==3){const q=document.createRange();q.setStart(n,o);q.collapse(true);const w=txWalk(c);let s=0,t;while((t=w.nextNode())){if(q.comparePoint(t,0)>=0)break;s+=t.nodeValue.length;}return s;}const w=txWalk(c);let s=0,t;while((t=w.nextNode())){if(t===n)return s+o;s+=t.nodeValue.length;}return s;}
function ptOf(c,o,next){const w=txWalk(c);let t,last=null;while((t=w.nextNode())){last=t;if(next?o<t.nodeValue.length:o<=t.nodeValue.length)return[t,o];o-=t.nodeValue.length;}return last?[last,last.nodeValue.length]:[c,0];}
function holdSel(fn){const r=rng(),c=r&&cardOf(r.startContainer);const b=r&&up(r.startContainer,EBLK);if(!c||c!==cardOf(r.endContainer)||(r.collapsed&&(!b||!b.textContent))){fn();return;}
  const a=posOf(c,r.startContainer,r.startOffset),z=posOf(c,r.endContainer,r.endOffset),cl=r.collapsed,nx=!cl||posOf(b,r.startContainer,r.startOffset)===0;fn();if(!c.isConnected)return;const p=ptOf(c,a,nx),q=cl||a===z?p:ptOf(c,z,false);try{getSelection().setBaseAndExtent(...p,...q);}catch(e){}}
function snap(force){clearTimeout(ED.t);ED.t=null;const h=serialize(ED.body);if(!ED.hist||ED.hist.id!==ED.id)ED.hist={id:ED.id,a:[],i:-1,fresh:!(store.notes[ED.id]||{}).html};const H=ED.hist;if(H.i>=0&&H.a[H.i].h===h){edBtns();return;}H.a=H.a.slice(0,H.i+1);H.a.push({h,p:caretPos()});if(H.a.length>60)H.a.shift();H.i=H.a.length-1;edBtns();}
function edStep(d){if(ED.t)snap();const H=ED.hist;if(!H||H.id!==ED.id)return;const j=H.i+d;if(j<0||j>=H.a.length){toast(d<0?'Nothing to undo':'Nothing to redo');return;}const was=ED.card?kidsOf(ED.body).indexOf(ED.card):-1,n0=kidsOf(ED.body).length;H.i=j;const b=ED.body,y=scrollY;const st=H.a[j];
  b.replaceChildren(cleanHTML(st.h));bindNotes(b,ED.id);hydrateDiagrams(b,ED.id);ED.card=null;const ks=kidsOf(b);
  if(was>=0){const k=n0===ks.length?was:(st.p?st.p.i:-1);if(ks[k]&&ks[k].matches(CARD_SEL)){edOpen(ks[k]);edDecorate();ks[k].focus({preventScroll:true});setCaret(ks[k],st.p&&st.p.i===k?st.p.o:1e9,st.p&&st.p.i===k?st.p.path:null);}else{edStop();}}else edDecorate();
  edSave();if(j===0&&H.fresh){clearTimeout(saveTimer);delete noteRec(ED.id).html;persistNote(ED.id,true);edMarkEdited();}window.scrollTo(0,y);edBtns();}
function edSnack(msg){document.querySelectorAll('.ed-snack').forEach(x=>x.remove());const s=el('div',{class:'ed-snack',role:'status'},el('span',{text:msg}),el('button',{type:'button',onclick:()=>{s.remove();edStep(-1);}},'Undo'));document.body.append(s);setTimeout(()=>s.remove(),7000);}
function edChange(fn,msg){if(ED.card)edDone();if(typeof nsClose==='function'&&NSQ)nsClose();snap();const r=fn();edNumber();bindNotes(ED.body,ED.id);hydrateDiagrams(ED.body,ED.id);edDecorate();snap();edSave();if(msg)edSnack(msg);return r;}
function edNumber(){let n=0;ED.body.querySelectorAll(':scope > .sec > .sec-h .num').forEach(x=>{if(/^\d+$/.test(x.textContent.trim()))x.textContent=String(++n);});}
// ---- start and stop
function edOpen(c){ED.card=c;c.querySelectorAll(':scope > .ed-tools').forEach(x=>x.remove());c.contentEditable='true';c.spellcheck=false;c.classList.add('ed-card');c.querySelectorAll('.sec-h .num,figure.diagram,.cq').forEach(x=>x.setAttribute('contenteditable','false'));
  try{document.execCommand('defaultParagraphSeparator',false,'p');document.execCommand('styleWithCSS',false,false);}catch(e){}document.body.classList.add('ed-on');edBar();}
function edStart(c,o){if(ED.whole)edDone();if(ED.card===c)return;if(ED.card)edDone();closePop();hideSel();if(NSQ&&typeof nsClose==='function')nsClose();if(typeof stopListen==='function'&&typeof TP!=='undefined'&&TP)stopListen();if(!c.isConnected)return;
  snap();edOpen(c);edDecorate();if(!c.querySelector(':scope > :not(.sec-h):not(h4):not(b)')&&c.matches('.sec,.short'))c.append(el('p',null,el('br')));if(c.matches('.sec')&&c.lastElementChild.matches('.tbl,figure,.callout,.cq'))c.append(el('p',null,el('br')));c.focus({preventScroll:true});setCaret(c,o==null?1e9:o);if(o==null){const f=c.querySelector(':scope > p, :scope > ul li')||c;const p=f===c?null:f;if(p)setCaretEnd(p);}edSee();}
function setCaretEnd(n){const r=document.createRange();r.selectNodeContents(n);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);}
function edWhole(){if(ED.whole){edDone();return;}if(ED.card)edDone();hideSel();if(NSQ&&typeof nsClose==='function')nsClose();snap();ED.whole=true;edDecorate();const b=ED.body;b.contentEditable='true';b.spellcheck=false;b.querySelectorAll('.sec-h .num,figure.diagram,.cq').forEach(x=>x.setAttribute('contenteditable','false'));try{document.execCommand('defaultParagraphSeparator',false,'p');document.execCommand('styleWithCSS',false,false);}catch(e){}
  document.body.classList.add('ed-on');edBar();const y=scrollY;const c=kidsOf(b).find(x=>x.getBoundingClientRect().bottom>innerHeight*.3)||kidsOf(b)[0];b.focus({preventScroll:true});if(c)setCaretEnd(c.querySelector('p,li')||c);window.scrollTo(0,y);edEditBtn();}
function edEditBtn(){const x=document.getElementById('edAll');if(x){x.textContent=ED.whole?'Done editing':'Edit notes';x.classList.toggle('on',ED.whole);}}
function edStop(){ED.card=null;ED.whole=false;ED.range=null;ED.keep=null;edCloseBar();document.body.classList.remove('ed-on');edEditBtn();}
function edDone(){const b=ED.body;if(!b||!(ED.card||ED.whole))return;const c=ED.card;b.contentEditable='false';b.querySelectorAll('[contenteditable="true"]').forEach(x=>x.removeAttribute('contenteditable'));
  if(c){c.removeAttribute('contenteditable');c.classList.remove('ed-card');}b.querySelectorAll('p,li,h3,h4').forEach(p=>{if(p.closest('.ed-ui,.sec-h,.cq,figure'))return;if(!p.textContent.trim()&&!p.querySelector('img')&&(p.tagName!=='P'||p.parentNode.children.length>1))p.remove();});b.querySelectorAll('ul:empty,ol:empty').forEach(x=>x.remove());b.querySelectorAll('.sec-h h3').forEach(h=>{if(!h.textContent.trim())h.textContent='Untitled';});
  getSelection().removeAllRanges();if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();edStop();bindNotes(b,ED.id);snap();edDecorate();edSave();}
// ---- guards while typing
const inEd=()=>ED.card||ED.whole;
const rng=()=>{const s=getSelection();return s.rangeCount&&ED.body&&ED.body.contains(s.getRangeAt(0).commonAncestorContainer)?s.getRangeAt(0):null;};
const up=(n,sel)=>{n=n&&n.nodeType===3?n.parentNode:n;const x=n&&n.closest?n.closest(sel):null;return x&&ED.body.contains(x)?x:null;};
const isTitle=n=>up(n,'.sec-h')||(n=up(n,'h4,b'),n&&n===titleEl(cardOf(n)||n)?n:null);
function atEdge(r,node,end){const q=document.createRange();q.selectNodeContents(node);if(end)q.setStart(r.endContainer,r.endOffset);else q.setEnd(r.startContainer,r.startOffset);return!q.toString()&&!q.cloneContents().querySelector('img,figure');}
function edBefore(e){if(!inEd())return;const it=e.inputType||'';if(it==='historyUndo'){e.preventDefault();edStep(-1);return;}if(it==='historyRedo'){e.preventDefault();edStep(1);return;}
  if(/^format/.test(it)&&!ED.cmd){e.preventDefault();const m={formatBold:'bold',formatItalic:'italic',formatUnderline:'underline'}[it];if(m)edCmd(m);return;}
  if(ED.cmd)return;const r=rng();if(!r)return;
  if(!r.collapsed){const a=cardOf(r.startContainer),b=cardOf(r.endContainer);if((a!==b||isTitle(r.startContainer)!==isTitle(r.endContainer))&&e.cancelable){e.preventDefault();toast(a!==b?'Select text inside one card':'Select the title and the text separately');}return;}
  if(!/^delete/.test(it))return;const back=/Backward/.test(it),t=isTitle(r.startContainer),c=cardOf(r.startContainer);if(!c)return;
  if(t){if(atEdge(r,t.querySelector&&t.querySelector('h3')||t,!back))e.preventDefault();return;}
  if(back){const q=document.createRange();q.selectNodeContents(c);const h=c.querySelector(':scope > .sec-h')||titleEl(c);if(h)q.setStartAfter(h);q.setEnd(r.startContainer,r.startOffset);if(!q.toString()&&!q.cloneContents().querySelector('img,figure,li:not(:first-child),table')){const li=up(r.startContainer,'li');if(li){e.preventDefault();edCmd(li.parentNode.tagName==='OL'?'insertOrderedList':'insertUnorderedList');}else e.preventDefault();}}
  else if(atEdge(r,c,true))e.preventDefault();}
function edFix(c){if(!c||!c.isConnected)return;c.querySelectorAll('[style]').forEach(x=>{if(!x.closest('figure,.ed-ui')&&x!==c)x.removeAttribute('style');});c.querySelectorAll('font').forEach(unwrap);
  if(c.classList.contains('sec')){let h=c.querySelector(':scope > .sec-h');if(!h){h=el('div',{class:'sec-h'},el('h3',null,el('br')));c.prepend(h);}else if(!h.querySelector('h3'))h.append(el('h3',null,el('br')));}
  else if(c.classList.contains('short')){if(!c.querySelector('h4'))c.prepend(el('h4',{text:'Key points'}));if(!c.querySelector(':scope > :not(h4)'))c.append(el('p',null,el('br')));}
  else if(c.classList.contains('callout')&&!c.querySelector('b'))c.prepend(el('b',{text:LBL[typeOf(c)]}));}
function edInput(){if(!inEd())return;const r=rng();edFix(ED.card||(r&&cardOf(r.startContainer)));clearTimeout(ED.t);ED.t=setTimeout(()=>{if(ED.body&&ED.body.isConnected)snap();},600);edMarkEdited();}
function edKey(e){if(!inEd())return;const k=e.key.toLowerCase();if((e.ctrlKey||e.metaKey)&&!e.altKey){if(k==='z'){e.preventDefault();edStep(e.shiftKey?1:-1);return;}if(k==='y'){e.preventDefault();edStep(1);return;}if(k==='b'||k==='i'||k==='u'){e.preventDefault();edCmd({b:'bold',i:'italic',u:'underline'}[k]);return;}}
  if(e.key==='Escape'){e.preventDefault();edDone();return;}if(e.key!=='Enter'||e.isComposing)return;const r=rng();if(!r)return;const c=cardOf(r.startContainer);const t=isTitle(r.startContainer);
  if(t){e.preventDefault();const h=t.classList&&t.classList.contains('sec-h')?t:t;let n=h.nextSibling;while(n&&n.nodeType===1&&n.classList.contains('ed-ui'))n=n.nextSibling;if(c.classList.contains('callout')){if(!n){n=document.createTextNode('\u200b');c.append(n);}const q=document.createRange();q.setStart(n,0);q.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(q);}
    else{const f=n&&n.nodeType===1?n:null;let x=f&&(f.matches('p')?f:f.querySelector('li'));if(!x){x=el('p',null,el('br'));h.after(x);}const q=document.createRange();q.setStart(x,0);q.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(q);}return;}
  if(up(r.startContainer,'td,th')||(up(r.startContainer,'.callout')&&!up(r.startContainer,'li,p'))){e.preventDefault();ED.cmd=1;document.execCommand('insertLineBreak');ED.cmd=0;return;}
  const h=up(r.startContainer,'h3,h4');if(h&&r.collapsed&&atEdge(r,h,true)){e.preventDefault();const p=el('p',null,el('br'));h.after(p);setCaretEnd(p);edInput();edSave();}}
async function edPaste(e){if(!inEd())return;e.preventDefault();const d=e.clipboardData;if(!d)return;const im=[...(d.files||[])].find(f=>/^image\//.test(f.type));if(im&&!d.getData('text/plain')){keepRange();edPicture(im);return;}
  const r=rng();if(!r)return;const plainOnly=isTitle(r.startContainer)||up(r.startContainer,'td,th,.callout');const html=d.getData('text/html'),tx=d.getData('text/plain');
  if(!r.collapsed&&cardOf(r.startContainer)!==cardOf(r.endContainer)){toast('Select text inside one card');return;}
  ED.cmd=1;if(plainOnly||!html)document.execCommand(plainOnly?'insertText':'insertText',false,plainOnly?tx.replace(/\s*\n\s*/g,' '):tx);
  else{const x=document.createElement('div');x.append(cleanHTML(html.replace(/<(script|style|title|head)\b[\s\S]*?<\/\1>/gi,'')));x.querySelectorAll('figure,button,figcaption').forEach(n=>n.remove());x.querySelectorAll('div,section').forEach(n=>{if(n.querySelector('p,div,section,ul,ol,table,h3,h4'))unwrap(n);else{const p=document.createElement('p');p.append(...n.childNodes);n.replaceWith(p);}});x.querySelectorAll('*').forEach(n=>[...n.attributes].forEach(a=>{if(!['src','alt','colspan'].includes(a.name))n.removeAttribute(a.name);}));x.querySelectorAll('span,mark').forEach(unwrap);x.querySelectorAll('b').forEach(n=>{const s=document.createElement('strong');s.append(...n.childNodes);n.replaceWith(s);});x.querySelectorAll('p,li').forEach(n=>{if(!n.textContent.trim()&&!n.querySelector('img'))n.remove();});x.querySelectorAll('table').forEach(n=>{const w=el('div',{class:'tbl'});n.replaceWith(w);w.append(n);});
    document.execCommand('insertHTML',false,x.innerHTML);}ED.cmd=0;edInput();edSave();}
function edClick(e){if(!inEd())return;const im=e.target.closest('img,figure.diagram');if(im&&!e.target.closest('.dg-tools')){ED.ctx={k:'obj',n:im};edRow();ED.body.querySelectorAll('.ed-pick').forEach(x=>x.classList.remove('ed-pick'));im.classList.add('ed-pick');}else{ED.body.querySelectorAll('.ed-pick').forEach(x=>x.classList.remove('ed-pick'));if(ED.ctx&&ED.ctx.k==='obj'){ED.ctx=null;edRow();}}}
// ---- formatting commands
function keepRange(){const r=rng();if(r)ED.range=r.cloneRange();return ED.range;}
function useRange(){const r=ED.range;if(!r||!ED.body.contains(r.commonAncestorContainer))return;const h=ED.whole?ED.body:ED.card;if(h)h.focus({preventScroll:true});const s=getSelection();s.removeAllRanges();s.addRange(r);}
function edTidy(){const r=rng();const m=r&&[r.startContainer,r.startOffset,r.endContainer,r.endOffset];const c=ED.card||ED.body;let ch=false;c.querySelectorAll('b').forEach(b=>{if(b.closest('.ed-ui,figure'))return;const p=b.parentNode;if(p.classList.contains('callout')&&p.querySelector('b')===b&&b.previousSibling===null)return;const s=document.createElement('strong');s.append(...b.childNodes);b.replaceWith(s);ch=true;});
  c.querySelectorAll('span:not([class])').forEach(s=>{if(!s.closest('.ed-ui,figure,.cq')){unwrap2(s);ch=true;}});if(ch&&m&&m[0].isConnected&&m[2].isConnected){const s=getSelection();try{s.setBaseAndExtent(m[0],m[1],m[2],m[3]);}catch(e){}}}
function unwrap2(m){const p=m.parentNode;while(m.firstChild)p.insertBefore(m.firstChild,m);p.removeChild(m);}
function edAfter(){edTidy();edFix(ED.card);snap();edSave();edSync();}
function oneCard(r){if(r.collapsed||cardOf(r.startContainer)===cardOf(r.endContainer))return true;toast('Select text inside one card');return false;}
function edCmd(cmd,val){if(!rng())useRange();const r=rng();if(!r){toast('Tap in the text first');return;}if(!oneCard(r))return;
  if(isTitle(r.startContainer)){toast('This is the card title. It is already bold.');return;}
  ED.cmd=1;
  if(cmd==='block'){if(up(r.startContainer,'.callout,.tbl')){ED.cmd=0;toast('Headings work in normal cards');return;}const li=up(r.startContainer,'li');holdSel(()=>{if(li)document.execCommand(li.parentNode.tagName==='OL'?'insertOrderedList':'insertUnorderedList');unlist();document.execCommand('formatBlock',false,val);});}
  else if(/List$/.test(cmd)){if(up(r.startContainer,'.callout,.tbl')){ED.cmd=0;toast('Lists work in normal cards and key points');return;}const h=up(r.startContainer,'h3,h4');holdSel(()=>{if(h)document.execCommand('formatBlock',false,'p');document.execCommand(cmd);unlist();});}
  else if(cmd==='clear'){const ms=[...ED.body.querySelectorAll('mark:not(.anno)')].filter(m=>r.intersectsNode(m));holdSel(()=>{document.execCommand('removeFormat');ms.forEach(m=>{if(m.isConnected)unwrap2(m);});});}
  else document.execCommand(cmd,false,val);
  ED.cmd=0;edAfter();}
function unlist(){ED.body.querySelectorAll('p > ul,p > ol').forEach(x=>{const p=x.parentNode;if(p)p.replaceWith(...p.childNodes);});}
function edHl(cls){if(!rng())useRange();const r=rng();if(!r||r.collapsed){toast('Select the words to highlight first');return;}if(!oneCard(r)||isTitle(r.startContainer))return;const ms=[...ED.body.querySelectorAll('mark:not(.anno)')].filter(m=>r.intersectsNode(m));
  holdSel(()=>ms.forEach(unwrap2));if(cls!=null){const q=rng();if(q)holdSel(()=>wrapRange(q.cloneRange(),cls,null));}edAfter();}
function blockAt(){const r=ED.range&&ED.body.contains(ED.range.startContainer)?ED.range:rng();const c=(r&&cardOf(r.startContainer))||ED.card||kidsOf(ED.body)[0];if(!r)return{c,b:null};let n=r.startContainer;if(n===c)n=c.childNodes[r.startOffset-1]||null;else while(n&&n.parentNode!==c)n=n.parentNode;return{c,b:n};}
function putBlock(x){const{c,b}=blockAt();const hd=c.querySelector(':scope > .sec-h')||titleEl(c);if(c.matches('.tbl,figure'))c.after(x);else if(b&&b.nodeType===1&&b!==hd){if(b.tagName==='P'&&!b.textContent.trim()&&!b.querySelector('img'))b.replaceWith(x);else b.after(x);}else if(b===hd&&hd)hd.after(x);else c.append(x);if(x.parentNode.matches('.sec,.short')&&!x.nextElementSibling)x.after(el('p',null,el('br')));return x;}
const mkTable=(rows=3,cols=2)=>{const tb=el('table');for(let i=0;i<rows;i++)tb.append(el('tr',null,...Array.from({length:cols},(_,j)=>i?el('td',null,el('br')):el('th',{text:'Heading '+(j+1)}))));return el('div',{class:'tbl'},tb);};
function selAll(n){const r=document.createRange();r.selectNodeContents(n);const s=getSelection();s.removeAllRanges();s.addRange(r);}
function edTable(){keepRange();const x=putBlock(mkTable());selAll(x.querySelector('th'));edAfter();}
function edTbl(op){const r=rng()||ED.range;const cell=r&&up(r.startContainer,'td,th');if(!cell)return;const tr=cell.parentNode,tb=cell.closest('table'),rows=[...tb.querySelectorAll('tr')],j=[...tr.children].indexOf(cell);let to=cell;
  if(op==='row+'){const n=el('tr',null,...[...tr.children].map(()=>el('td',null,el('br'))));tr.after(n);to=n.children[j];}
  else if(op==='col+'){rows.forEach((q,i)=>{const x=el(q.children[0]&&q.children[0].tagName==='TH'?'th':'td',null,el('br'));if(q.children[j])q.children[j].after(x);else q.append(x);});to=cell.nextElementSibling;}
  else if(op==='row-'){if(rows.length<2){edTbl('del');return;}to=(tr.nextElementSibling||tr.previousElementSibling).children[j]||tb.querySelector('td,th');tr.remove();}
  else if(op==='col-'){if(tr.children.length<2){edTbl('del');return;}to=cell.nextElementSibling||cell.previousElementSibling;rows.forEach(q=>q.children[j]&&q.children[j].remove());}
  else{const w=tb.closest('.tbl')||tb,c=cardOf(w);if(w===c){toast('Use the ⋮ menu to delete this card');return;}const p=el('p',null,el('br'));w.replaceWith(p);to=p;}
  setCaretEnd(to);edAfter();}
function pickImage(){return new Promise(res=>{const f=el('input',{type:'file',accept:'image/*',style:'display:none'});f.onchange=()=>{res(f.files[0]||null);f.remove();};f.addEventListener('cancel',()=>{res(null);f.remove();});document.body.append(f);f.click();});}
async function imgP(file){const u=await new Promise(r=>{const x=new FileReader();x.onload=()=>r(x.result);x.onerror=()=>r(null);x.readAsDataURL(file);});const s=u&&await compressImg(u);if(!s){tell('Picture not added','This file could not be read as a picture.');return null;}return el('p',null,el('img',{src:s,alt:'Picture'}));}
async function edPicture(file){const id=ED.id,card=ED.card,w=ED.whole;keepRange();const f=file||await pickImage();if(!f)return;const p=await imgP(f);if(!p||ED.id!==id||!ED.body.isConnected||(ED.card!==card)||(ED.whole!==w))return;putBlock(p);const n=p.nextElementSibling;if(n&&n.matches('p'))setCaretEnd(n);edAfter();}
async function edFlow(){keepRange();const{c,b}=blockAt();ED.keep=b&&b.nodeType===1&&c.matches('.sec,.short')?b:c;await openFlowEditor(ED.id);ED.keep=null;if(inEd()){ED.body.querySelectorAll('figure.diagram').forEach(x=>x.setAttribute('contenteditable','false'));snap();}}
function edObjDel(){const n=ED.ctx&&ED.ctx.n;if(!n)return;const c=cardOf(n);if(n===c){toast('Use the ⋮ menu to delete this card');return;}const p=n.tagName==='IMG'&&n.parentNode.tagName==='P'&&!n.parentNode.textContent.trim()?n.parentNode:n;p.remove();ED.ctx=null;edAfter();edRow();}
// ---- formatting bar
function eb(label,ic,fn,x){return el('button',Object.assign({type:'button',class:'ed-b','aria-label':label,title:label,onclick:fn},x||{}),typeof ic==='string'&&EI[ic]?edSvg(ic):ic);}
function edBar(){edCloseBar();const bar=ED.bar=el('div',{class:'ed-bar',role:'toolbar','aria-label':'Formatting'});bar.addEventListener('pointerdown',e=>{keepRange();e.preventDefault();});bar.addEventListener('mousedown',e=>e.preventDefault());
  bar.append(el('div',{class:'ed-r1'},el('button',{type:'button',class:'ed-b ed-st',id:'edSt','aria-label':'Text style',onclick:()=>{ED.ctx=ED.ctx&&ED.ctx.k==='st'?null:{k:'st'};edRow();}},'Normal ▾'),eb('Bold',el('b',{text:'B'}),()=>edCmd('bold'),{'data-c':'bold'}),eb('Italic',el('i',{text:'I'}),()=>edCmd('italic'),{'data-c':'italic'}),eb('Underline',el('u',{text:'U'}),()=>edCmd('underline'),{'data-c':'underline'}),eb('Highlight colour','hl',()=>{ED.ctx=ED.ctx&&ED.ctx.k==='hl'?null:{k:'hl'};edRow();}),eb('Clear formatting','clear',()=>edCmd('clear')),el('button',{type:'button',class:'btn sm primary ed-ok',onclick:edDone},'Done')),el('div',{class:'ed-r2'}));document.body.append(bar);edRow();edPlace();edSync();}
function edCloseBar(){if(ED.bar)ED.bar.remove();ED.bar=null;ED.ctx=null;}
function edRow(){if(!ED.bar)return;const w=ED.bar.querySelector('.ed-r2'),k=ED.ctx&&ED.ctx.k;const T=(l,fn,x)=>el('button',Object.assign({type:'button',class:'ed-b ed-t',onclick:fn},x||{}),l);const back=()=>{ED.ctx=null;edRow();};
  if(k==='st')w.replaceChildren(...[['p','Normal'],['h3','Heading'],['h4','Small heading']].map(([v,l])=>T(l,()=>{edCmd('block',v);back();},{class:'ed-b ed-t s-'+v})));
  else if(k==='hl')w.replaceChildren(...[['','Yellow'],['hg','Green'],['hb','Blue'],['hp','Pink']].map(([v,l])=>el('button',{type:'button',class:'ed-b ed-sw',title:l,'aria-label':l+' highlight',onclick:()=>{edHl(v);back();}},el('mark',{class:v,text:'Aa'}))),T('None',()=>{edHl(null);back();}));
  else if(k==='tb')w.replaceChildren(T('+ Row',()=>edTbl('row+')),T('+ Column',()=>edTbl('col+')),T('− Row',()=>edTbl('row-')),T('− Column',()=>edTbl('col-')),T('Delete table',()=>edTbl('del')),eb('Undo','undo',()=>edStep(-1),{id:'edU'}),eb('Redo','redo',()=>edStep(1),{id:'edR'}));
  else if(k==='obj')w.replaceChildren(T(ED.ctx.n.tagName==='IMG'?'Remove picture':'Remove diagram',edObjDel),T('Keep',()=>{ED.ctx.n.classList.remove('ed-pick');back();}));
  else w.replaceChildren(eb('Bullet list','ul',()=>edCmd('insertUnorderedList'),{'data-c':'insertUnorderedList'}),eb('Numbered list','ol',()=>edCmd('insertOrderedList'),{'data-c':'insertOrderedList'}),eb('Insert table','table',edTable),eb('Insert picture','pic',()=>edPicture()),eb('Insert flow diagram','flow',edFlow),eb('Undo','undo',()=>edStep(-1),{id:'edU'}),eb('Redo','redo',()=>edStep(1),{id:'edR'}));edBtns();}
function edBtns(){const H=ED.hist,u=document.getElementById('edU'),r=document.getElementById('edR');if(u)u.disabled=!H||(H.i<=0&&!ED.t);if(r)r.disabled=!H||H.i>=H.a.length-1;}
function edSync(){if(!ED.bar)return;const r=rng();if(!r)return;ED.range=r.cloneRange();ED.bar.querySelectorAll('[data-c]').forEach(b=>{let on=false;try{on=document.queryCommandState(b.getAttribute('data-c'));}catch(e){}b.classList.toggle('on',on);});
  const n=r.startContainer,t=isTitle(n),h=up(n,'h3,h4');document.getElementById('edSt').textContent=(t?'Title':h?(h.tagName==='H3'?'Heading':'Small'):'Normal')+' ▾';const tb=!!up(n,'td,th'),k=ED.ctx&&ED.ctx.k;if(tb&&(!k||k==='tb')){if(k!=='tb'){ED.ctx={k:'tb'};edRow();}}else if(!tb&&k==='tb'){ED.ctx=null;edRow();}edBtns();}
document.addEventListener('selectionchange',()=>{if(ED.bar)edSync();});
function edPlace(){const b=ED.bar;if(!b)return;if(innerWidth>900){b.style.bottom='';b.classList.add('top');return;}b.classList.remove('top');const v=window.visualViewport;b.style.bottom=(v?Math.max(0,Math.round(innerHeight-v.height-v.offsetTop)):0)+'px';}
function edSee(){setTimeout(()=>{if(!ED.bar)return;const r=rng();if(!r)return;let q=r.getClientRects()[0]||(r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentNode).getBoundingClientRect();const top=innerWidth>900?170:80,bt=ED.bar.classList.contains('top')?innerHeight-20:ED.bar.getBoundingClientRect().top-10;if(q.bottom>bt)scrollBy(0,q.bottom-bt+30);else if(q.top<top)scrollBy(0,q.top-top-20);},350);}
if(window.visualViewport){REALM.on(visualViewport,'resize',()=>{edPlace();if(ED.bar)edSee();});REALM.on(visualViewport,'scroll',edPlace);}addEventListener('resize',edPlace);
// ---- cards
function mkCard(k){const num=ED.body.querySelector(':scope > .sec > .sec-h .num');const br=()=>el('p',null,el('br'));if(k==='short')return el('div',{class:'short'},el('h4',{text:'Key points'}),br());if(LBL[k])return el('div',{class:'callout '+k},el('b',{text:LBL[k]}),'\u200b');
  const s=el('section',{class:'sec'},el('div',{class:'sec-h'},num?el('span',{class:'num',text:'0'}):null,el('h3',{text:k==='table'?'New table':k==='pic'?'New picture':'New card'})));if(k==='table')s.append(mkTable());else if(k!=='pic')s.append(br());return s;}
async function edAdd(after){if(inEd())edDone();if(after&&!after.isConnected)after=null;let pick=null;const box=el('div',{class:'ed-kinds'},...Object.keys(CTYPE).map(k=>el('button',{type:'button',class:'lb-opt',onclick:e=>{pick=k;e.currentTarget.closest('.modal-bg').click();}},el('span',{'aria-hidden':'true',text:CTYPE[k][1]}),CTYPE[k][0])));
  await modal({title:'Add a card',body:box,buttons:[{label:'Cancel',value:null}]});if(!pick)return;const id=ED.id;let p=null;if(pick==='pic'){const f=await pickImage();if(!f)return;p=await imgP(f);if(!p||ED.id!==id)return;}
  const c=mkCard(pick);if(p)c.append(p);edChange(()=>{if(after)after.after(c);else ED.body.prepend(c);});c.scrollIntoView({block:'center'});edStart(c,0);const h=titleEl(c);if(c.classList.contains('sec')&&h)selAll(h);else edEndIn(c);}
function edEndIn(c){const p=c.querySelector(':scope > p');if(p){const q=document.createRange();q.setStart(p,0);q.collapse(true);const s=getSelection();s.removeAllRanges();s.addRange(q);}else setCaretEnd(c);}
function edMenu(c,btn){closePop();const ks=kidsOf(ED.body),i=ks.indexOf(c),cid=c.getAttribute('data-cid'),o=cid&&(store.notes[ED.id]||{}).html?origCards(ED.id).find(x=>x.getAttribute('data-cid')===cid):null;const same=o&&(()=>{const a=document.createElement('div');a.append(o.cloneNode(true));const b=document.createElement('div');b.append(cleanHTML(serialize(wrapOne(c))));return cardKey(a)===cardKey(b);})();
  const it=(l,fn,x)=>el('button',Object.assign({type:'button',onclick:()=>{closePop();fn();}},x||{}),l);const mv=(j)=>edChange(()=>{if(j<i)ks[j].before(c);else ks[j].after(c);},'Card moved');
  const pop=el('div',{class:'pop ed-menu',role:'menu'},it('Edit',()=>edStart(c)),it('Add a card below',()=>edAdd(c)),it('Move up',()=>{mv(i-1);c.scrollIntoView({block:'center'});},{disabled:i<1}),it('Move down',()=>{mv(i+1);c.scrollIntoView({block:'center'});},{disabled:i>=ks.length-1}),it('Duplicate',()=>edChange(()=>{const d=cleanHTML(serialize(wrapOne(c))).firstChild;d.removeAttribute('data-cid');c.after(d);},'Card duplicated')),
    typeOf(c)?it('Change type',()=>edType(c)):null,o&&!same?it('Restore original',()=>edChange(()=>c.replaceWith(o),'Original card restored')):null,it('Delete',()=>edChange(()=>c.remove(),'Card deleted'),{class:'bad'}));
  document.body.append(pop);place(pop,btn.getBoundingClientRect());const r=pop.getBoundingClientRect(),lim=innerHeight-(innerWidth>900?10:80);if(r.bottom>lim)pop.style.top=Math.max(scrollY+66,scrollY+lim-r.height)+'px';}
const wrapOne=c=>{const d=document.createElement('div');d.append(c.cloneNode(true));return d;};
const cardKey=d=>{d.querySelectorAll('.dg-view,.num,.ed-ui').forEach(x=>x.remove());d.querySelectorAll('tbody').forEach(unwrap2);d.querySelectorAll('*').forEach(x=>{[...x.attributes].forEach(a=>{if(!['class','src','data-code','data-note'].includes(a.name)||!a.value)x.removeAttribute(a.name);});});d.normalize();return d.innerHTML;};
async function edType(c){const now=typeOf(c);let pick=null;const box=el('div',{class:'ed-kinds'},...['sec','short','ex','think','rem'].map(k=>el('button',{type:'button',class:'lb-opt'+(k===now?' sel':''),onclick:e=>{pick=k;e.currentTarget.closest('.modal-bg').click();}},el('span',{'aria-hidden':'true',text:CTYPE[k][1]}),CTYPE[k][0])));await modal({title:'Change type',body:box,buttons:[{label:'Cancel',value:null}]});if(!pick||pick===now||!c.isConnected)return;
  edChange(()=>{const h=titleEl(c),t=h?h.textContent.trim():'',std=['Key points','New card','Untitled',...Object.values(LBL)].includes(t);const src=c.cloneNode(true);src.querySelectorAll('.ed-ui,.dg-tools').forEach(x=>x.remove());const sh=src.querySelector(':scope > .sec-h')||titleEl(src);if(sh)sh.remove();const n=mkCard(pick);while(n.lastChild&&(n.lastChild.nodeType===3||n.lastChild.tagName==='P'))n.lastChild.remove();const nh=titleEl(n);if(t&&!std)nh.textContent=t;else if(pick==='sec')nh.textContent=t||'Untitled';
    if(pick==='sec'||pick==='short'){let p=null;[...src.childNodes].forEach(x=>{const blk=x.nodeType===1&&x.matches('p,ul,ol,h3,h4,pre,.tbl,.callout,figure,.cq,div');if(blk){p=null;n.append(x);}else if(x.textContent.replace(/\u200b/g,'').trim()||p){if(!p){p=el('p');n.append(p);}p.append(x);}});if(!n.querySelector(':scope > :not(.sec-h):not(h4)'))n.append(el('p'));}
    else n.append(...src.childNodes);const cid=c.getAttribute('data-cid');if(cid)n.setAttribute('data-cid',cid);c.replaceWith(n);},'Type changed');}
function edLost(lost){edChange(()=>{const num=c=>+(c.getAttribute('data-cid')||'').slice(1);lost.forEach(o=>{const ks=kidsOf(ED.body).filter(c=>c.hasAttribute('data-cid'));const prev=ks.filter(c=>num(c)<num(o)).sort((a,b)=>num(b)-num(a))[0];if(prev)prev.after(o);else ED.body.prepend(o);});},'Cards brought back');}
function edFab(){return el('button',{type:'button',class:'ed-fab','aria-label':'Edit the notes here',title:'Edit the notes here',onclick:edWhole},edSvg('pen'));}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ED.body&&store.notes[ED.id]&&(inEd()||ED.t)){if(ED.body.isConnected&&(store.notes[ED.id].html||inEd()&&ED.hist&&ED.hist.a.length>1||ED.t))noteRec(ED.id).html=serialize(ED.body);store.notes[ED.id].updated=new Date().toISOString();lsSet('gk-notes',store.notes);}});
addEventListener('keydown',e=>{if(!inEd()&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!/INPUT|TEXTAREA/.test(e.target.tagName)&&view==='topic'&&tab==='notes'&&ED.hist&&ED.hist.id===current&&ED.hist.i>0&&!document.querySelector('.modal-bg')){e.preventDefault();edStep(e.shiftKey?1:-1);}});

// ================= Calm chapter page, conversation card, section list, swipe, full-screen diagrams, simple Home =================
const SAY=REALM.data('saydata');
const ttl=t=>t.title.replace(/^FINALE:\s*/,'');
// ---- order of reading: the order of the timetable, then everything else
function readOrder(){const a=PS.enabled?PITEMS.filter(i=>i.type==='new').sort((x,y)=>x.od-y.od).map(i=>i.topic).filter(id=>TOPICS.some(t=>t.id===id)):[];return[...a,...TOPICS.map(t=>t.id).filter(id=>!a.includes(id))];}
function near(id,d){const o=readOrder(),i=o.indexOf(id);return TOPICS.find(t=>t.id===o[i+d])||null;}
function learnItem(id){return PS.enabled?PITEMS.find(i=>i.type==='new'&&i.topic===id)||null:null;}
// ---- one-line plan
var PLOPEN=false;
// ---- slim bar that follows while reading
// ---- edit mode: the card tools appear only now
function modeTap(e){if(!document.body.classList.contains('ed-mode')||ED.whole||(ED.card&&ED.card.contains(e.target))||e.target.closest('button,a,input,.ed-ui,mark.anno'))return;const c=cardOf(e.target);if(!c||!c.matches(CARD_SEL)||!getSelection().isCollapsed)return;let o=null;
  try{let n,k;if(document.caretPositionFromPoint){const p=document.caretPositionFromPoint(e.clientX,e.clientY);if(p){n=p.offsetNode;k=p.offset;}}else if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(e.clientX,e.clientY);if(r){n=r.startContainer;k=r.startOffset;}}if(n&&c.contains(n)&&!(n.nodeType===3?n.parentNode:n).closest('.dg-view,.ed-ui'))o=posOf(c,n,k);}catch(err){}edStart(c,o);}
// ---- section list
// ---- say it in 30 seconds
// ---- end of the chapter
// ---- swipe between chapters
(()=>{let s=null;const m=$('#main');m.addEventListener('touchstart',e=>{s=null;if(view!=='topic'||tab!=='notes'||e.touches.length!==1||ED.card||ED.whole||document.body.classList.contains('ed-mode')||document.querySelector('.modal-bg,.pop'))return;const p=e.touches[0];if(p.clientX<28||p.clientX>innerWidth-28||e.target.closest('input,textarea,button,.csearch')||!getSelection().isCollapsed)return;
    for(let n=e.target;n&&n!==m;n=n.parentElement)if(n.scrollWidth>n.clientWidth+4&&/auto|scroll/.test(getComputedStyle(n).overflowX))return;s={x:p.clientX,y:p.clientY,t:Date.now()};},{passive:true});
  m.addEventListener('touchmove',e=>{if(e.touches.length>1)s=null;},{passive:true});
  m.addEventListener('touchend',e=>{if(!s)return;const p=e.changedTouches[0],dx=p.clientX-s.x,dy=p.clientY-s.y,dt=Date.now()-s.t;s=null;if(dt>700||Math.abs(dx)<90||Math.abs(dx)<Math.abs(dy)*2.5||!getSelection().isCollapsed)return;const n=near(current,dx<0?1:-1);if(n){go(n.id,'notes');toast(ttl(n));}},{passive:true});})();
// ---- diagrams
const narrow=()=>innerWidth<=700;
function flipDir(code){return/^\s*flowchart (LR|RL)/.test(code)?code.replace(/flowchart (LR|RL)/,'flowchart TB'):code.replace(/flowchart (TB|TD|BT)/,'flowchart LR');}
async function fitSvg(code){const vbw=s=>+(((s&&s.getAttribute('viewBox'))||'').split(/[\s,]+/)[2]||0);let s=safeSvg(await mermaidSvg(code,isDark()));if(!narrow()||!/^\s*flowchart /.test(code)||vbw(s)<=innerWidth-90)return s;
  const tight='%%{init:{"flowchart":{"rankSpacing":24,"nodeSpacing":14,"padding":7}}}%%\n';const b=safeSvg(await mermaidSvg(tight+flipDir(code),isDark()));if(b&&vbw(b)<vbw(s))s=b;return s;}
function openDiagram(v){const src=v.querySelector('svg:not(.uii)');if(!src)return;const f=v.closest('figure');const s=src.cloneNode(true);const vb=(s.getAttribute('viewBox')||'0 0 600 400').split(/[\s,]+/).map(Number);let z=1;const W=Math.min(innerWidth,1200)-24,H=innerHeight-120,fit=Math.min(W/vb[2],H/vb[3],2.2);
  const size=()=>{s.style.cssText=`max-width:none;min-width:0;display:block;margin:auto;width:${vb[2]*fit*z}px;height:${vb[3]*fit*z}px`;};size();const pan=el('div',{class:'dgf-p'});pan.append(s);
  const bg=el('div',{class:'modal-bg dgf',role:'dialog','aria-modal':'true','aria-label':'Diagram'});const close=()=>{bg.remove();removeEventListener('keydown',esc);};const esc=e=>{if(e.key==='Escape')close();};const zoom=k=>{const a=(pan.scrollLeft+pan.clientWidth/2)/pan.scrollWidth,b=(pan.scrollTop+pan.clientHeight/2)/pan.scrollHeight;z=Math.max(1,Math.min(5,z*k));size();pan.scrollLeft=a*pan.scrollWidth-pan.clientWidth/2;pan.scrollTop=b*pan.scrollHeight-pan.clientHeight/2;};
  bg.append(el('div',{class:'dgf-h'},el('strong',{text:f&&f.getAttribute('data-title')||'Diagram'}),el('button',{class:'btn sm','aria-label':'Smaller',onclick:()=>zoom(1/1.4)},'−'),el('button',{class:'btn sm','aria-label':'Larger',onclick:()=>zoom(1.4)},'＋'),el('button',{class:'btn sm primary',onclick:close},'Close')),pan);
  bg.addEventListener('click',e=>{if(e.target===bg)close();});let d0=0,z0=1;pan.addEventListener('touchstart',e=>{if(e.touches.length===2){d0=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);z0=z;}},{passive:true});pan.addEventListener('touchmove',e=>{if(e.touches.length===2&&d0){e.preventDefault();const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);zoom(Math.max(1,Math.min(5,z0*d/d0))/z);}},{passive:false});
  addEventListener('keydown',esc);document.body.append(bg);}
document.addEventListener('click',e=>{const v=e.target.closest&&e.target.closest('.dg-view');if(!v||ED.card||ED.whole||document.body.classList.contains('ed-mode')||!v.querySelector('svg')||v.closest('.dgf,.rd-body'))return;openDiagram(v);});
// ================= Modern look: line icons and shared pieces =================
const MI={"search": "<circle class=\"f\" cx=\"11\" cy=\"11\" r=\"7\"/><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M20 20l-4-4\"/>", "back": "<path d=\"M15 5l-7 7 7 7\"/>", "next": "<path d=\"M9 5l7 7-7 7\"/>", "check": "<path d=\"M5 12.5l4.5 4.5L19 7.5\"/>", "x": "<path d=\"M6 6l12 12M18 6L6 18\"/>", "star": "<path class=\"f\" d=\"M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z\"/><path d=\"M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z\"/>", "dots": "<circle cx=\"5\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/>", "sound": "<path class=\"f\" d=\"M4 10v4h4l5 4V6L8 10z\"/><path d=\"M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11\"/>", "cards": "<rect class=\"f\" x=\"4\" y=\"7\" width=\"12\" height=\"14\" rx=\"2.500\"/><rect x=\"4\" y=\"7\" width=\"12\" height=\"14\" rx=\"2.500\"/><path d=\"M8 3.500h9.500A2.500 2.500 0 0 1 20 6v11\"/>", "list": "<path d=\"M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01\"/>", "redo": "<path d=\"M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5\"/>", "globe": "<circle class=\"f\" cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18\"/>", "map": "<path class=\"f\" d=\"M9 4L3.500 6.500V20L9 17.500l6 2.500 5.500-2.500V4L15 6.500z\"/><path d=\"M9 4L3.500 6.500V20L9 17.500l6 2.500 5.500-2.500V4L15 6.500zM9 4v13.500M15 6.500V20\"/>", "bulb": "<path class=\"f\" d=\"M9 17.500a6.500 6.500 0 1 1 6 0V19H9z\"/><path d=\"M9 17.500a6.500 6.500 0 1 1 6 0V19H9zM10 22h4\"/>", "column": "<path class=\"f\" d=\"M4 9l8-5 8 5z\"/><path d=\"M4 9l8-5 8 5zM6 9v9M12 9v9M18 9v9M4 20.500h16\"/>", "flag": "<path class=\"f\" d=\"M5 5h13l-3 4 3 4H5z\"/><path d=\"M5 21V4M5 5h13l-3 4 3 4H5\"/>", "scale": "<path class=\"f\" d=\"M5 7l-2.500 6h5zM19 7l-2.500 6h5z\"/><path d=\"M12 4v16M7 20h10M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5z\"/>", "coin": "<circle class=\"f\" cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8.500 8h7M8.500 11.500h7M9 8c5 0 5 7 0 7l5 3\"/>", "flask": "<path class=\"f\" d=\"M7.700 15h8.600L19 19a1.500 1.500 0 0 1-1.500 2h-11A1.500 1.500 0 0 1 5 19z\"/><path d=\"M10 3.500h4M10.500 3.500v6L5 19a1.500 1.500 0 0 0 1.500 2h11A1.500 1.500 0 0 0 19 19l-5.500-9.500v-6M8 15h8\"/>", "heart": "<path class=\"f\" d=\"M12 20C4 14.500 3 10.500 4.500 7.500 6.500 4 10.500 5 12 8c1.500-3 5.500-4 7.500-.5C21 10.500 20 14.500 12 20z\"/><path d=\"M12 20C4 14.500 3 10.500 4.500 7.500 6.500 4 10.500 5 12 8c1.500-3 5.500-4 7.500-.5C21 10.500 20 14.500 12 20z\"/>", "chip": "<rect class=\"f\" x=\"6.500\" y=\"6.500\" width=\"11\" height=\"11\" rx=\"2\"/><rect x=\"6.500\" y=\"6.500\" width=\"11\" height=\"11\" rx=\"2\"/><path d=\"M10 3v3.500M14 3v3.500M10 17.500V21M14 17.500V21M3 10h3.500M3 14h3.500M17.500 10H21M17.500 14H21\"/>", "mask": "<path class=\"f\" d=\"M4 5c5 2 11 2 16 0v7c0 5-4 8-8 8s-8-3-8-8z\"/><path d=\"M4 5c5 2 11 2 16 0v7c0 5-4 8-8 8s-8-3-8-8zM8.500 10.500h2M13.500 10.500h2M9 14.500c2 1.500 4 1.500 6 0\"/>", "news": "<rect class=\"f\" x=\"4\" y=\"4.500\" width=\"16\" height=\"15\" rx=\"2.500\"/><rect x=\"4\" y=\"4.500\" width=\"16\" height=\"15\" rx=\"2.500\"/><path d=\"M8 9h8M8 12.500h8M8 16h4\"/>", "book": "<path class=\"f\" d=\"M6 3.500h12.500v17H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z\"/><path d=\"M6 3.500h12.500v17H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM4 18a2 2 0 0 1 2-1.500h12.500\"/>", "quest": "<circle class=\"f\" cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.700h.01\"/>", "bell": "<path class=\"f\" d=\"M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15z\"/><path d=\"M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4\"/>", "cloud": "<path class=\"f\" d=\"M7 18.500a4 4 0 0 1-.5-8 6 6 0 0 1 11.500 1.500 3.300 3.300 0 0 1-.5 6.500z\"/><path d=\"M7 18.500a4 4 0 0 1-.5-8 6 6 0 0 1 11.500 1.500 3.300 3.300 0 0 1-.5 6.500z\"/>", "file": "<path class=\"f\" d=\"M6 3.500h8l4.500 4.500v12.500H6z\"/><path d=\"M6 3.500h8l4.500 4.500v12.500H6zM14 3.500V8h4.500\"/>", "up": "<path d=\"M12 16V4M7 9l5-5 5 5M4 20h16\"/>", "down": "<path d=\"M12 4v12M7 11l5 5 5-5M4 20h16\"/>", "moon": "<path class=\"f\" d=\"M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z\"/><path d=\"M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z\"/>", "spark": "<path class=\"f\" d=\"M12 3l2 6.500L20.500 12 14 14l-2 7-2-7-6.500-2L10 9.500z\"/><path d=\"M12 3l2 6.500L20.500 12 14 14l-2 7-2-7-6.500-2L10 9.500z\"/>", "cal": "<rect class=\"f\" x=\"3.500\" y=\"5\" width=\"17\" height=\"15.500\" rx=\"3\"/><rect x=\"3.500\" y=\"5\" width=\"17\" height=\"15.500\" rx=\"3\"/><path d=\"M3.500 10h17M8 3v4M16 3v4\"/>", "mic": "<rect class=\"f\" x=\"9\" y=\"3\" width=\"6\" height=\"11\" rx=\"3\"/><rect x=\"9\" y=\"3\" width=\"6\" height=\"11\" rx=\"3\"/><path d=\"M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3\"/>", "home": "<path class=\"f\" d=\"M5.5 9.5 12 4.5l6.5 5V20h-13z\"/><path d=\"M3 11l9-7 9 7M5.500 9.500V20h13V9.500M10 20v-6h4v6\"/>", "learn": "<path class=\"f\" d=\"M12 6.500C10 5 7 4.500 3 5v13c4-.5 7 0 9 1.500 2-1.500 5-2 9-1.500V5c-4-.5-7 0-9 1.500z\"/><path d=\"M12 6.500C10 5 7 4.500 3 5v13c4-.5 7 0 9 1.500 2-1.500 5-2 9-1.500V5c-4-.5-7 0-9 1.500zM12 6.500v13\"/>", "play": "<circle class=\"f\" cx=\"12\" cy=\"12\" r=\"9\"/><path class=\"f\" d=\"M10 8.500l5.500 3.500-5.500 3.500z\"/><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M10 8.500l5.500 3.500-5.500 3.500z\"/>", "bars": "<path d=\"M4 20h16M7 16v-4M12 16V6M17 16V9\"/>", "phone": "<rect class=\"f\" x=\"6.500\" y=\"3\" width=\"11\" height=\"18\" rx=\"2.500\"/><rect x=\"6.500\" y=\"3\" width=\"11\" height=\"18\" rx=\"2.500\"/><path d=\"M11 18h2\"/>", "user": "<path class=\"f\" d=\"M4.5 20c1-4 4-6 7.5-6s6.500 2 7.500 6z\"/><circle class=\"f\" cx=\"12\" cy=\"8.500\" r=\"4\"/><circle cx=\"12\" cy=\"8.500\" r=\"4\"/><path d=\"M4.500 20c1-4 4-6 7.500-6s6.500 2 7.500 6\"/>", "trash": "<path class=\"f\" d=\"M7 7l1 13h8l1-13z\"/><path d=\"M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5\"/>", "lock": "<rect class=\"f\" x=\"5\" y=\"11\" width=\"14\" height=\"9.500\" rx=\"2.500\"/><rect x=\"5\" y=\"11\" width=\"14\" height=\"9.500\" rx=\"2.500\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/>", "type": "<path d=\"M3.500 18.500 8.500 5.500h1l5 13M5.400 14.500h7.200\"/><circle class=\"f\" cx=\"17.800\" cy=\"15.300\" r=\"3\"/><circle cx=\"17.800\" cy=\"15.300\" r=\"3\"/><path d=\"M20.800 11.800v7\"/>"};
function mi(n,s=20){const v=document.createElementNS('http://www.w3.org/2000/svg','svg');v.setAttribute('viewBox','0 0 24 24');v.setAttribute('width',s);v.setAttribute('height',s);v.setAttribute('class','mi');v.setAttribute('data-i',n);v.setAttribute('aria-hidden','true');v.innerHTML=MI[n]||'';return v;}
const put=(n,...k)=>{n.append(...k.flat().filter(x=>x!=null&&x!==false));return n;};
const mLogo=()=>{const i=el('span',{class:'mlogo','aria-hidden':'true'});i.innerHTML='<svg viewBox="0 0 72 72" width="100%" height="100%"><rect width="72" height="72" rx="19" fill="#4353FF"/><path d="M46.500 24.500c-1.700-3.700-5.500-5.700-10.400-5.700-6 0-10.300 3-10.300 7.700 0 10 21.200 4.700 21.200 15.300 0 5-4.500 8.200-10.900 8.200-5.400 0-9.500-2.300-11.200-6.500" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 58.500h32" stroke="#FFC53D" stroke-width="4.500" stroke-linecap="round"/></svg>';return i;};
const mTile=(ic,c,x)=>el('span',{class:'mtile '+(c||'acc')+(x?' '+x:''),'aria-hidden':'true'},MI[ic]?mi(ic,x?26:20):ic);
const mPill=(t,c)=>el('span',{class:'mpill '+(c||''),text:t});
const mProg=(p,lab,c)=>el('div',{class:'mprog '+(c||''),role:'progressbar','aria-label':lab||'Progress','aria-valuenow':Math.round(p)||0,'aria-valuemin':0,'aria-valuemax':100},el('i',{style:`width:${Math.max(0,Math.min(100,p||0))}%`}));
const mIb=(ic,lab,fn,c)=>el('button',{type:'button',class:'mib '+(c||''),title:lab,'aria-label':lab,onclick:fn},mi(ic,21));
const mHead=(t,r,x)=>el('div',{class:'mhead2',style:x||null},el('h2',{text:t}),r?el('span',{text:r}):null);
const mRows=(...r)=>el('div',{class:'mrows'},...r);
function mRow(o){const kids=[o.lead||null,el('span',{class:'mrow-b'},el('strong',{text:o.t}),o.s?el('span',{class:o.sc||null,text:o.s}):null),o.r!==undefined?o.r:o.on?Object.assign(mi('next',18),{}):null];const c='mrow'+(o.cls?' '+o.cls:'');
  return o.on?el('button',{type:'button',class:c,onclick:o.on},...kids):el(o.tag||'div',{class:c},...kids);}
const mGo=t=>el('span',{class:'mgo',text:t});
const mSeg=(items,on,fn,x)=>el('div',{class:'mseg '+(x||''),role:'tablist'},...items.map(([k,l])=>el('button',{type:'button',role:'tab','aria-selected':String(k===on),onclick:()=>fn(k)},l)));
function mRing(p,size,tone,sub){const r=size/2-(size>100?6:4),w=size>100?12:8,C=2*Math.PI*r,col=tone==='good'?'var(--good)':tone==='warn'?'#C77700':tone==='bad'?'var(--bad)':'var(--accent)';const b=el('div',{class:'mring',style:`width:${size}px;height:${size}px`});
  b.innerHTML=`<svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${w}"/>${p?`<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C*p/100} ${C}"/>`:''}</svg>`;b.append(el('b',{style:`font-size:${size>100?34:19}px`},p==null?'–':p+'%',sub?el('small',{text:sub}):null));return b;}
const mTone=p=>p>=70?'good':p>=50?'warn':'bad';
function mAv(){const u=typeof FB!=='undefined'&&FB.user;return el('button',{type:'button',class:'mib mav',title:'Account and settings','aria-label':'Account and settings',onclick:()=>goView('account')},u?(u.photoURL?el('img',{src:u.photoURL,alt:'',referrerpolicy:'no-referrer'}):(u.displayName||u.email||'U')[0].toUpperCase()):mi('user',21));}
function mTop(t,sub,noFind){return el('header',{class:'mtop'},el('div',null,sub?el('p',{class:'msub',text:sub}):null,el('h1',{text:t})),el('div',{class:'mtop-a'},el('span',{class:'moff'},'Offline'),noFind?null:mIb('search','Search chapters, notes and starred questions',()=>goLearn(true)),mAv()));}
function mBar(t,back,...right){return el('header',{class:'mbar'},mIb('back','Back',back),el('div',{class:'mbar-t'+(t&&t.sm?' sm':''),text:t&&t.sm||t||''}),...right);}
const mFoot=(...k)=>el('div',{class:'mfoot'},...k);
const mTyping=()=>{const a=document.activeElement;return !!(a&&a.matches&&a.matches('input,textarea,select')&&a.closest('#main'));};
const readMins=t=>Math.max(2,Math.round((PLAIN[t.id]||'').split(/\s+/).length/90));
const chDone=t=>{const i=learnItem(t.id);return i?isDone(i):practised(t);};
function toggleTheme(){$('#themeBtn').click();}
// Which screens show their own buttons at the bottom instead of the tabs (phones)
function markView(){const b=document.body;b.dataset.v=view;const own=['look','quiz','revise','account','settings','signin','import','backup','setview'].includes(view)||(view==='topic'&&tab==='notes')||(view==='labs'&&!!LB.sub);b.dataset.nav=own?'0':'1';const rb=document.getElementById('readBar');if(rb&&!(view==='topic'&&tab==='notes'))rb.remove();}
// ---------- Font and text: the font, text size and contrast of the whole app (the choices live in HUB.look)
function renderLook(){const m=$('#main'),w=el('div',{class:'wrap'}),L=HUB.look,cur=L.state(),again=()=>{const y=scrollY;render();window.scrollTo(0,y);},seg=(list,v,k)=>mSeg(list,v,x=>{L.set(k,x);again();},'lk-seg');
  put(w,mBar('Appearance',()=>goView('account')),
    mHead('Theme','','margin-top:6px'),el('div',{class:'lk-themes',role:'radiogroup','aria-label':'Theme'},...L.themes.map(([k,l])=>el('button',{type:'button',class:'lk-th','data-th':k,role:'radio','aria-checked':String(k===cur.theme),onclick:()=>{L.set('theme',k);again();}},el('span',{class:'lk-sw','aria-hidden':'true'},el('i'),el('i')),el('span',{text:l})))),cur.theme==='auto'?el('p',{class:'mnote',text:'Auto follows the light or dark setting of your phone.'}):null,
    el('section',{class:'mcard lk-prev',style:'margin-top:16px'},el('strong',{text:'A good note is short and clear'}),el('p',{text:'Read it once today and again after a week. The second reading is where most of it stays. 0123456789'}),el('span',{class:'mnote',text:L.summary()})),
    mHead('Font'),el('div',{class:'mrows lk-fonts',role:'radiogroup','aria-label':'Font'},...L.fonts.map(f=>el('button',{type:'button',class:'mrow',role:'radio','aria-checked':String(f.id===cur.font.id),onclick:()=>{L.set('font',f.id);again();}},
      el('span',{class:'lk-aa','aria-hidden':'true',style:'font-family:'+f.css,text:'Aa'}),el('span',{class:'mrow-b'},el('strong',{style:'font-family:'+f.css,text:f.name}),el('span',{text:f.kind+' · '+f.note})),f.id===cur.font.id?mi('check',20):null))),
    mHead('Text size'),mSeg(L.sizes.map(z=>[String(z),z+'%']),String(cur.size),k=>{L.set('size',+k);again();},'lk-seg'),
    mHead('Line spacing'),seg(L.spacings,cur.spacing,'spacing'),
    mHead('Line width'),seg(L.widths,cur.width,'width'),el('p',{class:'mnote',text:'Line spacing and line width change the chapter notes. Notes also have their own text size inside a chapter.'}),
    mHead('Contrast'),seg(L.contrasts,cur.contrast,'contrast'),
    el('p',{class:'mnote',text:'Kept on this device, for both tracks.'}));
  m.replaceChildren(w);}
async function goView(v){if(busy||!(await leaveQuiz()))return;view=v;try{history.replaceState(null,'','#'+v);}catch(e){}renderNav();render();window.scrollTo(0,0);}
// One step up, for the Android back button
function mUp(){if(view==='topic'){goSubject((TOPICS.find(t=>t.id===current)||TOPICS[0]).doc);return true;}if(view==='learn'&&LSUB){goLearn();return true;}if(view==='starred'||view==='labs'){goLearn();return true;}if(['look','settings','signin','import','backup','interview'].includes(view)){goView('account');return true;}if(view==='setview'){view='topic';tab='practice';render();return true;}return false;}
function openItem(it){if(it.type==='lab')labRoute(it.go);else if(it.type==='new')go(it.topic,'notes');else if(it.type==='rev')startRevision(it);else{const sc=scopeForTest(it);startMixed({ids:sc.ids,title:sc.title,item:it,back:()=>goPlan(true),backLabel:'Back to Home'});}}
function startNext(){if(typeof PS==='undefined'||!PS.enabled){goPlan();return;}const it=nextPlanItem();if(!it){toast('All done for today ✓');goHome();return;}openItem(it);}

// ---------- tabs
function renderNav(){navWrap.replaceChildren();document.body.classList.add('has-modenav');
  const tb=(ic,l,on,fn,dot,x)=>el('button',{type:'button',class:x||null,'aria-selected':String(on),onclick:()=>fn()},el('i',null,mi(ic,21),dot?el('span',{class:'mdot'}):null),el('span',{text:l}),dot?el('span',{style:'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)',text:'tasks left today'}):null);
  const acc=['look','account','settings','signin','import','backup'].includes(view);
  navWrap.append(el('div',{class:'mnav-l'},mLogo(),'Study Hub'),tb('home','Home',view==='home',goHome,!!pendLabel()),tb('learn','Learn',['learn','topic','quiz','setview','interview','revise','starred','labs'].includes(view),goLearn),
    tb('bars','Progress',view==='progress',goProgress),tb('user','Account',acc,()=>goView('account'),false,'mnav-w'));}

// ---------- Learn: subjects, search and one subject
var LSUB=null;
// ---------- Search: recent searches, and starred questions among the results
function recentQ(){const r=lsGet('hub-recent-q',[]);return Array.isArray(r)?r.filter(x=>typeof x==='string').slice(0,6):[];}
function keepSearch(q){q=(q||'').trim();if(q.length<2)return;const r=recentQ().filter(x=>x.toLowerCase()!==q.toLowerCase());r.unshift(q);lsSet('hub-recent-q',r.slice(0,6));}
function starHits(q){return Object.entries(STARS.questions).map(([k,v])=>({k,...v,t:TOPICS.find(t=>t.id===v.topic)})).filter(x=>x.t&&x.q&&((x.q.q||'')+' '+(x.q.options||[]).join(' ')+' '+(x.q.explanation||'')).toLowerCase().includes(q)).slice(0,20);}
async function openStarQ(k){STAB='q';SOPEN[k]=true;await goStarred();const c=[...document.querySelectorAll('#main [data-sq]')].find(x=>x.getAttribute('data-sq')===k);if(c)c.scrollIntoView({block:'center'});}
// ---------- Undo for a tick or a move. It takes back only what that one action changed, so anything that
// arrived from another device in the meantime stays as it is.
function planSnap(){return JSON.stringify(PS);}
function undoToast(msg,snap){document.querySelectorAll('.toast').forEach(x=>x.remove());
  const a=JSON.parse(snap),b=JSON.parse(JSON.stringify(PS)),J=JSON.stringify,isO=x=>!!x&&typeof x==='object'&&!Array.isArray(x),keys=(x,y)=>[...new Set([...Object.keys(x),...Object.keys(y)])];
  const back=()=>{keys(a,b).forEach(k=>{if(k==='updated')return;
    if(isO(a[k])||isO(b[k])){const x=a[k]||{},y=b[k]||{};if(!isO(PS[k]))PS[k]={};keys(x,y).forEach(i=>{if(J(x[i])===J(y[i])||J(PS[k][i])!==J(y[i]))return;if(i in x)PS[k][i]=x[i];else delete PS[k][i];});if(!(k in a)&&!Object.keys(PS[k]).length)delete PS[k];}
    else if(J(a[k])!==J(b[k])&&J(PS[k])===J(b[k])){if(k in a)PS[k]=a[k];else delete PS[k];}});};
  const t=el('div',{class:'toast act',role:'status'},el('span',{text:msg}),el('button',{type:'button',onclick:()=>{t.remove();try{back();}catch(e){return;}savePlan();refreshPlanUI();toast('Undone');}},'Undo'));
  document.body.append(t);setTimeout(()=>t.remove(),6500);}
// ---------- Sync status: when the last sync was, in plain words, and what being offline means
function syncedNow(){const d=new Date();try{lsSet('hub-synced-'+REALM.space,{u:FB.user?FB.user.uid:'',at:+d});}catch(e){}return d;}
function agoText(ts){const s=Math.max(0,(Date.now()-ts)/1000),m=Math.floor(s/60),h=Math.floor(m/60),d=new Date(ts);
  if(s<50)return'just now';if(m<60)return m<=1?'a minute ago':m+' minutes ago';if(h<24)return h===1?'an hour ago':h+' hours ago';
  const y=new Date(Date.now());y.setDate(y.getDate()-1);const tm=d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
  return d.toDateString()===y.toDateString()?'yesterday at '+tm:'on '+d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' at '+tm;}
function syncLine(){if(FB.syncing)return'Syncing…';let ts=FB.synced?+FB.synced:0;if(!ts){const k=lsGet('hub-synced-'+REALM.space,null);if(k&&FB.user&&k.u===FB.user.uid)ts=+k.at||0;}
  if(!navigator.onLine)return'Offline. '+(ts?'Last synced '+agoText(ts)+'. ':'')+'Changes are kept on this device and sync when you are back online.';
  return ts?'Last synced '+agoText(ts):'Not synced yet';}
var SYT=0;function syncTick(){const put=()=>{const e=document.getElementById('syncLine');if(e)e.textContent=syncLine();return e;};clearInterval(SYT);SYT=setInterval(()=>{if(!put())clearInterval(SYT);},15000);}
['online','offline'].forEach(n=>addEventListener(n,()=>{if(view==='account'&&document.getElementById('syncLine')){const y=scrollY;render();window.scrollTo(0,y);}}));
async function goLearn(find){if(busy||!(await leaveQuiz()))return;view='learn';LSUB=null;query='';filterDoc='';$('#search').value='';try{history.replaceState(null,'','#learn');}catch(e){}renderNav();render();window.scrollTo(0,0);if(find===true){const i=document.getElementById('mFind');if(i)i.focus();}}
async function goSubject(name){if(busy||!(await leaveQuiz()))return;view='learn';LSUB=name;try{history.replaceState(null,'','#learn');}catch(e){}renderNav();render();window.scrollTo(0,0);}
const SIC={'How to Think':'bulb','World Geography':'globe','Indian History':'column','World History':'flag','Constitution & Government':'scale','Economy & Money':'coin','Science in Daily Life':'flask','Health, Mind & Environment':'heart','Technology & Modern World':'chip','Culture & World Affairs':'mask'};
function renderLearn(){if(LSUB&&DOCS.some(d=>d.name===LSUB)&&TOPICS.some(t=>t.doc===LSUB))return renderSubject();
  const m=$('#main'),w=el('div',{class:'wrap wide'});const box=el('div');
  const inp=el('input',{type:'search',id:'mFind',placeholder:'Search notes and starred questions','aria-label':'Search chapters, notes and starred questions',enterkeyhint:'search'});inp.value=query;
  const chips=el('div',{class:'mchips'});let ff=false;
  const fill=()=>{const q=query.trim().toLowerCase(),weak=TOPICS.filter(isWeak),star=TOPICS.filter(t=>isStarT(t.id));
    const rq=ff&&!q&&!filterDoc?recentQ():[];
    if(rq.length)chips.replaceChildren(el('span',{class:'rc-l',text:'Recent'}),...rq.map(r=>el('button',{type:'button',class:'chip rc',onclick:()=>{query=r;inp.value=r;$('#search').value=r;fill();}},r)),el('button',{type:'button',class:'chip rc-x',onclick:()=>{lsSet('hub-recent-q',[]);fill();}},'Clear'));
    else chips.replaceChildren(...[['','All'],['__weak',`Needs review (${weak.length})`],['__star',`Starred (${star.length+Object.keys(STARS.questions).length})`],['__daily','Daily life'],['__talk','Good for conversation']].map(([k,l])=>el('button',{type:'button',class:'chip'+(filterDoc===k?' on':''),'aria-pressed':String(filterDoc===k),onclick:()=>{if(k==='__star'){goStarred();return;}filterDoc=k;fill();}},l)));
    if(!q&&!filterDoc){const all=TOPICS.filter(chDone).length;
      box.replaceChildren(mHead('Subjects',`${all} of ${TOPICS.length} learned`,'margin-top:0'),el('div',{class:'msubj'},...DOCS.map(d=>{const ts=TOPICS.filter(t=>t.doc===d.name);if(!ts.length)return null;const n=ts.filter(chDone).length;
        return el('button',{type:'button',class:n===ts.length?'full':null,onclick:()=>goSubject(d.name)},el('span',{class:'a'},mi(SIC[d.name]||'book',21),d.name),el('span',{class:'b'},mProg(n/ts.length*100,d.name,n===ts.length?'good':''),`${n} of ${ts.length}`));})),
        mRows(mRow({lead:mTile('up','mute'),t:'Import a Word file',s:'Add your own chapters',on:goImport})));return;}
    const src=filterDoc==='__weak'?weak:filterDoc==='__star'?star:filterDoc==='__daily'?TOPICS.filter(t=>t.tier==='daily'):filterDoc==='__talk'?TOPICS.filter(t=>t.tier==='talk'):TOPICS;const hit=src.filter(t=>matches(t,q));
    box.replaceChildren(mHead(`${hit.length} chapter${hit.length===1?'':'s'}`,'','margin-top:0'),hit.length?el('div',{class:'mrows mres'},...hit.map(t=>itemFor(t,q))):el('div',{class:'mcard'},el('p',{class:'mlead',style:'margin:0',text:q?'No chapters or notes match your search. Try a shorter word.':filterDoc==='__weak'?'Nothing to review. Your latest scores are all 70% or higher.':'Nothing here yet. Tap the star on a chapter to keep it here.'})));
    if(q.length>=2&&!filterDoc){const sq=starHits(q);if(sq.length){if(!hit.length)box.replaceChildren();box.append(mHead(`${sq.length} starred question${sq.length===1?'':'s'}`,'',hit.length?'':'margin-top:0'),el('div',{class:'mrows sq-res'},...sq.map(x=>mRow({lead:el('span',{style:'color:#C98200'},Object.assign(mi('star',22),{style:'fill:#F2B23A'})),t:x.q.q,s:ttl(x.t),on:()=>openStarQ(x.k)}))));}}};
  inp.addEventListener('input',()=>{query=inp.value;$('#search').value=query;fill();});
  let pd=false,pend=false;const calm=()=>{if(pd){pend=true;return;}pend=false;ff=false;if(document.body.contains(chips)&&chips.querySelector('.rc-l'))fill();};
  inp.addEventListener('focus',()=>{ff=true;fill();});inp.addEventListener('blur',()=>{setTimeout(calm,220);});
  w.addEventListener('pointerdown',()=>{pd=true;},true);['pointerup','pointercancel'].forEach(n=>w.addEventListener(n,()=>{pd=false;if(pend)setTimeout(calm,90);},true));
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){keepSearch(query);inp.blur();}});w.addEventListener('click',e=>{if(e.target.closest('.mres,.sq-res,.hub-also'))keepSearch(query);},true);
  put(w,learnTop(),el('label',{class:'msearch'},mi('search'),inp),chips,box);fill();m.replaceChildren(w);}
function renderSubject(){const m=$('#main'),w=el('div',{class:'wrap'}),ts=TOPICS.filter(t=>t.doc===LSUB),n=ts.filter(chDone).length;const td=PS.enabled?itemsOn(Math.max(todayOff(),0)):[];
  const got=ts.filter(t=>chDone(t)||practised(t));
  put(w,mBar('',()=>goLearn()),el('div',{class:'mshead'},mTile(SIC[LSUB]||'book','acc','lg'),el('div',null,el('h1',{class:'mh1',text:LSUB}),el('p',{class:'mlead',style:'margin:0',text:`${n} of ${ts.length} chapters learned`}))),el('div',{style:'margin-bottom:14px'},mProg(n/ts.length*100,'Chapters learned',n===ts.length?'good':'')),
    mRows(...ts.map((t,i)=>{const d=chDone(t),b=bestOf(t),wk=isWeak(t),rv=td.find(x=>x.type==='rev'&&x.topic===t.id&&!isDone(x)),nw=td.some(x=>x.type==='new'&&x.topic===t.id&&!isDone(x));
      return mRow({lead:d?mTile('check',wk?'bad':'good'):mTile(String(i+1),nw?'acc':'mute'),t:ttl(t),s:wk?`Needs review · latest score below 70%`:rv?'Learned · revision due today':d?'Learned'+(b!=null?` · best score ${b}%`:''):nw?`Today’s chapter · ${readMins(t)} min read`:b!=null?`Best score ${b}%`:`${readMins(t)} min read`,sc:wk?'bad':null,on:()=>go(t.id,'notes')});})));
  if(got.length)put(w,el('button',{type:'button',class:'btn soft wide',onclick:()=>startMixed({ids:got.map(t=>t.id),title:LSUB,back:()=>goSubject(LSUB),backLabel:'Back to subject'})},'Mixed test on this subject'));
  m.replaceChildren(w);}

// ---------- Chapter
function chTabs(){return mSeg([['notes','Notes'],['practice','Practice']],tab,k=>{tab=k;render();renderNav();window.scrollTo(0,0);},'chtabs');}
function header(t){const ts=TOPICS.filter(x=>x.doc===t.doc),i=ts.findIndex(x=>x.id===t.id);
  return [mBar({sm:`${t.doc} · ${i+1} of ${ts.length}`},()=>goSubject(t.doc),starBtn(isStarT(t.id),()=>{toggleStarT(t.id);return isStarT(t.id);},'Star this chapter'),mIb('dots','More',e=>chapterMenu(t,e.currentTarget))),
    el('div',{class:'mhead',style:'margin-bottom:14px'},el('h1',{text:ttl(t)}),el('div',{style:'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px'},el('span',{class:'mnote',style:'margin:0',text:`About ${readMins(t)} min read`+(t.custom?' · imported':'')}),reviewBadge(t))),chTabs()];}
function reviewBadge(t){if(!isWeak(t))return null;return el('button',{type:'button',class:'mpill bad',onclick:()=>{tab='practice';render();window.scrollTo(0,0);}},'Needs review');}
function chapterBar(t){return el('div',{class:'cbar',id:'cbar'},el('div',{class:'cb-r'},el('button',{class:'cb-b',type:'button',onclick:startListen},mi('sound'),'Listen'),el('button',{class:'cb-b',type:'button',onclick:openSections},mi('list'),'Sections'),
    el('span',{class:'saved',id:'saveState'}),el('button',{class:'btn sm cb-ed',id:'edMode',type:'button','aria-pressed':'false',onclick:()=>modeEdit()},'✓ Done')),chapterSearch());}
function chapterMenu(t,btn){if(document.querySelector('.ch-menu')){closePop();return;}closePop();const it=(l,fn,x)=>el('button',Object.assign({type:'button',onclick:()=>{closePop();fn();}},x||{}),l);const ed=!!(store.notes[t.id]||{}).html,n=tab==='notes';
  const pop=el('div',{class:'pop ed-menu ch-menu',role:'menu'},n?it('Search this chapter',()=>openFind()):null,n?it('Edit cards',()=>modeEdit(true)):null,n?it('Edit the whole chapter',()=>{modeEdit(true);edWhole();}):null,n?it('Add a flow diagram',()=>openFlowEditor(t.id)):null,n?it('Text size',()=>openTextSize(btn)):null,n?it('Focus mode',toggleFocus):null,it(isStarT(t.id)?'Remove star':'Star this chapter',()=>{toggleStarT(t.id);render();}),aiReady()?it('Ask AI',()=>openAI('',t.id)):null,
    t.custom?it('Manage this chapter',()=>manageCustom(t)):null,
    n&&ed?it('Reset to original notes',async()=>{if(await ask('Reset to original notes?','Your edits, added cards, highlights, notes and added flows for this chapter will be removed. Your “My notes” box is kept.','Reset')){delete noteRec(t.id).html;ED.hist=null;persistNote(t.id,true);render();}},{class:'bad'}):null);
  document.body.append(pop);place(pop,btn.getBoundingClientRect());}
function modeEdit(on){const want=on===undefined?!document.body.classList.contains('ed-mode'):on;if(!want&&(ED.card||ED.whole))edDone();document.body.classList.toggle('ed-mode',want);const b=document.getElementById('edMode');if(b)b.setAttribute('aria-pressed',String(want));
  if(want&&!lsGet('gk-edtip',0)){lsSet('gk-edtip',1);toast('Tap a card to edit it');}}
const secTop=n=>window.scrollTo({top:Math.max(0,n.getBoundingClientRect().top+scrollY-14),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
function secList(){const b=document.getElementById('notesBody'),out=[];if(!b)return out;kidsOf(b).forEach(c=>{const h=titleEl(c);if(c.matches('.sec,.short')&&h){const nm=c.querySelector('.sec-h .num');out.push([h.textContent.trim(),c.matches('.short')?'★':nm&&nm.textContent.trim()||'•',c]);}});
  const s=document.getElementById('sayCard');if(s)out.push(['Say it in 30 seconds','•',s]);const e=document.getElementById('chEnd');if(e)out.push(['Finish and next chapter','→',e]);return out;}
function openSections(){const list=el('div',{class:'secl'});secList().forEach(([l,n,node])=>list.append(el('button',{type:'button',onclick:()=>{const bg=document.querySelector('.modal-bg');if(bg)bg.click();secTop(node);}},el('i',{text:n}),el('span',{text:l}))));modal({title:'Sections',body:list,buttons:[{label:'Close',value:null}]});}
function chapterSide(t){const it=learnItem(t.id),dn=it&&isDone(it);const s=el('aside',{class:'ch-side','aria-label':'Chapter tools'});
  if(it)s.append(el('button',{type:'button',class:'btn '+(dn?'soft':'primary'),onclick:()=>markLearned(it)},dn?'✓ Done':'Mark as done'));
  s.append(el('button',{type:'button',class:'btn',onclick:startListen},mi('sound'),'Listen'));const l=secList();
  if(l.length)s.append(el('div',{class:'mcard'},el('strong',{text:'On this page'}),...l.map(([x,,n])=>el('button',{type:'button',class:'toc',onclick:()=>secTop(n)},x))));return s;}
function markLearned(it){const y=scrollY,was=isDone(it);toggleDone(it,!was);window.scrollTo(0,y);if(!was){try{buzz(true);}catch(e){}}toast(was?'Marked as not done':'Chapter done ✓');}
let sayT=null;
function sayTimer(btn,out,idle){return()=>{if(sayT){clearInterval(sayT);sayT=null;out.textContent=idle;return;}let k=30;out.textContent=k+' s';sayT=setInterval(()=>{k--;if(!btn.isConnected||k<0){clearInterval(sayT);sayT=null;if(btn.isConnected){out.textContent='Well done!';try{buzz(true);}catch(e){}}return;}out.textContent=k+' s';},1000);};}
function micBox(){const out=el('b',{text:'30 seconds'});const b=el('button',{type:'button','aria-label':'Start or stop 30 seconds'},mi('mic',30));b.onclick=sayTimer(b,out,'30 seconds');return el('div',{class:'mic'},b,out,el('span',{text:'Say it aloud in your own words. Nothing is recorded.'}));}
function sayCard(id){const s=SAY[id];if(!s)return null;const row=(l,x)=>el('p',null,el('b',{text:l}),el('span',{text:x}));const out=el('span',{text:'Start 30 seconds'});const b=el('button',{type:'button',class:'btn sm'},mi('mic',18),out);b.onclick=sayTimer(b,out,'Start 30 seconds');
  return el('section',{class:'say',id:'sayCard'},el('h3',null,mi('mic'),'Say it in 30 seconds'),row('Main idea',s[0]),row('Example',s[1]),row('Ask',s[2]),el('div',{class:'say-a'},b));}
function chapterEnd(t){const it=learnItem(t.id),nx=near(t.id,1),pv=near(t.id,-1),done=it&&isDone(it);const box=el('section',{class:'chend',id:'chEnd'});
  if(it)put(box,el('button',{type:'button',class:'btn '+(done?'chdone':'primary'),onclick:()=>markLearned(it)},done?'✓ Done':'Mark as done'));
  put(box,el('button',{type:'button',class:'btn'+(it?'':' primary'),onclick:()=>{tab='practice';render();window.scrollTo(0,0);}},'Test yourself'));
  return el('div',null,planLine(t),box,el('div',{class:'pager'},pv?el('button',{type:'button',onclick:()=>go(pv.id,'notes')},el('small',{text:'Previous'}),el('span',{text:ttl(pv)})):el('span'),nx?el('button',{type:'button',class:'next',onclick:()=>go(nx.id,'notes')},el('small',{text:'Next chapter'}),el('span',{text:ttl(nx)})):el('span')));}
// ---------- Practice tab of a chapter: up to five tests. The first comes with the chapter, AI writes the others.
function setMenu(t,s,btn){if(document.querySelector('.set-menu')){closePop();return;}closePop();const k=setKey(t.id,s.n),set=getSet(k);if(!set)return;const it=(l,fn)=>el('button',{type:'button',onclick:()=>{closePop();fn();}},l);
  const pop=el('div',{class:'pop ed-menu set-menu',role:'menu'},it('View all questions',()=>viewSet(t,s,latestAttempt(k)&&latestAttempt(k).pct<100?'wrong':'all')),it('Download as Excel',()=>downloadSet(t,s)),
    set.generated?it('Review with AI',()=>reviewSet(t,s)):null,
    set.generated?it('Write new questions',async()=>{if(await ask('Write new questions?',`All ${set.questions.length} questions in this test will be replaced with new ones. Your past scores are kept.`,'Write new'))generate(t,s);}):null);
  document.body.append(pop);place(pop,btn.getBoundingClientRect());}
function practiceTab(t,w){const have=SETS.filter(s=>getSet(setKey(t.id,s.n))),free=SETS.find(s=>!getSet(setKey(t.id,s.n))),key=()=>{openAI('',t.id);renderAI('settings');};
  for(const s of have){const k=setKey(t.id,s.n),set=getSet(k),n=set.questions.length,b=best(k),tries=store.attempts.filter(a=>a.key===k).length,isBusy=busy&&busy.key===k;
    put(w,el('section',{class:'mcard pset','data-set':String(s.n)},el('div',{class:'pset-h'},mRing(b,64,b==null?'':mTone(b)),
        el('div',{class:'pset-b'},el('strong',{text:s.name+' test'}),set.generated?el('span',{class:'pset-ai',text:'Written by AI'}):null,
          el('div',{class:'mlead',style:'margin:0',id:isBusy?'gen-'+s.n:null,text:isBusy?'Writing new questions… (about a minute)':b==null?`${n} questions · about ${Math.max(2,Math.round(n*.7))} min`:`Best ${b}% · latest ${latest(k)}% · ${tries} ${tries>1?'tries':'try'}`})),
        isBusy?null:mIb('dots','More for this test',e=>setMenu(t,s,e.currentTarget),'bare')),
      isBusy?el('button',{type:'button',class:'btn wide',onclick:()=>busy.ctl.abort()},el('span',{class:'spin'}),'Stop'):el('button',{type:'button',class:'btn '+(b==null?'primary':'soft')+' wide',disabled:!!busy,onclick:()=>startQuiz(t,s)},b==null?'Start test':'Take it again')));}
  if(free){const isBusy=busy&&busy.key===setKey(t.id,free.n),first=!have.length,allTaken=have.every(s=>best(setKey(t.id,s.n))!=null);
    put(w,el('section',{class:'mcard pset pset-new'},el('div',{class:'pset-h'},mTile('spark','acc','lg'),el('div',{class:'pset-b'},el('strong',{text:first?'Create a test with AI':'Another test with AI'}),
        el('div',{class:'mlead',style:'margin:0',id:'gen-'+free.n,text:isBusy?'Writing 20 questions… (about a minute)':aiReady()?(first?'AI can write 20 questions from these notes.':`AI writes 20 new questions from these notes (${free.name.toLowerCase()}). They do not repeat the tests you already have.`):'Add a free AI key, and AI can write 20 new questions from these notes.'}),isBusy?null:el('div',{class:'mnote',style:'margin:4px 0 0',text:'AI can get a question wrong. If an answer looks off, check it against the notes.'}))),
      isBusy?el('button',{type:'button',class:'btn wide',onclick:()=>busy.ctl.abort()},el('span',{class:'spin'}),'Stop'):aiReady()?el('button',{type:'button',class:'btn '+(allTaken?'primary ':'')+'wide ai-gen',disabled:!!busy,onclick:()=>generate(t,free)},first?'Create with AI':`Create test ${have.length+1} of ${SETS.length}`):el('button',{type:'button',class:'btn wide',onclick:key},'Add AI key')));}
  else put(w,el('p',{class:'mnote pset-full',text:`This chapter has ${SETS.length} tests, the most a chapter can hold. For fresh questions, open ⋯ on a test written by AI and choose “Write new questions”.`}));
  if(genMsg)put(w,el('p',{class:'mnote',style:'color:var(--bad)',text:genMsg}));
  if(have.length){const ms=missedCount(t.id);put(w,mHead('More practice'),mRows(mRow({lead:mTile('redo','warn'),t:'Quick revision',s:ms?`Key points and 5 questions, ${ms} you missed first`:'Key points, then 5 questions',on:()=>startRevision(t.id)})));}}
function interviewTab(t,w){const iv=INTV[t.id],isBusy=IQ&&IQ.running&&IQ.ids[IQ.i]===t.id;
  if(!iv){put(w,el('section',{class:'mcard'},el('strong',{style:'font-size:17px',text:'No question for this chapter yet'}),el('p',{class:'mlead',text:'AI can write about 6 questions on this topic, with example answers and key points.'}),
      isBusy?el('p',null,el('span',{class:'spin'}),' Writing questions…'):aiReady()?el('button',{class:'btn primary wide',disabled:!!(IQ&&IQ.running),onclick:()=>runIntvQueue([t.id])},'Create with AI'):el('button',{class:'btn wide',onclick:()=>{openAI('',t.id);renderAI('settings');}},'Add AI key')),mRows(mRow({lead:mTile('mic'),t:'All chapters',s:'Explain it, chapter by chapter',on:()=>goInterview()})));return;}
  iv.questions.forEach((q,i)=>{const key=t.id+':'+i,open=!!IVOPEN[key];const ctx=`Interview question (${q.type}, ${q.level}) on “${t.title}”: ${q.q}\nModel answer: ${q.answer}\nKey points: ${q.points.join('; ')}`;
    const mine=el('textarea',{class:'field iv-mine',rows:'3',placeholder:'Type how you would answer, then compare…','aria-label':'Your answer'});
    put(w,el('section',{class:'mcard'},el('div',{style:'display:flex;gap:6px;margin-bottom:10px'},mPill(q.type==='scenario'?'Scenario':'Concept','acc'),mPill(q.level,q.level==='Easy'?'good':q.level==='Hard'?'bad':'warn')),el('h1',{class:'qh',style:'margin:0;font-size:19px',text:q.q})),micBox(),
      q.points.length?el('section',{class:'mcard'},el('strong',{text:'Try to include'}),el('ul',{class:'mpts'},...q.points.map(p=>el('li',null,mi('check',18),p)))):null,
      open?el('section',{class:'mcard'},el('strong',{text:'Example answer'}),el('p',{style:'margin:6px 0 0;line-height:1.6',text:q.answer}),q.followups.length?el('div',{style:'margin-top:14px'},el('strong',{text:'Go further'}),el('ul',{class:'mpts'},...q.followups.map(f=>el('li',null,mi('next',18),aiReady()?el('button',{class:'lnk2',style:'text-align:left;color:var(--accent);font-weight:600',onclick:()=>{openAI(ctx,t.id);sendAI(`The interviewer follows up with: “${f}” How should I answer this? Give a strong answer in simple words with an example.`);}},f):f)))):null):null,
      el('button',{type:'button',class:'btn wide',style:'margin-bottom:14px',onclick:()=>{const y=scrollY;IVOPEN[key]=!open;render();window.scrollTo(0,y);}},open?'Hide example answer':'Show example answer'),
      el('details',{class:'mcard iv-practice'},el('summary',{text:'Write your answer'}),mine,aiReady()?el('button',{class:'btn sm soft',onclick:()=>{const a=mine.value.trim();if(!a){toast('Type your answer first');return;}openAI(ctx,t.id);sendAI(`Here is my answer to this interview question:\n\n“${a}”\n\nScore it out of 10, say what was good, what was missing compared with the key points, and give an improved version in simple words.`);}},'Get AI feedback'):null));});
  if(aiReady())put(w,el('button',{class:'btn ghost wide',disabled:!!(IQ&&IQ.running),onclick:async()=>{if(await ask('Write new questions?','The question for this chapter will be replaced.','Replace'))runIntvQueue([t.id]);}},isBusy?'Writing…':'Write new questions with AI'));}

// ---------- Tests
function renderQuestion(){const{t,s,set}=quiz,n=set.questions.length,q=set.questions[quiz.i],m=$('#main');const answered=quiz.answers.filter(x=>x!=null).length,my=quiz.answers[quiz.i],done=my!=null,ok=my===q.answer,last=quiz.i===n-1;
  const w=el('div',{class:'wrap'});const step=d=>{quiz.i+=d;render();window.scrollTo(0,0);};
  put(w,el('div',{class:'qhead'},mIb('x','Leave the test',async()=>{if(answered&&!(await ask('Leave this test?','Your answers in this attempt will be lost.','Leave')))return;if(quiz.custom){const c=quiz.custom;quiz=null;c.back();return;}view='topic';quiz=null;render();renderNav();}),mProg(answered/n*100,'Test progress'),el('strong',{text:`${quiz.i+1} of ${n}`})),
    el('div',{class:'qrow'},mPill(q.type==='scenario'?'Scenario':'Concept','acc'),el('span',{class:'mbar',style:'margin:0'},starBtn(isStarQ(setKey(t.id,s.n),q),()=>toggleStarQ(t,s,q),'Star this question'))),el('h1',{class:'qh',text:q.q}));
  const opts=el('div',{class:'opts',role:'radiogroup','aria-label':'Answers'});
  q.options.forEach((o,j)=>opts.append(el('button',{type:'button',class:'opt'+(done?(j===q.answer?' ok':j===my?' no':' dim'):''),role:'radio','aria-checked':String(my===j),disabled:done,onclick:()=>answerQ(j)},el('span',{class:'k'},done&&j===q.answer?mi('check',17):done&&j===my?mi('x',17):L[j]),el('span',{text:o}))));
  put(w,opts);if(done&&my!==q.answer){const rid=q.__t||(quiz.custom?null:t.id),rs=rid?secFor(rid,q):null;if(rs)put(w,el('button',{type:'button',class:'btn soft wide rv-btn',onclick:()=>openRevisit(rid,rs)},mi('learn',18),el('span',{text:'Revisit: '+rs.title})));}if(done){const wl=whyList(q,my);if(wl)put(w,el('div',{class:'mcard'},wl));if(aiReady())put(w,el('button',{class:'btn soft wide',onclick:()=>explainWithAI(t,q,my)},'Explain with AI'));}
  put(w,el('div',{class:'dots',style:'margin:14px 0'},...set.questions.map((qq,x)=>el('button',{type:'button',class:(quiz.answers[x]!=null?(quiz.answers[x]===qq.answer?'right ':'wrong '):'')+(x===quiz.i?'cur':''),'aria-label':'Question '+(x+1),onclick:()=>{quiz.i=x;render();}},String(x+1)))));
  const nextB=(l,c)=>el('button',{type:'button',class:'btn '+c,onclick:()=>last?submit():step(1)},l);
  put(w,done?mFoot(el('div',{class:'qfoot-fb'+(ok?' ok':''),role:'status'},el('strong',{text:ok?'Correct!':`Not quite. The answer is ${L[q.answer]}.`}),q.explanation?el('p',{text:q.explanation}):null),nextB(last?'See my result':'Next question','primary')):
    mFoot(el('div',{class:'two'},el('button',{type:'button',class:'btn',disabled:quiz.i===0,onclick:()=>step(-1)},'Back'),nextB(last?'Finish':'Skip','soft'))));
  m.replaceChildren(w);}
// ---------- For a question answered wrong: the part of the chapter notes it came from, to read again
var SECX={},SECP={};
const SECSTOP=new Set('about after again also another answer because before being below between both cannot could does doing done each every first from have having here into just like likely made make many more most much must need never next none only other over same should since some such than that their them then there these they this those through under until very what when where which while will with within without would your yours best right wrong true false following option'.split(' '));
function secWords(x){return [...new Set(String(x||'').toLowerCase().replace(/[^a-z0-9\s-]/g,' ').split(/\s+/).filter(w=>w.length>3&&!SECSTOP.has(w)).map(w=>{const r=w.replace(/(ing|ies|ed|es|s)$/,'');return r.length>=4?r:w;}))];}
function secsOf(id){if(SECX[id])return SECX[id];const t=TOPICS.find(x=>x.id===id);if(!t)return SECX[id]=[];
  if(chLazy(t)){if(!SECP[id])SECP[id]=loadCh(id).then(()=>{delete SECP[id];if(view==='quiz'&&quiz)render();},()=>{delete SECP[id];});return null;}
  const out=[];try{const box=document.createElement('div');box.append(renderNotes(t));box.querySelectorAll('.sec').forEach((sec,i)=>{const h=sec.querySelector('.sec-h h3');if(!h)return;const title=h.textContent.trim();if(/^(remember this|key points|say it in|quick quiz|check yourself|test yourself|questions?)\b/i.test(title))return;
    const c=sec.cloneNode(true);c.querySelectorAll('figure,.rq,button,textarea,input,select').forEach(x=>x.remove());const text=' '+c.textContent.toLowerCase()+' ';if(text.trim().length<60)return;out.push({i,title,tl:title.toLowerCase(),text,node:c});});}catch(e){}
  return SECX[id]=out;}
// undefined: the chapter is still loading. null: no part stands out. Otherwise the part that shares the most telling words.
function secFor(id,q){const secs=secsOf(id);if(!secs)return undefined;if(!secs.length||!q)return null;
  const strong=secWords(((q.options||[])[q.answer]||'')+' '+(q.explanation||'')),weak=secWords(q.q).filter(w=>!strong.includes(w)),idf=w=>{const n=secs.filter(x=>x.text.includes(w)).length;return n?Math.log(1+secs.length/n):0;};
  let best=null;secs.forEach(x=>{let sc=0,hits=0;strong.forEach(w=>{if(x.text.includes(w)){sc+=2*idf(w);hits++;if(x.tl.includes(w))sc+=1.5;}});weak.forEach(w=>{if(x.text.includes(w)){sc+=idf(w);hits++;if(x.tl.includes(w))sc+=.75;}});if(!best||sc>best.sc)best={x,sc,hits};});
  return best&&best.hits>=2&&best.sc>=2.5?best.x:null;}
function goSection(id,title){quiz=null;go(id,'notes');let n=0;const find=()=>{const b=document.getElementById('notesBody'),h=b&&current===id?[...b.querySelectorAll('.sec-h h3')].find(x=>x.textContent.trim()===title):null;
    if(h){const sec=h.closest('.sec');window.scrollTo(0,Math.max(0,sec.getBoundingClientRect().top+scrollY-76));sec.classList.add('rv-flash');setTimeout(()=>sec.classList.remove('rv-flash'),2200);}else if(++n<20)setTimeout(find,200);};setTimeout(find,150);}
function openRevisit(id,sec){const t=TOPICS.find(x=>x.id===id);if(!t||!sec)return;const inTest=view==='quiz'&&quiz&&!quiz.done,body=el('div',{class:'notes-body rvs','data-doc':t.doc});body.append(sec.node.cloneNode(true));
  modal({title:sec.title,top:el('p',{class:'mnote rvs-ch',text:ttl(t)}),body,cls:'rv-sheet',buttons:inTest?[{label:'Back to the question',value:null,primary:true}]:[{label:'Close',value:null},{label:'Open in the notes',value:'go',primary:true}]}).then(v=>{if(v==='go')goSection(id,sec.title);});}
function revLink(q,fb){const id=q.__t||fb;if(!id)return null;const sec=secFor(id,q);return sec?el('button',{type:'button',class:'lnk rv-l',onclick:e=>{e.stopPropagation();openRevisit(id,sec);}},'Revisit: '+sec.title):null;}
function revisitRows(wrong,fb){const m=new Map();let pend=false;wrong.forEach(x=>{const id=x.q.__t||fb;if(!id)return;const sec=secFor(id,x.q);if(sec===undefined){pend=true;return;}if(!sec)return;const k=id+'|'+sec.i;if(!m.has(k))m.set(k,{id,sec,n:0});m.get(k).n++;});
  const list=[...m.values()].sort((a,b)=>b.n-a.n).slice(0,6);if(!list.length)return pend?[el('p',{class:'mnote',text:'Finding the topics to revisit…'})]:[];
  return[mHead('Topics to revisit',list.length>1?`${list.length} parts of the notes`:''),mRows(...list.map(r=>{const ct=TOPICS.find(t=>t.id===r.id);return mRow({lead:mTile(String(r.n),'warn'),t:r.sec.title,s:`${r.n} wrong · ${ct?ttl(ct):''}`,r:mGo('Read'),on:()=>openRevisit(r.id,r.sec)});})),
    el('p',{class:'mnote',text:'The part of the notes each wrong answer comes from, matched by its wording. Read opens that part here.'})];}
function renderResult(){const{t,s,set,pct}=quiz,n=set.questions.length,m=$('#main'),w=el('div',{class:'wrap'});
  let[title,msg]=pct>=90?['Excellent','Strong understanding. Move on to your next chapter.']:pct>=70?['Good work','Look at the ones you missed, then try again in a few days.']:pct>=50?['Getting there','Read the notes again, then retake the test in 2 or 3 days.']:['Needs another look','Go back through the notes, then try the test again.'];if(quiz.custom&&quiz.custom.result)[title,msg]=quiz.custom.result(quiz);
  const back=()=>{if(quiz.custom){const c=quiz.custom;quiz=null;c.back();return;}view='topic';quiz=null;render();renderNav();window.scrollTo(0,0);};
  const pv=quiz.custom?null:store.attempts.filter(a=>a.key===setKey(t.id,s.n)).sort((a,b)=>b.ts-a.ts)[1];const wrong=set.questions.map((q,i)=>({q,i})).filter(x=>quiz.answers[x.i]!==x.q.answer);
  put(w,mBar('Result',back,quiz.custom?null:mIb('down','Download as Excel',()=>downloadSet(t,s,quiz))),el('div',{class:'mres-top'},mRing(pct,148,mTone(pct),`${quiz.correct} of ${n}`),el('h1',{class:'mh1',style:'margin-top:8px',text:title}),el('p',{text:msg}),pv?el('p',{class:'mnote',text:`Last time: ${pv.pct}%`}):null));
  if(wrong.length)put(w,...revisitRows(wrong,quiz.custom?null:t.id));
  const byCh=[];wrong.forEach(x=>{const id=x.q.__t;if(!id)return;let gp=byCh.find(y=>y.id===id);if(!gp)byCh.push(gp={id,n:0});gp.n++;});const multi=!!quiz.custom&&new Set(set.questions.map(q=>q.__t).filter(Boolean)).size>1;
  if(wrong.length&&multi&&byCh.length)put(w,mHead('Mistakes by chapter',`${wrong.length} wrong`),mRows(...byCh.sort((a,b)=>b.n-a.n).map(gp=>{const ct=TOPICS.find(x=>x.id===gp.id);return ct?mRow({lead:mTile(String(gp.n),'bad'),t:ttl(ct),s:`${gp.n} wrong · ${ct.doc}`,r:mGo('Revise'),on:()=>{quiz=null;startRevision(gp.id);}}):null;})),el('p',{class:'mnote',text:'Revise shows the key points of that chapter, then five questions. The ones you missed come first.'}));
  else if(wrong.length)put(w,mHead('Look at these again'),mRows(...wrong.slice(0,quiz.showAll?99:3).map(({q,i})=>el('div',{class:'mrow',style:'align-items:flex-start'},mTile('x','bad'),el('span',{class:'mrow-b'},el('strong',{text:q.q}),el('span',{style:'font-size:14px'},el('b',{style:'color:var(--good)',text:'Answer: '}),q.options[q.answer]),q.explanation?el('span',{style:'margin-top:3px',text:q.explanation}):null,revLink(q,quiz.custom?null:t.id))))),el('p',{class:'mnote',text:'Questions you miss come back until you get them right twice.'}));
  const cb=el('input',{type:'checkbox',onchange:e=>{const y=scrollY;quiz.onlyWrong=e.target.checked;render();window.scrollTo(0,y);}});cb.checked=!!quiz.onlyWrong;
  put(w,el('details',{class:'mcard',open:quiz.open||null,ontoggle:e=>{if(quiz)quiz.open=e.target.open;}},el('summary',{style:'font-weight:700;cursor:pointer;padding:6px 0',text:`Review all ${n} questions`}),el('label',{class:'toggle',style:'margin:10px 0'},cb,'Only show mistakes'),
    ...set.questions.map((q,i)=>{const a=quiz.answers[i],ok=a===q.answer;if(quiz.onlyWrong&&ok)return null;const og=el('div',{class:'opts'});q.options.forEach((o,j)=>og.append(el('div',{class:'opt'+(j===q.answer?' ok':j===a?' no':'')},el('span',{class:'k'},j===q.answer?mi('check',17):j===a?mi('x',17):L[j]),el('span',{text:o}))));
      return el('div',{style:'border-top:1px solid var(--line-soft);padding:14px 0'},el('div',{class:'qrow',style:'margin:0'},mPill(`${i+1} · ${ok?'Correct':a==null?'Not answered':'Wrong'}`,ok?'good':'bad'),starBtn(isStarQ(setKey(t.id,s.n),q),()=>toggleStarQ(t,s,q),'Star this question')),el('p',{style:'font-weight:700;margin:4px 0 12px',text:q.q}),og,el('div',{style:'line-height:1.55'},q.explanation,whyList(q,a)),aiReady()?el('button',{class:'btn sm soft',style:'margin-top:8px',onclick:()=>explainWithAI(t,q,a)},'Explain with AI'):null);})));
  const li=quiz.custom?null:learnItem(t.id),again=()=>quiz.custom?quiz.custom.retake():startQuiz(t,s);
  put(w,li&&!isDone(li)&&pct>=50?mFoot(el('button',{type:'button',class:'btn primary',onclick:()=>{toggleDone(li,true);toast('Chapter done ✓');quiz=null;view='topic';goHome();}},'Mark chapter as done'),el('div',{class:'two'},el('button',{type:'button',class:'btn soft',onclick:again},'Try again'),el('button',{type:'button',class:'btn soft',onclick:back},'Back to chapter'))):
    mFoot(el('button',{type:'button',class:'btn primary',onclick:back},quiz.custom?quiz.custom.backLabel||'Back':'Back to chapter'),el('button',{type:'button',class:'btn soft',onclick:again},'Try again')));
  m.replaceChildren(w);}
function renderRevise(){const it=RV.it,t=TOPICS.find(x=>x.id===it.topic),m=$('#main'),w=el('div',{class:'wrap'});if(!t){view='home';return render();}
  const done=it.k&&isDone(it),miss=missedCount(t.id),pts=rememberPoints(t.id);const nb=el('div',{class:'notes-body','data-doc':t.doc}),sec=el('section',{class:'short'},el('h4',{text:'Key points'})),ul=el('ul',{class:'mpts'});pts.forEach(p=>ul.append(el('li',null,mi('check',18),el('span',null,rich(p)))));sec.append(pts.length?ul:el('p',{text:'Skim the chapter notes, then answer the questions.'}));nb.append(sec);
  put(w,mBar('Revision',()=>it.k?goHome():go(t.id,'practice'),done?mPill('Done','good'):mPill('8 min','warn')),el('div',{class:'mhead',style:'margin-bottom:14px'},el('p',{class:'msub',text:t.doc}),el('h1',{text:ttl(t)})),
    el('div',{class:'msteps'},el('span',{class:'on'},mProg(100,'Step 1'),'1. Remember'),el('span',null,mProg(0,'Step 2'),'2. Five questions')),done?el('p',{class:'mlead',text:`You finished this revision on ${fmtD(pYmd(new Date(PS.done[it.k])))}. You can practise it again.`}):null,nb,
    mRows(mRow({lead:mTile('learn','mute'),t:'Read the full notes',s:`About ${readMins(t)} min`,on:()=>go(t.id,'notes')})),el('p',{class:'mnote',text:(miss?`${miss} question${miss>1?'s':''} you missed before come${miss>1?'':'s'} first. `:'')+'Score 70% or more to finish the revision.'}),
    mFoot(el('button',{type:'button',class:'btn primary',onclick:()=>startRevisionQuiz(it)},done?'Practise again':'Start five questions')));m.replaceChildren(w);}

// ---------- Play
function gHero(){const n=learnedIds().length;return el('section',{class:'mhero dark',style:'margin-bottom:4px'},el('div',{class:'mhero-t'},el('span',{text:'About 5 minutes'})),el('div',null,el('h2',{text:'Quick cards'}),el('p',{class:'d',text:n?`Key facts from the ${n} chapter${n>1?'s':''} you learned`:'Key facts from your chapters'})),el('div',{class:'mhero-a'},el('button',{type:'button',onclick:startQuick},'Play now')));}
function labHead(title,sub){return[mBar(title,()=>goLabs()),sub?el('p',{class:'mlead',text:sub}):''];}
function labHub(w){w.classList.add('wide');put(w,mBar('Practise',()=>goLearn()),...practiseRows(),mHead('Games','Work offline'),el('div',{class:'mgames'},...Object.keys(GAMES).map(k=>{const g=GAMES[k],b=LABST.best[k];return el('button',{type:'button',onclick:()=>goLabs(k)},mTile(g.ic,g.c),el('span',null,el('strong',{style:'display:block',text:g.t}),el('span',{class:'d',text:g.d})),el('small',{class:LABST.n[k]?'good':null,text:LABST.n[k]?`Best ${b}%`:'Not played yet'}));})),
    mRows(mRow({lead:mTile('book','mute'),t:'Quick reference',s:'Capitals, articles, dates, helplines',on:()=>goLabs('ref')})));}
function endGame(w,k,ok,n){const p=Math.round(ok/n*100),prev=LABST.best[k]||0;if(!LB.g.saved){LB.g.saved=1;LB.g.prev=prev;LABST.n[k]=(LABST.n[k]||0)+1;LABST.best[k]=Math.max(prev,p);saveLabs();labPlanDone(k);}
  put(w,el('div',{class:'mres-top',style:'padding-top:24px'},mRing(p,148,mTone(p),`${ok} of ${n}`),el('h1',{class:'mh1',style:'margin-top:8px',text:p>=90?'Excellent':p>=70?'Good round':'A good start'}),el('p',{text:p>LB.g.prev&&LB.g.prev?`New best. It was ${LB.g.prev}% before.`:'The same questions come back in later rounds.'})),mFoot(el('button',{type:'button',class:'btn primary',onclick:()=>{LB.g=null;render();window.scrollTo(0,0);}},'Play again'),el('button',{type:'button',class:'btn soft',onclick:()=>goLabs()},'All games')));}
function gameView(w,k){if(!LB.g||LB.g.k!==k)LB.g={k,q:makeQ(k),i:0,ok:0,st:null};const g=LB.g,N=g.q.length;
  put(w,el('div',{class:'qhead'},mIb('x','Leave the game',()=>goLabs()),mProg(Math.min(g.i+(g.st!=null?1:0),N)/N*100,'Round progress'),el('strong',{text:`${Math.min(g.i+1,N)} of ${N}`})));if(g.i>=N)return endGame(w,k,g.ok,N);const x=g.q[g.i];
  if(g.i===0&&g.st==null&&(k==='map'||k==='caps')){const opt=k==='map'?[['','World'],['Asia','Asia'],['Europe','Europe'],['Africa','Africa'],['North America','N. America'],['South America','S. America']]:[['','Countries'],['states','Indian states']],key=k==='map'?'cont':'capSet';put(w,el('div',{class:'mchips'},...opt.map(([v,l])=>el('button',{type:'button',class:'chip'+((LB[key]||'')===v?' on':''),'aria-pressed':String((LB[key]||'')===v),onclick:()=>{LB[key]=v;LB.g=null;render();}},l))));}
  if(x.map)put(w,mapSvg(x.map));put(w,el('h1',{class:'qh',text:x.q}));
  put(w,el('div',null,...x.o.map((o,j)=>{const st=g.st==null?'':o===x.a?' ok':o===g.st?' no':' dim';return el('button',{type:'button',class:'lb-opt'+st,disabled:g.st!=null,onclick:()=>{g.st=o;if(o===x.a)g.ok++;try{buzz(o===x.a);}catch(e){}const y=scrollY;render();window.scrollTo(0,y);}},el('span',{class:'k'},g.st!=null&&o===x.a?mi('check',17):g.st!=null&&o===g.st?mi('x',17):L[j]),el('span',{text:o}));})));
  if(g.st!=null)put(w,mFoot(el('div',{class:'qfoot-fb'+(g.st===x.a?' ok':''),role:'status'},el('strong',{text:g.st===x.a?'Correct!':`It is ${x.a}.`}),x.why?el('p',{text:x.why}):null),el('button',{type:'button',class:'btn primary',id:'gkNext',onclick:()=>{g.i++;g.st=null;render();window.scrollTo(0,0);}},g.i+1<N?'Next':'Finish')));}
function newsView(w){const lab=(l,n)=>el('label',{class:'mlab'},l,n);const h=el('input',{class:'field',placeholder:'What was the story?'}),a=el('textarea',{class:'field lb-note',rows:'4',placeholder:'What happened, and why does it matter?'}),q=el('input',{class:'field',placeholder:'What do I still want to know?'});
  put(w,...labHead('News diary','Read one story properly, then write it in two sentences.'),el('section',{class:'mcard'},lab('Story',h),lab('In two sentences',a),lab('Open question (optional)',q),el('button',{type:'button',class:'btn primary wide',onclick:()=>{if(!h.value.trim()||!a.value.trim()){toast('Write the story and your two sentences');return;}LABST.news.unshift({ts:Date.now(),h:h.value.trim(),a:a.value.trim(),q:q.value.trim()});saveLabs();labPlanDone('news');render();toast('Saved ✓');}},'Save entry')));
  if(!LABST.news.length){put(w,el('p',{class:'mnote',style:'text-align:center',text:'Your entries will appear here.'}));return;}put(w,mHead('Earlier entries',String(LABST.news.length)));
  LABST.news.slice(0,200).forEach(n=>put(w,el('section',{class:'mcard'},el('div',{style:'display:flex;align-items:center;justify-content:space-between'},el('span',{class:'mnote',style:'margin:0',text:new Date(n.ts).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}),mIb('trash','Delete this entry',async()=>{if(await ask('Delete this entry?',n.h,'Delete')){LABST.news=LABST.news.filter(x=>x!==n);saveLabs();render();}},'bare')),el('strong',{style:'font-size:17px',text:n.h}),el('p',{class:'gk-pre',style:'margin:4px 0 0',text:n.a}),n.q?el('p',{class:'mnote',style:'margin:8px 0 0',text:'Open question: '+n.q}):null)));}
function refView(w){const q=el('input',{type:'search',placeholder:'Try Kerala or Article 21','aria-label':'Search the reference'});q.value=LB.rq||'';const out=el('div'),cats=Object.keys(SOC.ref),sel=el('div',{class:'mchips'});
  const draw=()=>{const s=q.value.trim().toLowerCase();LB.rq=q.value;sel.replaceChildren(...['All',...cats].map(c=>el('button',{type:'button',class:'chip'+((LB.rc||'All')===c?' on':''),'aria-pressed':String((LB.rc||'All')===c),onclick:()=>{LB.rc=c==='All'?'':c;draw();}},c)));out.replaceChildren();let n=0;
    cats.filter(c=>!LB.rc||c===LB.rc).forEach(c=>{const rs=SOC.ref[c].filter(r=>!s||(c+' '+r.join(' ')).toLowerCase().includes(s));if(!rs.length)return;n+=rs.length;out.append(mHead(c),el('div',{class:'mrows'},...rs.map(r=>el('div',{class:'mref'},el('strong',{text:r[0]}),el('span',{text:r[1]}),r[2]?el('small',{text:r[2]}):null))));});if(!n)out.append(el('p',{class:'mlead',text:'Nothing found. Try a shorter word.'}));};
  q.addEventListener('input',draw);put(w,...labHead('Quick reference'),el('label',{class:'msearch'},mi('search'),q),sel,out);draw();}

// ---------- Timetable
const ITK={new:'New chapter',rev:'Revision',lab:'Practise',test:'Test'};
const itTitle=it=>it.topic?topicTitle(it.topic):it.text||'Test';
function itSub(it){return it.type==='new'?`New chapter · ${topicDoc(it.topic)}`:`${ITK[it.type]} · ${itemMins(it)} min`;}
function itemRow(it,opts={}){const st=itemStatus(it),dn=st==='done',mv=effOff(it)!==natOff(it);const cb=el('input',{type:'checkbox','aria-label':'Mark as done: '+itTitle(it)});cb.checked=isDone(it);cb.onchange=()=>planCheck(it,cb);
  return el('div',{class:'mtask '+st},el('label',{class:'mck'},cb),el('button',{type:'button',class:'mtask-b',onclick:()=>openItem(it)},el('strong',{text:itTitle(it)}),el('span',{text:[itSub(it),opts.showDate?fmtD(pAdd(PS.start,effOff(it))):'',mv&&!opts.showDate?'moved from '+fmtD(pAdd(PS.start,natOff(it)),{day:'numeric',month:'short'}):''].filter(Boolean).join(' · ')})),
    dn?null:opts.toToday&&st==='overdue'?el('button',{type:'button',class:'mgo',onclick:()=>{const snap=planSnap();setMove(it,todayOff());savePlan();refreshPlanUI();undoToast('Moved to today',snap);}},'To today'):el('button',{type:'button',class:'mgo',onclick:()=>openItem(it)},{new:'Read',rev:'Revise',lab:'Open',test:'Start'}[it.type]),dn?null:mIb('dots','Move to another day',()=>moveItem(it),'bare'));}
function dayGroups(off,opts={}){const o='nlrt',items=itemsOn(off).slice().sort((a,b)=>o.indexOf(a.type[0])-o.indexOf(b.type[0]));return el('div',{class:'mrows'},...(items.length?items.map(it=>itemRow(it,opts)):[el('p',{class:'mnote',style:'margin:12px 0',text:off===todayOff()?'Nothing planned today. Enjoy the free day, or play a short round.':'Nothing planned for this day.'})]));}
// The timetable lives on Home: what is left of today and anything not finished, then the calendar for other days
function homePlanTasks(w){const t=todayOff(),nw=PITEMS.filter(i=>i.type==='new'),ln=nw.filter(isDone).length,dn=PITEMS.filter(isDone).length,over=PITEMS.filter(it=>effOff(it)<t&&!isDone(it));const off=Math.max(t,0);
  if(t>=0&&PS.from&&!(PS.skipd||{})[pToday()]&&itemsOn(off).some(i=>isStudy(i)&&!isDone(i)))put(w,el('button',{type:'button',class:'btn wide',style:'margin-bottom:6px',onclick:skipToday},'I can’t study today'),el('p',{class:'mnote',text:'Moves unfinished chapters and revisions to your next study day.'}));
  if(over.length)put(w,mHead(`Not finished (${over.length})`),mRows(...over.sort((a,b)=>effOff(a)-effOff(b)).slice(0,60).map(it=>itemRow(it,{showDate:true,toToday:true}))),over.length>1?el('button',{type:'button',class:'btn wide',style:'margin-bottom:14px',onclick:async()=>{if(await ask('Move all to today?',`${over.length} unfinished tasks from earlier days will move to today.`,'Move all')){const snap=planSnap();over.forEach(it=>setMove(it,t));savePlan();refreshPlanUI();undoToast(`Moved ${over.length} tasks to today`,snap);}}},'Move all to today'):null);
  return w;}
function homePlanCal(){const t=todayOff(),nw=PITEMS.filter(i=>i.type==='new'),ln=nw.filter(isDone).length,dn=PITEMS.filter(isDone).length,over=PITEMS.filter(it=>effOff(it)<t&&!isDone(it));const w=el('div',{class:'o4 hcal'});
  put(w,mHead('Calendar',selDay==null||selDay===Math.max(t,0)?'Tap a date to see its tasks':''),renderCalendar(),el('button',{type:'button',class:'mcard mplan',onclick:()=>goView('settings')},el('span',{class:'a'},el('strong',{text:`${PS.len==='3'?'3':'6'}-month plan`}),el('span',{text:`${ln} of ${nw.length} chapters · ends ${fmtD(pAdd(PS.start,Math.max(...PITEMS.map(effOff))),{day:'numeric',month:'short'})}`})),mProg(dn/PITEMS.length*100,'Plan done')));return w;}
function renderPlan(){const m=$('#main'),w=el('div',{class:'wrap plan'}),t=todayOff(),nw=PITEMS.filter(i=>i.type==='new'),ln=nw.filter(isDone).length,dn=PITEMS.filter(isDone).length,over=PITEMS.filter(it=>effOff(it)<t&&!isDone(it));
  put(w,mTop('Timetable'));{const sn=shiftNote();if(sn)put(w,sn);}
  {const off=Math.max(t,0);if(t<0)put(w,el('div',{class:'notice',text:`Your plan starts on ${fmtD(PS.start,{weekday:'long',day:'numeric',month:'long'})}. Here is Day 1.`}));
    put(w,renderCalendar());
    if(selDay===t&&t>=0&&PS.from&&!(PS.skipd||{})[pToday()]&&itemsOn(off).some(i=>isStudy(i)&&!isDone(i)))put(w,el('button',{type:'button',class:'btn wide',style:'margin-bottom:6px',onclick:skipToday},'I can’t study today'),el('p',{class:'mnote',text:'Moves unfinished chapters and revisions to your next study day.'}));
    if(over.length)put(w,mHead(`Not finished (${over.length})`),mRows(...over.sort((a,b)=>effOff(a)-effOff(b)).slice(0,60).map(it=>itemRow(it,{showDate:true,toToday:true}))),over.length>1?el('button',{type:'button',class:'btn wide',style:'margin-bottom:14px',onclick:async()=>{if(await ask('Move all to today?',`${over.length} unfinished tasks from earlier days will move to today.`,'Move all')){const snap=planSnap();over.forEach(it=>setMove(it,t));savePlan();refreshPlanUI();undoToast(`Moved ${over.length} tasks to today`,snap);}}},'Move all to today'):null);
    put(w,el('button',{type:'button',class:'mcard mplan',onclick:()=>goView('settings')},el('span',{class:'a'},el('strong',{text:`${PS.len==='3'?'3':'6'}-month plan`}),el('span',{text:`${ln} of ${nw.length} chapters · ends ${fmtD(pAdd(PS.start,Math.max(...PITEMS.map(effOff))),{day:'numeric',month:'short'})}`})),mProg(dn/PITEMS.length*100,'Plan done')));}
  m.replaceChildren(w);}
function renderCalendar(){const t=todayOff(),box=el('div');if(!calMonth)calMonth=(t>=0?pToday():PS.start).slice(0,7);if(selDay==null)selDay=Math.max(t,0);
  const[y,mo]=calMonth.split('-').map(Number),first=new Date(y,mo-1,1),days=new Date(y,mo,0).getDate(),minM=PS.start.slice(0,7),maxM=pAdd(PS.start,Math.max(...PITEMS.map(effOff))).slice(0,7);const step=d=>{calMonth=pYmd(new Date(y,mo-1+d,1)).slice(0,7);render();};
  const pv=mIb('back','Earlier month',()=>step(-1)),nx=mIb('next','Later month',()=>step(1));pv.disabled=calMonth<=minM;nx.disabled=calMonth>=maxM;const grid=el('div',{class:'mcal'},...['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>el('span',{text:d})));for(let i=0;i<(first.getDay()+6)%7;i++)grid.append(el('span'));
  for(let d=1;d<=days;d++){const ds=`${calMonth}-${String(d).padStart(2,'0')}`,off=pDiff(ds,PS.start),s=dayStat(off),lab={done:'all done',partial:'partly done',overdue:s.d?'partly done':'not finished',today:'today',upcoming:'coming up'}[s.cls]||'';const cls=s.cls==='overdue'&&s.d?'partial':s.cls==='today'?'upcoming':s.cls;
    grid.append(el('button',{type:'button',class:(s.n?cls:'')+(off===t?' now':'')+(selDay===off?' sel':''),disabled:off<0||(!s.n&&off!==t),'aria-label':`${d} ${first.toLocaleDateString('en-IN',{month:'long'})}${lab?', '+lab:''}`,onclick:()=>{const yy=scrollY;selDay=off;render();window.scrollTo(0,yy);}},String(d),itemsOn(off).some(i=>i.type==='test')?el('u'):null));}
  const lg=(c,l)=>el('span',null,el('i',{style:`background:${c}`}),l);
  put(box,el('section',{class:'mcard'},el('div',{class:'mcal-h'},pv,el('strong',{text:first.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}),nx),grid,el('div',{class:'mleg'},lg('#5DBB8F','All done'),lg('#E8A94A','Partly done'),lg('#E07B73','Not finished'),lg('var(--hero)','Today'),el('span',null,'• Test day'))));
  if(selDay!=null&&selDay>=0&&selDay!==Math.max(t,0)){const s=dayStat(selDay),now=selDay===t;put(box,mHead(now?`Today, Day ${selDay+1}`:fmtD(pAdd(PS.start,selDay),{weekday:'long',day:'numeric',month:'long'}),now?(s.n?`${s.d} of ${s.n} done`:''):s.n?`Day ${selDay+1} · ${s.d} of ${s.n} done`:`Day ${selDay+1}`),dayGroups(selDay));}return box;}
function planLine(t){const card=topicPlanCard(t);if(!card)return null;const its=PITEMS.filter(i=>i.topic===t.id).sort((a,b)=>effOff(a)-effOff(b)),it=its.find(i=>!isDone(i));const dt=it&&effOff(it)-todayOff(),when=it?(dt===0?'today':dt<0?'not finished':fmtD(pAdd(PS.start,effOff(it)),{day:'numeric',month:'short'})):'';
  return el('details',{class:'mcard',open:PLOPEN||null,ontoggle:e=>{PLOPEN=e.target.open;}},el('summary',{style:'cursor:pointer;font-weight:700;padding:4px 0',text:!it?'Learned and revised':it.type==='new'?`In your plan: ${when}`:`Next revision: ${when}`}),card);}

// ---------- Progress
// Practise holds every exercise: the tests that sat on Progress and, on Tech, the quick cards that sat on Home
function goPractise(){return goLabs();}
function practiseRows(quick){const learned=learnedIds(),missAll=TOPICS.reduce((s,t)=>s+missedCount(t.id),0),rows=[
    
    learned.length?mRow({lead:mTile('spark'),t:'Mixed test',s:`20 questions from ${learned.length} chapter${learned.length>1?'s':''}`,r:mGo('Start'),on:()=>startMixed()}):null,
    missAll?mRow({lead:mTile('redo','warn'),t:`${missAll} missed question${missAll>1?'s':''}`,s:'Practise until you get them right twice',r:mGo('Practise'),on:startMissed}):null].filter(Boolean);
  return rows.length?[mHead('Test yourself'),mRows(...rows)]:[];}
function renderProgress(){const m=$('#main'),w=el('div',{class:'wrap wide'});const att=store.attempts.filter(a=>TOPICS.some(t=>t.id===a.topic)),lastBy={};att.forEach(a=>{if(!lastBy[a.topic]||a.ts>lastBy[a.topic].ts)lastBy[a.topic]=a;});
  const learned=learnedIds(),lv=Object.values(lastBy),avg=lv.length?Math.round(lv.reduce((s,a)=>s+a.pct,0)/lv.length):null,missAll=TOPICS.reduce((s,t)=>s+missedCount(t.id),0),games=Object.values(LABST.n).reduce((a,b)=>a+b,0),st=streakDays();
  put(w,mTop('Progress'));const stat=(v,l)=>el('div',{class:'mstat'},el('b',{text:v}),el('span',{text:l}));
  if(!learned.length&&!att.length){const it=nextPlanItem(),t=it&&it.type==='new'?TOPICS.find(x=>x.id===it.topic):TOPICS.find(x=>x.id===readOrder()[0])||TOPICS[0];
    put(w,el('section',{class:'mhero',style:'margin-bottom:14px'},el('div',{class:'mhero-t'},el('span',{text:'Your progress starts here'})),el('div',null,el('h2',{text:'Finish your first chapter'}),el('p',{class:'d',style:'font-size:15px',text:'Your scores, streak and weak spots will show up on this screen.'})),el('div',{class:'mhero-a'},el('button',{type:'button',onclick:()=>go(t.id,'notes')},'Read '+ttl(t)))));
    if(st)put(w,el('div',{class:'mstats'},stat(`${st} day${st===1?'':'s'}`,'study streak'),stat(String(games),`game${games===1?'':'s'} played`)));m.replaceChildren(w);return;}
  put(w,el('div',{class:'mstats'},stat(`${learned.length} of ${TOPICS.length}`,'chapters learned'),stat(avg==null?'–':avg+'%',avg==null?'no tests taken yet':'average score'),stat(`${st} day${st===1?'':'s'}`,'study streak'),stat(String(store.attempts.length),`test${store.attempts.length===1?'':'s'} taken`)));
  const sc=DOCS.map(d=>{const v=TOPICS.filter(t=>t.doc===d.name).map(t=>lastBy[t.id]).filter(Boolean);return v.length?[d.name,Math.round(v.reduce((s,a)=>s+a.pct,0)/v.length)]:null;}).filter(Boolean).sort((a,b)=>b[1]-a[1]);
  put(w,mHead('Score by subject',sc.length?'Aim for 70%':''),el('section',{class:'mcard'},...(sc.length?sc.map(([n,p])=>el('div',{class:'msb'},el('span',{text:n}),el('strong',{text:p+'%'}),mProg(p,n,mTone(p)==='good'?'good':'warn'))):[el('p',{class:'mlead',style:'margin:0',text:'Take a chapter test to see your scores here.'})])));
  const wkAll=TOPICS.filter(isWeak),weak=wkAll.map(t=>({t,pct:Math.min(...weakSets(t).map(x=>x.l)),miss:missedCount(t.id)})).sort((x,y)=>x.pct-y.pct||y.miss-x.miss).slice(0,6);
  if(weak.length)put(w,mHead('Needs review'),mRows(...weak.map(x=>mRow({lead:mTile(x.pct+'%',mTone(x.pct)==='good'?'good':mTone(x.pct)),t:ttl(x.t),s:x.t.doc+(x.miss?` · ${x.miss} missed`:''),r:mGo('Revise'),on:()=>startRevision(x.t.id)})),wkAll.length>6?mRow({lead:mTile('list','mute'),t:`See all ${wkAll.length}`,on:async()=>{await goLearn();filterDoc='__weak';render();}}):null));
  const rec=att.slice().sort((a,b)=>b.ts-a.ts).slice(0,5);if(rec.length)put(w,mHead('Recent tests'),mRows(...rec.map(a=>mRow({t:ttl(TOPICS.find(t=>t.id===a.topic)),s:ago(a.ts),r:mPill(a.pct+'%',mTone(a.pct)),on:()=>go(a.topic,'practice')}))));
  if(PS.enabled){const rv=PITEMS.filter(i=>i.type==='rev'),t0=todayOff(),dn=rv.filter(isDone),on=dn.filter(i=>pYmd(new Date(PS.done[i.k]))<=pAdd(PS.start,effOff(i))).length,late=dn.length-on,ov=rv.filter(i=>!isDone(i)&&effOff(i)<t0).length;const sg=(n,c)=>n?el('i',{class:c,style:`width:${n/rv.length*100}%`}):null;
    put(w,mHead('Revisions',`${dn.length} of ${rv.length} done`),el('section',{class:'mcard'},el('div',{class:'pg-stack'},sg(on,'s-on'),sg(late,'s-late'),sg(ov,'s-over')),el('div',{class:'mleg',style:'margin:0'},...[['s-on','On time',on],['s-late','Late',late],['s-over','Not finished',ov]].map(([c,l,n])=>el('span',null,el('i',{class:c}),`${l} ${n}`)))));}
  m.replaceChildren(w);}
function renderStarred(){const m=$('#main'),w=el('div',{class:'wrap'}),ts=Object.keys(STARS.topics).map(id=>TOPICS.find(t=>t.id===id)).filter(Boolean),qs=Object.entries(STARS.questions).map(([k,v])=>({k,...v,t:TOPICS.find(t=>t.id===v.topic)})).filter(x=>x.t).sort((a,b)=>b.ts.localeCompare(a.ts));
  put(w,mBar('Starred',()=>goLearn()),mSeg([['t',`Chapters (${ts.length})`],['q',`Questions (${qs.length})`]],STAB,k=>{STAB=k;render();}));
  if(STAB==='t'&&ts.length)put(w,mRows(...ts.map(t=>mRow({lead:el('span',{style:'color:#C98200'},Object.assign(mi('star',22),{style:'fill:#F2B23A'})),t:ttl(t),s:t.doc,on:()=>go(t.id)}))));
  if(STAB==='q')qs.forEach(x=>{const q=x.q,open=!!SOPEN[x.k];put(w,el('section',{class:'mcard','data-sq':x.k},el('div',{class:'qrow',style:'margin:0'},mPill(ttl(x.t)),starBtn(true,()=>{delete STARS.questions[x.k];saveStars();render();return false;},'Remove star')),el('p',{style:'font-weight:700;margin:4px 0 12px',text:q.q}),el('div',{class:'opts'},...q.options.map((o,j)=>el('div',{class:'opt'+(open&&j===q.answer?' ok':'')},el('span',{class:'k'},open&&j===q.answer?mi('check',17):L[j]),el('span',{text:o})))),open?el('p',{class:'mlead',text:q.explanation}):null,el('div',{class:'two',style:'display:grid;grid-template-columns:1fr 1fr;gap:10px'},el('button',{type:'button',class:'btn sm soft',onclick:()=>{const y=scrollY;SOPEN[x.k]=!open;render();window.scrollTo(0,y);}},open?'Hide answer':'Show answer'),el('button',{type:'button',class:'btn sm',onclick:()=>go(x.t.id,'practice')},'Open chapter'))));});
  put(w,el('p',{class:'mnote',style:'text-align:center',text:STAB==='t'?'Tap the star at the top of any chapter to keep it here.':'Tap the star on any question to keep it here.'}));m.replaceChildren(w);}
var STAB='t',SOPEN={};

// ---------- Account, settings and sign-in
function dlMenu(){modal({title:'Download notes',body:'Save the notes of a subject as Word or PDF, or every question and result as Excel.',buttons:[{label:'Cancel',value:null},{label:'Excel',value:'x'},{label:'Word or PDF',value:'d',primary:true}]}).then(v=>{if(v)$(v==='x'?'#dlAll':'#dlDoc').click();});}
const mSwitch=(on,lab,fn)=>{const s=el('input',{type:'checkbox',class:'switch','aria-label':lab});s.checked=on;s.onchange=()=>fn(s.checked,s);return s;};
function timeLabel(t){const[h,m]=String(t||'20:00').split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'am':'pm'}`;}
function renderAccount(){const m=$('#main'),w=el('div',{class:'wrap'}),u=FB.user,cfg=!!window.FIREBASE_CONFIG;const dark=document.documentElement.getAttribute('data-theme')==='dark';
  const at=FB.synced?FB.synced.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'';const side=(ic,a,b,c)=>el('div',{style:'display:flex;gap:12px;align-items:center;margin-bottom:14px'},mTile(ic,c,'lg'),el('div',{style:'min-width:0'},el('strong',{style:'font-size:17px;overflow-wrap:anywhere',text:a}),el('div',{class:'mnote',id:c?'syncLine':null,style:'margin:0',text:b})));
  put(w,mBar('Account',goHome),el('section',{class:'mcard'},u?[side('cloud',u.email||u.displayName,(syncTick(),syncLine()),navigator.onLine?'good':'warn'),el('div',{class:'two',style:'display:grid;grid-template-columns:1fr 1fr;gap:10px'},el('button',{type:'button',class:'btn primary',onclick:()=>ssNow(true).then(()=>view==='account'&&render())},'Sync now'),el('button',{type:'button',class:'btn',onclick:()=>accountMenu(u)},'Manage'))]:
      [side('cloud',FB.error?'Sync is off':'Not signed in','Progress is saved on this device only'),cfg&&!FB.error?el('button',{type:'button',class:'btn primary wide',onclick:()=>goView('signin')},'Sign in to sync'):null]),
    mHead('Whole app'),mRows(mRow({lead:mTile('type'),t:'Appearance',s:HUB.look.summary(),on:()=>goView('look')}),mRow({lead:mTile('spark'),t:'AI tutor',s:aiReady()?'Ready':'Optional, needs your own free Gemini or Groq key',on:()=>{openAI('',current);if(!aiReady())renderAI('settings');}}),mRow({lead:mTile('cloud'),t:'Backup and restore',s:HUB.backupNote(),on:goBackup}),isNative()||STANDALONE?null:mRow({lead:mTile('phone','mute'),t:'Install as an app',s:IOS?'In Safari: Share, then “Add to Home Screen”':'Its own icon and full screen',on:installApp})),mHead('This track: GK'),mRows(mRow({lead:mTile('cal'),t:'Plan and reminders',s:(PS.enabled?`${PS.len==='3'?'3':'6'}-month plan is on`:'Timetable is off')+' · '+(REM.on?'Reminder at '+timeLabel(REM.time):'Reminder off'),on:()=>goView('settings')}),mRow({lead:mTile('down','mute'),t:'Download notes',s:'Word, PDF or Excel',on:dlMenu})));m.replaceChildren(w);}
function renderSettings(){const m=$('#main'),w=el('div',{class:'wrap'}),can=CAN_SW||isNative();const tm=el('input',{type:'time',class:'field',style:'width:auto','aria-label':'Reminder time'});tm.value=REM.time;tm.disabled=!can;
  const rem=async(on,sw)=>{const ok=await setReminder(on,tm.value);if(ok)toast(on?`Daily reminder set for ${timeLabel(tm.value)}`:'Daily reminder off');render();};tm.onchange=()=>{if(REM.on)rem(true);};
  const rs=mSwitch(REM.on,'Daily reminder',rem);rs.disabled=!can;
  put(w,mBar('Plan and reminders',()=>goView('account')),mRows(mRow({lead:mTile('cal'),t:'Study plan',s:'Chapters, revisions and tests day by day',tag:'label',r:mSwitch(PS.enabled,'Study plan',v=>{PS.enabled=v;savePlan();toast(v?'Study plan is on':'Study plan is off');refreshPlanUI();})}),
    mRow({lead:mTile('bell'),t:'Daily reminder',s:can?'One message a day with what is left to do':'Works on your Study Hub website and in the Android app',tag:'label',r:rs})));
  if(can)put(w,el('section',{class:'mcard'},el('div',{style:'display:flex;align-items:center;justify-content:space-between;gap:12px'},el('strong',{text:'Remind me at'}),tm),el('button',{type:'button',class:'btn sm ghost',style:'margin:8px 0 0 -14px',onclick:async()=>{const ok=await setReminder(true,tm.value);if(ok){const x=reminderText();try{if(isNative())nativeTestNotif(x);else if(SWREG)SWREG.showNotification(x.title,{body:x.body,icon:'icons/icon-192.png',tag:'gk-test'});}catch(e){}toast('Test notification sent');}render();}},'Send a test')));
  if(PS.enabled)put(w,mHead('Length of the plan'),el('div',{class:'gk-plans',role:'radiogroup','aria-label':'Length of the plan',style:'margin:0 0 12px'},...['6','3'].map(n=>{const on=(PS.len==='3'?'3':'6')===n;return el('button',{type:'button',role:'radio','aria-checked':String(on),class:'lb-opt'+(on?' sel':''),onclick:async()=>{if(on)return;if(await ask(`Change to ${n} months?`,'Everything you ticked stays ticked. The plan continues with your next new chapter today.','Change')){setPlanLen(n);toast(n+'-month plan is on');refreshPlanUI();}}},el('strong',null,PLINFO[n][0],on?mi('check',20):null),el('span',{class:'mnote',style:'margin:0',text:PLINFO[n][1]}));})),
    el('button',{type:'button',class:'btn wide',style:'margin-bottom:14px',onclick:changeStart},`Change start date (${fmtD(PS.start,{day:'numeric',month:'short',year:'numeric'})})`));
  if(isNative())put(w,mHead('This phone'),mRows(mRow({lead:mTile('lock'),t:'Fingerprint lock',s:'Ask for your fingerprint, face or PIN when opening Study Hub',tag:'label',r:mSwitch(LOCK.on,'Fingerprint lock',(v,s)=>setLock(v,s))}),mRow({lead:mTile('phone','mute'),t:'Home-screen widget',s:'Long-press your home screen, then Widgets, then Study Hub'})));
  m.replaceChildren(w);}
async function googleSignIn(){const p=new FB.A.GoogleAuthProvider();try{await FB.A.signInWithPopup(FB.auth,p);}catch(e){const c=(e&&e.code)||'';if(/popup-blocked|operation-not-supported/.test(c))await FB.A.signInWithRedirect(FB.auth,p);else if(/unauthorized-domain/.test(c))tell('One more setting needed',`In Firebase: Authentication → Settings → Authorized domains → Add domain → ${location.hostname}`);else if(/popup-closed|cancelled-popup/.test(c))return;else tell('Sign-in failed',(e&&e.message)||'Please try again.');}}
async function emailAuth(v,email,pass){const A=FB.A;if(!email)return tell('Enter your email','Type your email address first.');
  try{if(v==='reset'){await A.sendPasswordResetEmail(FB.auth,email);return tell('Check your email',`A link to set a new password was sent to ${email}.`);}
    if(!pass)return tell('Enter your password',v==='new'?'Choose a password with at least 6 characters.':'Type the password for this account.');if(v==='new')await A.createUserWithEmailAndPassword(FB.auth,email,pass);else await A.signInWithEmailAndPassword(FB.auth,email,pass);toast('Signed in');}catch(e){authErr(e);}}
function renderSignIn(){const m=$('#main'),w=el('div',{class:'wrap'});if(FB.user){view='account';return renderAccount();}
  put(w,mBar('',()=>goView('account')),el('div',{class:'msign'},mLogo(),el('h1',{class:'mh1',style:'margin-top:10px',text:'Keep your progress safe'}),el('p',{text:'Use the same account on the website and in the Android app.'})));
  if(!FB.ready){put(w,el('p',{class:'mlead',style:'text-align:center',text:FB.error?'Sign-in could not load. Check your internet connection and open the app again.':'Getting sign-in ready…'}));m.replaceChildren(w);if(!FB.error)setTimeout(()=>{if(view==='signin'&&!mTyping())render();},900);return;}
  const em=el('input',{class:'field',type:'email',placeholder:'name@example.com',autocomplete:'email'}),pw=el('input',{class:'field',type:'password',placeholder:'Your password',autocomplete:'current-password'});const run=v=>emailAuth(v,em.value.trim(),pw.value);pw.addEventListener('keydown',e=>{if(e.key==='Enter')run('in');});
  if(!isNative())put(w,el('button',{type:'button',class:'btn primary wide',onclick:googleSignIn},'Continue with Google'),el('div',{class:'mor'},'or'));
  put(w,el('label',{class:'mlab'},'Email',em),el('label',{class:'mlab'},'Password',pw),el('button',{type:'button',class:'btn wide '+(isNative()?'primary':'soft'),onclick:()=>run('in')},'Sign in with email'),el('div',{style:'display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 14px'},el('button',{type:'button',class:'btn ghost',onclick:()=>run('new')},'New account'),el('button',{type:'button',class:'btn ghost',onclick:()=>run('reset')},'Forgot password')),
    el('p',{class:'mnote',style:'text-align:center',text:isNative()?'Do you use Google on the website? There, open Account, then Manage, then “Set app password”. Use that email and password here.':'In the Android app, use email and password.'}));m.replaceChildren(w);}
function renderAuth(){document.querySelectorAll('.mav').forEach(a=>a.replaceWith(mAv()));if(view==='signin'&&FB.user)goView('account');else if(view==='account'&&!document.querySelector('.modal-bg'))render();}
function renderBackup(){const m=$('#main'),w=el('div',{class:'wrap'}),f=t=>t?new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'never',ic=['bars','file','play','cal'];
  put(w,mBar('Backup and restore',()=>goView('account')),el('section',{class:'mcard'},el('div',{style:'display:flex;gap:12px;align-items:center;margin-bottom:14px'},mTile('cloud',BK.last?'good':'warn','lg'),el('div',null,el('strong',{style:'font-size:17px',text:BK.last?'Last backup':'No backup yet'}),el('div',{class:'mnote',style:'margin:0',text:BK.last?f(BK.last):FB.user?'Your progress is on this device and in your account':'Your progress is only on this device'}))),el('div',{class:'two',style:'display:grid;gap:10px'},el('button',{type:'button',class:'btn primary',onclick:bkSave},'Back up now'),el('button',{type:'button',class:'btn',onclick:bkPick},'Restore from a file'))),
    isNative()?mRows(mRow({lead:mTile('redo'),t:'Automatic daily backup',s:`In Documents/GKHub/auto, last 7 days. Last: ${f(BK.lastAuto)}`,tag:'label',r:mSwitch(BK.auto,'Automatic daily backup',v=>{BK.auto=v;lsSet('gk-backup',BK);toast(v?'Automatic backup on':'Automatic backup off');})})):'',
    mHead('What is saved'),mRows(...bkStats(bkData().data).split(' · ').reduce((a,x)=>{if(/^\d+ news/.test(x)&&a.length)a[a.length-1]+=' · '+x;else a.push(x);return a;},[]).map((x,i)=>mRow({lead:mTile(ic[i]||'file'),t:x}))),
    el('section',{class:'mcard'},el('strong',{text:'Moving to a new phone?'}),el('p',{class:'mlead',style:'margin:4px 0 0',text:'Copy the backup file there, install the app and choose “Restore from a file”.'})),el('p',{class:'mnote',text:isNative()?'Uninstalling the app deletes its data. Back up first.':'Clearing the browser data starts you from zero. Back up first, and keep one copy on another device.'}));m.replaceChildren(w);}

// ---------- Home
function weekStrip(){const td=pToday(),dow=(new Date().getDay()+6)%7,days=studyDays(),box=el('div',{class:'mweek'});for(let i=0;i<7;i++){const ds=pAdd(td,i-dow),on=days.has(ds),d=pParse(ds);put(box,el('div',{class:(on?'on ':'')+(i===dow?'now':'')},fmtD(ds,{weekday:'short'}),el('i',{'aria-label':on?'Studied':null},on?mi('check',15):String(d.getDate()))));}return box;}
const LIC={map:['map','acc'],caps:['column','warn'],fal:['bulb','acc'],myth:['quest','warn'],news:['news','mute']};
function homeTask(it){const st=itemStatus(it),dn=st==='done',l=LIC[it.go]||['play','acc'];return mRow({lead:dn?mTile('check','good'):it.type==='rev'?mTile('redo','warn'):it.type==='test'?mTile('quest','bad'):it.type==='lab'?mTile(l[0],l[1]):mTile('learn'),t:it.type==='rev'?'Revise: '+itTitle(it):itTitle(it),s:dn?'Done':it.type==='new'?itSub(it):`${it.topic?topicDoc(it.topic):ITK[it.type]} · ${itemMins(it)} min`,sc:dn?'good':null,cls:dn?'done':null,r:dn?null:undefined,on:()=>openItem(it)});}
// ---------- Home on a day with no chapter to read: it says so and names the next chapter, and does not offer to read ahead
function homeIdle(n,tp,its,left,raw){const all=raw>=0&&its.length&&!left.length;
  return el('section',{class:'mcard hidle o2'},el('div',{class:'hidle-h'},mTile(all?'check':'cal',all?'good':'mute','lg'),el('div',null,el('strong',{text:raw<0?'Your plan has not started yet':all?'All done for today':its.length?'No new chapter today':'Nothing to study today'}),
    el('p',{class:'mnote',style:'margin:2px 0 0',text:`Next chapter on ${fmtD(pAdd(PS.start,effOff(n)))}: ${ttl(tp)}`}))));}
// ---------- Learn: the way into Practise, now that it has no tab of its own
function learnTop(){const h=mTop('Learn','',true),a=h.querySelector('.mtop-a'),b=el('button',{type:'button',class:'mib lt-pr',title:'Practise','aria-label':'Practise',onclick:()=>goPractise()},mi('play',20),el('span',{text:'Practise'}));a.insertBefore(b,a.querySelector('.mav'));return h;}
function renderHome(){const m=$('#main'),w=el('div',{class:'wrap wide home3'}),on=PS.enabled,raw=on?todayOff():0,t0=Math.max(raw,0),its=on?itemsOn(t0):[],left=its.filter(i=>!isDone(i));
  const nw=on?PITEMS.filter(i=>i.type==='new').sort((a,b)=>effOff(a)-effOff(b)):[],learned=nw.filter(isDone).length,today=left.find(i=>i.type==='new'),over=nw.find(i=>!isDone(i)&&effOff(i)<t0),last=TOPICS.find(t=>t.id===lsGet('gk-last',''));
  let tp,lab,idle=null;const pick1=(i,l)=>{tp=TOPICS.find(t=>t.id===i.topic);lab=l;};if(over)pick1(over,'Next chapter');else if(today)pick1(today,'Today’s chapter');else if(last&&(READPOS[last.id]||{}).p<0.9&&!chDone(last)){tp=last;lab='Continue reading';}else{const n=nw.find(i=>!isDone(i));if(n){pick1(n,'');idle=n;}else{tp=last||TOPICS[0];lab='Read again';}}
  const st=streakDays(),fresh=!store.attempts.length&&!Object.keys(PS.done||{}).length,li=learnItem(tp.id),started=(READPOS[tp.id]||{}).p>.04;
  put(w,fresh&&raw>=0?mTop('Welcome to Study Hub',on?`Day ${t0+1}`:greet()):mTop(on?(raw<0?'Starts '+fmtD(PS.start,{day:'numeric',month:'short'}):`Day ${t0+1} of ${Math.max(planEnd()+1,t0+1)}`):'Study Hub',greet()+(st>1?` · ${st}-day streak`:'')));{const sn=on?shiftNote():null;if(sn)put(w,sn);}
  const hero=idle&&!fresh?homeIdle(idle,tp,its,left,raw):el('section',{class:'mhero o2'},el('div',{class:'mhero-t'},el('span',{text:fresh?'Start here':lab}),el('span',{text:`${readMins(tp)} min`})),el('div',null,el('h2',{text:ttl(tp)}),el('p',{class:'d',text:fresh?'Finish this chapter and your scores, streak and revisions will start to appear.':tp.doc})),
    el('div',{class:'mhero-a'},el('button',{type:'button',onclick:()=>go(tp.id,'notes')},started?'Continue reading':fresh?'Read my first chapter':'Start reading'),li&&!isDone(li)&&!fresh?el('button',{type:'button',class:'ck',title:'Mark as done','aria-label':'Mark this chapter as done',onclick:()=>{const snap=planSnap();toggleDone(li,true);undoToast('Chapter done ✓',snap);}},mi('check',22)):null,on&&li&&PITEMS.includes(li)&&!isDone(li)?el('button',{type:'button',class:'ck',title:'Move to another day','aria-label':'Move to another day',onclick:()=>moveItem(li)},mi('dots',22)):null));
  const rest=its.filter(i=>!(i.type==='new'&&i.topic===tp.id)).sort((a,b)=>isDone(a)-isDone(b)),game=mRow({lead:mTile('map','warn'),t:'Map quiz',s:fresh?'A quick game to warm up':'A quick round, about 3 minutes',r:mGo('Play'),on:()=>goLabs('map')});
  const tasks=el('div',{class:'o3'},mHead(fresh?'Then try':its.length?(raw<0?'Day 1':'Today’s tasks'):on?'Nothing planned today':'Play',!fresh&&its.length?`${its.length-left.length} of ${its.length} done`:''),mRows(...(rest.length?rest.map(it=>itemRow(it,{})):[game])));
  if(on)homePlanTasks(tasks);
  const weak=null;
  const rm=fresh&&!REM.on&&(CAN_SW||isNative())?el('div',{class:'o5'},mRows(mRow({lead:mTile('bell','mute'),t:'Get a daily reminder',s:'Choose a time that suits you',r:mGo('Set up'),on:()=>goView('settings')}))):null;
  put(w,el('div',{class:'h3-g'},el('div',{class:'h3-l'},hero,tasks,weak),el('div',{class:'h3-r'},fresh||on?null:el('section',{class:'mcard wk o1'},el('strong',{class:'mweek-t',text:st?`${st}-day streak`:'This week'}),weekStrip()),on?homePlanCal():null,rm,false?el('section',{class:'mcard desk'},el('div',{style:'display:flex;justify-content:space-between;margin-bottom:10px'},el('strong',{text:'Chapters learned'}),el('span',{class:'mnote',style:'margin:0',text:`${learned} of ${nw.length}`})),mProg(nw.length?learned/nw.length*100:0,'Chapters learned')):null)));m.replaceChildren(w);}
function renderTopic(){const t=TOPICS.find(x=>x.id===current),m=$('#main'),w=el('div',{class:'wrap'+(tab==='notes'?' wide':'')});
  if(tab!=='notes'){put(w,...header(t));if(tab==='interview')interviewTab(t,w);else practiceTab(t,w);m.replaceChildren(w);return;}
  const rec=store.notes[t.id]||{},body=el('div',{class:'notes-body',id:'notesBody','data-doc':t.doc}),col=el('div',{style:'min-width:0'}),g=el('div',{class:'ch-g'},col);if(rec.html)body.append(cleanHTML(rec.html));else body.append(renderNotes(t));
  bindNotes(body,t.id);hydrateDiagrams(body,t.id);edSetup(body,t.id);body.addEventListener('input',()=>saveBody(t.id,body));body.addEventListener('click',modeTap);body.style.zoom=String(lsGet('gk-fs',1));
  const ta=el('textarea',{placeholder:'Your own notes, examples, questions to ask…','aria-label':'My notes'});ta.value=rec.mine||'';ta.addEventListener('input',()=>{noteRec(t.id).mine=ta.value;persistNote(t.id);});
  const mineBox=(rec.mine||'').trim()?el('div',{class:'mine mine-end'},el('h4',{text:'My notes'}),ta):null;const qq=query.trim().toLowerCase();put(col,...header(t),chapterBar(t));
  if(qq.length>=2){const n=markHits(body,qq);if(n&&window.__scrollHit){window.__scrollHit=false;setTimeout(()=>{const h=body.querySelector('.hit');if(h){h.scrollIntoView({block:'center'});window.__hi=0;}},60);}if(n)put(col,el('div',{class:'hitbar'},el('span',null,el('strong',{text:n+' match'+(n>1?'es':'')}),` for “${query.trim()}” in this chapter`),el('button',{class:'btn sm',onclick:()=>{const hs=[...body.querySelectorAll('.hit')];window.__hi=((window.__hi||-1)+1)%hs.length;hs[window.__hi].scrollIntoView({behavior:'smooth',block:'center'});}},'Next match'),el('button',{class:'btn sm ghost',onclick:()=>{query='';$('#search').value='';renderList();render();}},'Clear search')));}
  put(col,body);{const sc=sayCard(t.id);if(sc)put(col,sc);}if(mineBox)put(col,mineBox);put(col,chapterEnd(t));put(w,g);m.replaceChildren(w);g.append(chapterSide(t));}
function renderInterviewHub(){const m=$('#main'),w=el('div',{class:'wrap iv'});put(w,mBar('Explain it',()=>goLearn()),el('p',{class:'mlead',text:'Answer aloud first, then compare with the example. One question for each chapter.'}));
  if(IQ&&IQ.running)put(w,el('section',{class:'mcard'},el('div',{class:'qrow',style:'margin:0'},el('strong',{text:`Writing ${Math.min(IQ.i+1,IQ.ids.length)} of ${IQ.ids.length}`}),el('button',{class:'btn sm',onclick:stopIntvQueue},'Stop')),el('p',{class:'mnote',text:IQ.cur||''}),mProg(IQ.i/IQ.ids.length*100,'Writing questions')));
  else if(IQ&&IQ.fail.length)put(w,el('section',{class:'mcard'},el('strong',{text:`${IQ.fail.length} chapter${IQ.fail.length>1?'s':''} could not be written`}),...IQ.fail.map(f=>el('p',{class:'mnote',text:`${f.t.title}: ${f.msg}`})),el('button',{class:'btn sm',onclick:()=>runIntvQueue(IQ.fail.map(f=>f.t.id))},'Try again')));
  const miss=TOPICS.filter(t=>!INTV[t.id]);if(miss.length&&aiReady()&&!(IQ&&IQ.running))put(w,el('button',{class:'btn soft wide',onclick:()=>runIntvQueue(miss.slice(0,30).map(t=>t.id))},`Write questions with AI for ${Math.min(30,miss.length)} chapter${miss.length>1?'s':''}`));
  DOCS.forEach(d=>{const ts=TOPICS.filter(t=>t.doc===d.name);if(!ts.length)return;const n=ts.reduce((s,t)=>s+(INTV[t.id]?INTV[t.id].questions.length:0),0);put(w,mHead(d.name,`${n} question${n===1?'':'s'}`),mRows(...ts.map(t=>mRow({lead:mTile('mic',INTV[t.id]?'acc':'mute'),t:ttl(t),s:IQ&&IQ.running&&IQ.ids[IQ.i]===t.id?'Writing…':INTV[t.id]?'30 seconds':'No question yet',on:()=>go(t.id,'interview')}))));});m.replaceChildren(w);}
addEventListener('scroll',()=>{const e=document.getElementById('chEnd');document.body.classList.toggle('at-end',!!e&&e.getBoundingClientRect().top<innerHeight);},{passive:true});

applyCustom();{const h=location.hash.slice(1);if(h&&TOPICS.some(t=>t.id===h))current=h;}
if(location.hash==='#import')view='import';
else if(location.hash==='#starred')view='starred';
else if(location.hash==='#interview')view='home';
else if(!location.hash||location.hash==='#home'||location.hash==='#timetable')view='home';
else if(!TOPICS.some(t=>t.id===location.hash.slice(1))&&location.hash!=='#starred'&&location.hash!=='#import'&&location.hash!=='#interview')view='home';
if(location.hash==='#progress')view='progress';if(location.hash==='#labs')view='labs';if(['#learn','#account','#settings','#signin','#look'].includes(location.hash))view=location.hash.slice(1);if(location.hash==='#backup')view='backup';
try{window.HUB_API={themed:()=>{paintTheme();const nb=document.getElementById('notesBody');if(nb)nb.querySelectorAll('figure.diagram').forEach(f=>{if(f.getAttribute('data-kind')==='mermaid')renderFigure(f);});},view:()=>view,payload:()=>reminderPayload(),wdays:()=>widgetDays()};}catch(e){}
REALM.onClose(()=>{if(saveRun){clearTimeout(saveTimer);saveRun();}if(typeof TP!=='undefined'&&TP)stopListen(true);});
REALM.onLeave(()=>{const ns=Object.keys(SST).filter(n=>SST[n]);ns.forEach(n=>{clearTimeout(SST[n]);SST[n]=0;});if(ns.length)return Promise.all(ns.map(n=>ssSync(n).catch(()=>{})));});REALM.onDead(ssStop);
renderList();render();renderNav();initRuntime();
});
