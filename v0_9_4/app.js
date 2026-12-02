import {VERSION,copy,today,plus,monthsBefore,newSubject,addMaster,blankTask,duplicate,cleanRange,isDay,insertActive,ordered,move,reminder,transition,confirmation,setConsult,resolveConsult,makeBackup} from "./model.js";
import {openStore,Conflict} from "./storage.js";
import {validateBackup} from "./validation.js";
import {esc,att,icon,btn,ask,choice,confirmAction,download,card,layoutChecks} from "./ui.js";
import {home,detail,calendar,archive,archiveResults} from "./screens.js";
import {makeEditor,editorView,refreshDateButtons,editAction,regenerate,fieldInput} from "./editor.js";
import {settings,masterDialog} from "./settings.js";
const $=sel=>document.querySelector(sel),main=$("#main"),message=$("#error");
const s={view:"home",id:"",origin:"home",returnTo:"home",panel:"",rest:false,moreSteps:"",week:0,overdue:false,showDone:false,
  settingsTab:"masters",expanded:"",cutoff:"6",clean:null,restore:null,filter:{query:"",subject:"",period:"",from:"",until:""},cursors:[null]};
Object.assign(s,{homeExpanded:new Map(),homeMore:new Set(),homeNarrow:false,homeSection:"priority",homeFirst:null,homeJumpUntil:0});
let store,data,editor=null,pending=null,undo=null,busy=false,locked=false,run=0,toastTimer,importSeq=0;
let appliedDay=today(),refreshingDay=false,loading=0;
const saveStatus=text=>{$("#save").textContent=text;};
function error(text,buttons=""){message.innerHTML=`<div class="notice"><p>${esc(text)}</p>${buttons}</div>`;message.hidden=false;}
function clearError(){message.hidden=true;message.textContent="";}
function dismissToast(){
  clearTimeout(toastTimer);
  // An uncommitted undo may only be retried while the original offer is live.
  if(undo && pending?.undoOffer===undo && !busy){
    pending=null;clearError();saveStatus("保存済み");
  }
  undo=null;
  const t=$("#toast");t.hidden=true;t.replaceChildren();
}
function toast(text,offer=null){
  dismissToast();
  const t=$("#toast");
  if(offer && offer.rev===data.rev){
    undo={...offer,expires:Date.now()+30000};
    const v=String(undo.rev);
    t.innerHTML="<span>"+esc(text)+"</span>"+btn("undo","元に戻す",{v})+
      btn("dismissUndo","×",{v,cl:"toast-close",extra:'aria-label="閉じる"'});
  }else t.textContent=text;
  t.hidden=false;
  const timer=setTimeout(()=>{if(toastTimer===timer)dismissToast();},undo?30000:6500);
  toastTimer=timer;
}
function errorUI(e){
  if(pending){const conflict=e instanceof Conflict;
    saveStatus("未保存");error(conflict?e.message:"保存できませんでした。変更内容は画面に保持しています。空き容量などを確認して再試行できます。",
      (conflict?"":btn("retry","再試行"))+btn("rescue","未保存分を書き出す")+btn("reloadData","最新の内容を読み直す"));return;}
  error(e.message||"操作を完了できませんでした。",btn("closeError","閉じる"));
}
function notice(text,unusable){if(unusable){locked=true;saveStatus("読み直しが必要");}error(text,btn("rescue","入力内容を書き出す")+btn("reopen","再読込"));}
function currentTask(id){return data.task&&data.task.id===id?data.task:[...(data.active||[]),...(data.waiting||[]),...(data.rows||[]),...(data.overdue||[]),...(data.items||[])].find(t=>t.id===id);}
let actionElement=null,pinnedSection=null,headingOffset=16,layoutFrame=0;
function controlSelector(el){
  const attrs=["data-act","data-id","data-v","data-field","data-step-label","id","name"].filter(k=>el.hasAttribute(k));
  return attrs.length?el.tagName+attrs.map(k=>"["+k+"="+'"'+CSS.escape(el.getAttribute(k))+'"'+"]").join(""):null;
}
function recordSelector(el){
  if(el.dataset.card)return '[data-card="'+CSS.escape(el.dataset.card)+'"][data-context="'+CSS.escape(el.dataset.context)+'"]';
  if(el.dataset.entry)return '[data-entry="'+CSS.escape(el.dataset.entry)+'"]';
  return null;
}
function bookmark(){
  const el=document.activeElement;
  if(!el||!main.contains(el))return null;
  const selector=controlSelector(el);
  if(!selector)return null;
  const section=el.closest(".home-area"),row=el.closest("[data-card],[data-entry]");
  const path=[section?"#"+section.id:"",row?recordSelector(row):"",selector].filter(Boolean).join(" ");
  return {selector:path,at:typeof el.selectionStart==="number"?el.selectionStart:null};
}
function homeNarrow(){
  const css=getComputedStyle(main),rootSize=parseFloat(getComputedStyle(document.documentElement).fontSize);
  return main.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)<66.5*rootSize;
}
function markHomeSection(key){
  s.homeSection=key;
  for(const b of main.querySelectorAll(".home-nav-button")){
    const on=b.dataset.v===key;
    b.classList.toggle("selected",on);
    if(on)b.setAttribute("aria-current","location");else b.removeAttribute("aria-current");
  }
}
function syncHomeSection(){
  if(s.view!=="home"||drag||Date.now()<s.homeJumpUntil)return;
  let key="priority";
  for(const area of main.querySelectorAll(".home-area")){
    if(area.querySelector("h2").getBoundingClientRect().top>headingOffset+2)break;
    key=area.dataset.homeSection;
  }
  if(key!==s.homeSection)markHomeSection(key);
}
function forgetJump(){pinnedSection=null;s.homeJumpUntil=0;}
function jumpHome(key,smooth){
  const title=main.querySelector("#home-"+CSS.escape(key)+" h2");
  if(!title)return;
  pinnedSection=key;
  markHomeSection(key);
  const animate=smooth&&!reducedMotion();
  s.homeJumpUntil=animate?Date.now()+900:0;
  if(smooth)title.focus({preventScroll:true});
  window.scrollTo({top:window.scrollY+title.getBoundingClientRect().top-headingOffset,behavior:animate?"smooth":"instant"});
}
// Only adjust the shortfall after the final heading. The backup notice and the
// bottom inset already contribute usable scroll distance.
function homeTail(){
  const content=main.querySelector(".home-content");
  if(!content)return;
  const areas=content.querySelectorAll(".home-area"),last=areas[areas.length-1].querySelector("h2");
  headingOffset=s.homeNarrow?main.querySelector(".home-nav").getBoundingClientRect().height+8:16;
  main.style.setProperty("--home-heading-offset",headingOffset+"px");
  const tail=parseFloat(main.style.getPropertyValue("--home-tail"))||0;
  const after=content.getBoundingClientRect().bottom-last.getBoundingClientRect().top-tail+parseFloat(getComputedStyle(main).paddingBottom);
  // Root scrolling is clamped against the layout viewport, even during pinch zoom.
  const needed=Math.max(0,Math.ceil(document.documentElement.clientHeight-headingOffset-after));
  if(needed!==tail)main.style.setProperty("--home-tail",needed+"px");
}
function layoutHomeChecks(){
  let tasks;
  layoutChecks(main,s.homeNarrow,id=>{
    if(!tasks)tasks=new Map(data.active.map(t=>[t.id,t]));
    return tasks.get(id);
  });
}
function alignFab(){
  const fab=$("#fab");
  if(fab.hidden)return;
  fab.dataset.layout=main.dataset.layout;
  const content=main.querySelector(s.view==="home"?".home-content":".page-title");
  if(content)fab.style.setProperty("--fab-right",Math.max(0,document.documentElement.clientWidth-content.getBoundingClientRect().right)+"px");
}
// Rebind using section + item ID, since the same task can appear in consultation
// and priority. Prefer the operated control even in browsers that do not focus
// tapped buttons. If its row disappears, keep a nearby surviving item in view.
function captureHome(){
  if(s.view!=="home"||main.dataset.screen!=="home"||drag)return null;
  const visible=el=>{
    if(!el||!main.contains(el))return false;
    const r=el.getBoundingClientRect();
    return r.bottom>0&&r.top<innerHeight;
  };
  let el=visible(actionElement)&&actionElement.closest(".home-area")?actionElement:null;
  if(!el){
    const box=main.querySelector(".home-content")?.getBoundingClientRect();
    if(box)el=document.elementFromPoint(box.left+box.width/2,Math.min(headingOffset+24,innerHeight/2));
  }
  const area=el?.closest(".home-area");
  const candidates=[];
  if(area){
    const row=el.closest("[data-card],[data-entry]"),scope="#"+area.id;
    const add=(selector,node,near=false)=>{
      if(node)candidates.push({selector,top:node.getBoundingClientRect().top,near});
    };
    const record=row?recordSelector(row):null;
    const control=el.closest("[data-act]");
    if(row&&control?.dataset.act==="toggleCard"&&row.getBoundingClientRect().top>=0)add(scope+" "+record,row);
    if(control)add([scope,record,controlSelector(control)].filter(Boolean).join(" "),control);
    if(row){
      add(scope+" "+record,row);
      const neighbor=row.nextElementSibling||row.previousElementSibling;
      if(neighbor&&recordSelector(neighbor))add(scope+" "+recordSelector(neighbor),row,true);
    }
    add(scope+" h2",area.querySelector("h2"),true);
    const neighbor=area.previousElementSibling||area.nextElementSibling;
    if(neighbor?.matches(".home-area"))add("#"+neighbor.id+" h2",area.querySelector("h2"),true);
  }
  return {y:scrollY,candidates};
}
function restoreHome(anchor){
  if(!anchor||s.view!=="home"||drag)return;
  for(const point of anchor.candidates){
    const el=main.querySelector(point.selector);
    if(!el)continue;
    const top=point.near?Math.min(Math.max(point.top,headingOffset),innerHeight-56):point.top;
    const diff=el.getBoundingClientRect().top-top;
    if(Math.abs(diff)>0.5)window.scrollBy({top:diff,behavior:"instant"});
    return;
  }
  if(Math.abs(scrollY-anchor.y)>0.5)window.scrollTo({top:anchor.y,behavior:"instant"});
}
function resizeLayout(){
  layoutFrame=0;
  if(!data||drag||!["home","calendar"].includes(s.view)||main.dataset.screen!==s.view)return;
  const narrow=homeNarrow();
  if(s.view==="home"){
    if(narrow!==s.homeNarrow)paint();
    else{layoutHomeChecks();homeTail();}
    if(pinnedSection)jumpHome(pinnedSection,false);
  }else main.dataset.layout=narrow?"compact":"wide";
  alignFab();
}
function queueLayout(){if(!layoutFrame)layoutFrame=requestAnimationFrame(resizeLayout);}
window.addEventListener("scroll",syncHomeSection,{passive:true});
for(const event of ["wheel","touchstart","pointerdown","keydown"])window.addEventListener(event,forgetJump,{passive:true,capture:true});
window.addEventListener("resize",queueLayout);
window.visualViewport?.addEventListener("resize",queueLayout);
document.fonts?.addEventListener("loadingdone",queueLayout);
if(typeof ResizeObserver!=="undefined"){
  let width;
  new ResizeObserver(([entry])=>{
    if(entry.contentRect.width===width)return;
    width=entry.contentRect.width;queueLayout();
  }).observe(main);
}
function paint(keep=true){
  if(!data)return;
  const focus=keep?bookmark():null,anchor=keep?captureHome():null;
  main.dataset.screen=s.view;
  if(["home","calendar"].includes(s.view))main.dataset.layout=homeNarrow()?"compact":"wide";
  switch(s.view) {
    case "home":{s.homeNarrow=main.dataset.layout==="compact";const first=ordered(data.active,data.prefs)[0]?.id||null;if(first!==s.homeFirst){if(s.homeFirst)s.homeExpanded.delete("priority:"+s.homeFirst);if(first)s.homeExpanded.delete("priority:"+first);s.homeFirst=first;}main.innerHTML=home(s,data);if(!main.querySelector("#home-"+s.homeSection))markHomeSection("priority");break;}
    case "calendar":main.innerHTML=calendar(s,data);break;
    case "history":main.innerHTML=archive(s,data);break;
    case "masters":case "data":main.innerHTML=settings(s,data);break;
    case "task":main.innerHTML=data.task?detail(s,data.task):"<h1>課題が見つかりません</h1>"+btn("back","戻る");break;
    case "edit":main.innerHTML=editorView(editor,data.prefs);break;
  }
  $("#fab").hidden=!["home","calendar"].includes(s.view);
  if(s.view==="home"){layoutHomeChecks();homeTail();}
  alignFab();
  const parent=["task","edit"].includes(s.view)?s.origin:s.view;
  document.querySelectorAll("nav [data-act=nav]").forEach(b=>{if(b.dataset.v===parent)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  $("#more").classList.toggle("current",["masters","data","history"].includes(parent));
  document.title=(main.querySelector("h1")||main).textContent.slice(0,70)+" | 課題サポート";
  if(focus){const el=main.querySelector(focus.selector);if(el){el.focus({preventScroll:true});if(focus.at!==null&&el.setSelectionRange)try{el.setSelectionRange(focus.at,focus.at);}catch{}}}
  if(anchor){restoreHome(anchor);syncHomeSection();}
  if(editor && editor.dirty && !pending && !locked)saveStatus("編集中（未保存）");
}
function historyFilter(day=today()){
  const f=s.filter;
  return {query:f.query,subject:f.subject,from:f.period==="range"?f.from:f.period?plus(day,1-Number(f.period)):"",until:f.period==="range"?f.until:f.period?day:"",cursor:s.cursors[s.cursors.length-1]};
}
async function load(focus=false){
  const token=++run,day=today();loading=token;
  try{
    let next;
    switch(s.view){
      case "masters":case "data":next=await store.stats();break;
      case "calendar":next=await store.calendar(plus(day,s.week*7),s.showDone,day);next.day=day;break;
      case "history":next=await store.archive(historyFilter(day));break;
      case "task":next=await store.task(s.id);break;
      case "edit":next=editor.original?await store.task(editor.original.id):await store.home();break;
      default:next=await store.home();
    }
    if(token!==run)return;
    data=next;paint(!focus);if(focus){main.focus({preventScroll:true});window.scrollTo(0,0);}
    if(!pending&&!locked)saveStatus(editor&&editor.dirty?"編集中（未保存）":"保存済み");
  }finally{
    if(loading===token){loading=0;queueDayCheck();}
  }
}
function closeMenu(focus=false){$("#menu").hidden=true;$("#more").setAttribute("aria-expanded","false");if(focus)$("#more").focus();}
async function mayLeave(){
  if(pending||locked)return false;
  if(editor&&editor.dirty)return confirmAction("入力を破棄しますか？","確定していない課題の入力内容が消えます。","破棄する",true);
  return true;
}
async function navigate(view,id="",force=false) {
  if(!force&&!await mayLeave())return;
  if(!["task","edit"].includes(view))s.origin=view;
  if(view==="home"&&s.view!=="home"){s.homeExpanded.clear();s.homeMore.clear();s.homeSection="priority";s.homeFirst=null;s.homeJumpUntil=0;}s.view=view;s.id=id;if(view!=="edit")editor=null;
  if(view!=="data"){importSeq++;s.clean=null;s.restore=null;}
  forgetJump();closeMenu();clearError();await load(true);
}
async function save(change,after,expected=data.rev,undoOffer=null){
  if(pending||busy||locked)return;
  pending={expected,change:change.replace?{replace:change.replace}:copy(change),after,undoOffer};
  await tryWrite();
}
async function tryWrite(){
  if(!pending||busy||locked)return;
  if(pending.undoOffer && (pending.undoOffer!==undo || Date.now()>=undo.expires)){
    dismissToast();pending=null;clearError();saveStatus("保存済み");return;
  }
  const op=pending;busy=true;saveStatus("保存中…");clearError();const n=++run;
  let rev;
  try{rev=await store.write(op.expected,op.change);}
  catch(e){
    busy=false;
    if(e instanceof Conflict){
      if(op.undoOffer){pending=null;saveStatus("読み直しが必要");}
      dismissToast();report(e);
    }else if(op.undoOffer && (op.undoOffer!==undo || Date.now()>=undo.expires)){
      pending=null;dismissToast();saveStatus("保存済み");errorUI(e);
    }else errorUI(e);
    return;
  }
  pending=null;dismissToast();busy=false;
  if(n!==run)return;
  if(data)data.rev=rev;
  try{if(op.after)await op.after(rev);else await load();}
  catch(e){saveStatus("保存済み");error("保存は完了しました。画面を読み直してください。",btn("reloadData","読み直す"));return;}
  finally{queueDayCheck();}
}
async function beginEdit(source=null,clone=false){
  if(!await mayLeave())return;
  if(!source&&!data.prefs.subjects.some(x=>x.visible&&!x.removed)){await navigate("masters");toast("先に使う教科を設定してください");return;}
  const previous=s.view;
  if(!["task","edit"].includes(previous))s.origin=previous;
  s.returnTo=previous==="task"?"task":s.origin;s.returnId=source?source.id:"";
  editor=makeEditor(source?(clone?duplicate(source):copy(source)):blankTask(),source&&!clone?copy(source):null);
  s.view="edit";s.id=editor.task.id;
  // Bind a draft to the revision of its source. Never adopt a newer revision while retaining older fields.
  const previousRev=data.rev;const fresh=await store.home();
  if(previousRev!==fresh.rev){s.view=previous;editor=null;await load();throw new Conflict();}
  data=fresh;clearError();paint(false);main.focus({preventScroll:true});window.scrollTo(0,0);
}
function invalid(zone,text){
  editor.error=text;editor.invalid=zone;paint(false);
  const block=main.querySelector("[data-zone="+zone+"]");if(block){block.scrollIntoView({block:"center"});(block.querySelector("input,button,select")||block).focus({preventScroll:true});}
}
async function submit(first){
  const e=editor,t=copy(e.task),p=copy(data.prefs),old=e.original;
  if(!t.subjectId)return invalid("subject","教科を選んでください。");
  t.bookName=t.bookName.trim();t.detail=t.detail.trim();if([t.bookName,t.detail].filter(Boolean).join(" ").length>321)return invalid("book","課題名は321文字までです。");if(!t.bookName)return invalid("book","教材を選ぶか、課題名を入力してください。");
  try{t.range=cleanRange(t.range);}catch(err){return invalid("range",err.message);}
  if(e.auto&&JSON.stringify(t.range)!==e.rangeStamp){
    try{if(!await regenerate(e))return; t.steps=copy(e.task.steps);paint();}catch(err){return invalid("steps",err.message);}
  }
  t.steps.forEach(x=>{x.label=x.label.trim();});if(t.steps.some(x=>!x.label))return invalid("steps","空のチェック項目に名前を入力するか、項目を削除してください。");
  if(!isDay(t.due))return invalid("due","提出期限を選んでください。");
  if(t.due<today()&&(!old||old.due!==t.due)&&!await confirmAction("過去の期限で保存しますか？","提出期限は "+t.due+" です。","この期限で保存"))return;
  const stamp=new Date().toISOString();
  if(!old){t.createdDay=today();t.createdAt=stamp;insertActive(p,data.active,t,first);if(!p.firstDay)p.firstDay=t.createdDay;}
  else{
    if(t.due!==old.due)t.previousDue={day:old.due,at:stamp};
    if(t.state!=="active" && t.steps.some(x=>!old.steps.some(y=>y.id===x.id))){
      const a=await ask("新しいチェック項目が加わります","<p>この課題を取り組む課題に戻しますか？</p>",[choice("stay","今の状態を保つ"),choice("active","取り組む課題に戻す","primary")]);
      if(a.answer==="cancel")return;if(a.answer==="active")transition(t,"active",p,data.active);
    }
  }
  t.updatedAt=stamp;
  await save({put:[t],prefs:p},async()=>{editor=null;await navigate(old?"task":s.origin,old?t.id:"",true);toast(old?"変更を保存しました":"課題を登録しました");});
}
async function changeState(id,target){
  const prev=currentTask(id);if(!prev)return;
  const expected=data.rev,oldPrefs=copy(data.prefs),p=copy(oldPrefs),t=copy(prev);
  const label=target==="active"?"取り組む課題に戻す":target==="waiting"?"提出待ちにする":t.state==="waiting"?"提出した":"完了にする";
  const why=confirmation(t,target);
  if(why&&!await confirmAction(label+"前に確認",why,label))return;
  // Some screens deliberately do not load all active tasks. Re-read the rank input at the same revision.
  let active=data.active;
  if(!active){const snap=await store.home();if(snap.rev!==expected)throw new Conflict();active=snap.active;}
  transition(t,target,p,active);
  const change={put:[t],prefs:p};
  if(target==="waiting")change.additionField="waitingAddedAt";
  await save(change,async rev=>{
    if(s.view==="task")await navigate(s.origin,"",true);else await load();
    toast(target==="done"?"完了として記録しました":target==="waiting"?"提出待ちにしました":"取り組む課題に戻しました",
      {rev,task:prev,mode:oldPrefs.mode,order:oldPrefs.order});
  },expected);
}
async function undoState(revision){
  const u=undo;
  if(!u || revision!==String(u.rev))return;
  if(Date.now()>=u.expires){dismissToast();return;}
  if(u.rev!==data.rev){dismissToast();throw new Conflict();}
  const change=u.task?{put:[u.task]}:{};
  if(u.mode)change.prefs={...data.prefs,mode:u.mode,order:u.order};
  await save(change,async()=>{await load();toast("元に戻しました");},u.rev,u);
}
async function editNote(id,type){
  const prev=currentTask(id),t=copy(prev),expected=data.rev;
  const consult=type==="consult",key=consult?"consultNote":"memo",max=consult?2000:8000;
  const heading=consult?"相談":t.memo?"メモを編集":"メモを追加";
  const txt=consult?"分からないことや困っていることを記録しておきましょう。":"URLはそのまま、名前付きリンクは [名前](https://…) と書けます。";
  const res=await ask(heading,`<p>${txt}</p><label>${consult?"相談内容（任意）":"補足・メモ"}<textarea name="note" rows="5" maxlength="${max}" autofocus>${esc(t[key])}</textarea></label>`,[choice("ok",consult&&!t.consult?"相談に追加":"保存","primary")]);
  if(res.answer==="cancel")return;
  const note=String(res.data.get("note")),change={put:[t]},now=new Date();
  if(consult){
    setConsult(t,note,now);
    if(!prev.consult)change.additionField="consultAddedAt";
  }else t.memo=note;
  t.updatedAt=now.toISOString();
  await save(change,null,expected);
}
async function finishConsult(id){
  const prev=currentTask(id),expected=data.rev;
  if(!prev?.consult)return;
  const t=copy(prev);
  const content='<p>相談して分かったことや、教えてもらったことを記録できます。</p>'+
    '<label>解決した内容（任意）<textarea name="result" rows="4" aria-describedby="result-help" autofocus></textarea></label>'+
    '<p id="result-help">入力した内容は、課題の補足・メモに追加されます。</p>';
  const res=await ask("相談の解決",content,[choice("resolve","解決した","primary")],form=>{
    const field=form.elements.namedItem("result");
    field.setCustomValidity("");
    try{resolveConsult(t,field.value);}
    catch(e){field.setCustomValidity(e.message);}
  });
  if(res.answer!=="resolve")return;
  t.updatedAt=new Date().toISOString();
  await save({put:[t]},async rev=>{await load();toast("相談を解決しました",{rev,task:prev});},expected);
}
async function masterAction(a,v,id){
  const expected=data.rev;
  if(a==="quickSubject"){
    const res=await ask("教科を追加",'<label>教科名<input name="name" required maxlength="100" autofocus></label>',[choice("ok","追加","primary")]);
    if(res.answer==="cancel")return;
    const p=copy(data.prefs),m=newSubject(String(res.data.get("name")).trim());addMaster(p.subjects,m);
    await save({prefs:p},async rev=>{data.prefs=p;data.rev=rev;await editAction("subject",m.id,"",editor,p);paint();});return;
  }
  const p=await masterDialog(a,v,id,data.prefs);if(p)await save({prefs:p},null,expected);
}
function stampName(at){const d=new Date(at);return today(d).replace(/-/g,"")+"_"+[d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>String(n).padStart(2,"0")).join("");}
async function exportAll(){
  const snapshot=await store.all();if(snapshot.rev!==data.rev)throw new Conflict();
  const at=new Date().toISOString(),p=copy(snapshot.prefs);
  p.lastExport=at;p.exportDay=today();p.snoozeUntil=null;p.dirty=false;
  const file=makeBackup(p,snapshot.tasks,at);validateBackup(file);download(file,"task_support_backup_"+stampName(at)+".json");
  await save({prefs:p,metaOnly:true},async rev=>{
    if(s.restore&&s.restore.rev===snapshot.rev)s.restore.rev=rev;
    if(s.clean&&s.clean.rev===snapshot.rev)s.clean.rev=rev;
    await load();toast("書出しを開始しました。保存先のファイルを確認してください。");
  },snapshot.rev);
}
async function rescue(){
  const op=pending;let full;
  if(op){
    try{
      const base=await store.all();
      if(base.rev===op.expected){
        const c=op.change;
        if(c.replace)full=c.replace;
        else{
          const tasks=new Map(base.tasks.map(t=>[t.id,t]));
          for(const id of c.remove||[])tasks.delete(id);
          for(const t of c.put||[])tasks.set(t.id,t);
          if(c.cleanup)for(const [id,t] of tasks)if(t.state==="done"&&(!c.cleanup.cutoff||t.completedDay<=c.cleanup.cutoff))tasks.delete(id);
          const p=copy(c.prefs||base.prefs);p.dirty=true;full=makeBackup(p,Array.from(tasks.values()));
        }
        validateBackup(full);
      }
    }catch{full=null;}
  }
  const now=new Date().toISOString();
  download(full||{type:"kadai-support-draft",at:now,draft:editor?editor.task:null,proposed:op?op.change:null},
    (full?"task_support_rescue_":"task_support_draft_")+stampName(now)+".json");
  toast(full?"未保存分を含む復元用ファイルを書き出しました":"入力の控えを書き出しました。内容を見て再入力できます。");
}
async function readFile(file){
  if(!file)return;
  const rev=data.rev,request=++importSeq;s.restore=null;paint();
  if(file.size>128*1024*1024 && !await confirmAction("大きなファイルを読み込みますか？","128 MiBを超えています。読み込みに時間と空きメモリを使います。","読み込む"))return;
  let obj;try{obj=JSON.parse(await file.text());}catch{throw new Error("JSONファイルを読み取れませんでした。");}
  if(request!==importSeq || s.view!=="data")return;
  validateBackup(obj);if(data.rev!==rev)throw new Conflict();
  s.restore={rev,file:obj};s.clean=null;paint();$(".review").scrollIntoView({block:"center"});
}
async function cleanupPreview(){
  const day=today(),cutoff=s.cutoff==="all"?null:monthsBefore(day,Number(s.cutoff)),r=await store.cleanupPreview(cutoff);
  if(r.rev!==data.rev)throw new Conflict();
  if(day!==today()){toast("日付が変わりました。対象件数をもう一度確認してください。");return;}
  s.clean={rev:r.rev,count:r.count,cutoff,day};s.restore=null;paint();
}
async function sortTo(group,id,to){
  const p=copy(data.prefs);let ids;
  if(group==="tasks"){
    ids=ordered(data.active,p).map(t=>t.id);
    if(to<0||to>=ids.length||ids.indexOf(id)===to)return;
    p.mode="manual";p.order=move(ids,ids.indexOf(id),to);if(p.order[0]!==ids[0]){s.homeExpanded.delete("priority:"+ids[0]);s.homeExpanded.delete("priority:"+p.order[0]);}
  }else{
    const list=group==="subjects"?p.subjects:p.subjects.find(x=>x.id===group).books;
    const shown=list.filter(x=>!x.removed);ids=shown.map(x=>x.id);
    if(to<0||to>=ids.length||ids.indexOf(id)===to)return;
    const sorted=move(shown,ids.indexOf(id),to).concat(list.filter(x=>x.removed));
    if(group==="subjects")p.subjects=sorted;else p.subjects.find(x=>x.id===group).books=sorted;
  }
  await save({prefs:p},async()=>{await load();toast((to+1)+"番目に移動しました");});
}
function sortIds(group){return group==="tasks"?ordered(data.active,data.prefs).map(t=>t.id):(group==="subjects"?data.prefs.subjects:data.prefs.subjects.find(x=>x.id===group).books).filter(x=>!x.removed).map(x=>x.id);}
async function position(id,group){
  const ids=sortIds(group),i=ids.indexOf(id);
  const r=await ask("順番を変更",`<label>移動先（1〜${ids.length}番目）<input name="n" type="number" min="1" max="${ids.length}" value="${i+1}" required autofocus></label>`,[choice("ok","移動","primary")]);
  if(r.answer==="ok")await sortTo(group,id,Number(r.data.get("n"))-1);
}
function toggleHomeCard(el,id,context,more){
  const row=el.closest("[data-card]"),task=currentTask(id);
  if(!row||!task)return;
  const anchor=captureHome(),focus=bookmark(),key=context+":"+id;
  if(more){
    const full=!s.homeMore.has(key);
    if(full)s.homeMore.add(key);else s.homeMore.delete(key);
    row.querySelector(".card-checks").dataset.full=String(full);
    el.setAttribute("aria-expanded",String(full));
    layoutChecks(row,s.homeNarrow,()=>task);
  }else{
    const expanded=el.getAttribute("aria-expanded")!=="true";
    s.homeExpanded.set(key,expanded);
    const template=document.createElement("template");
    template.innerHTML=card(task,{primary:row.classList.contains("first"),sort:context==="priority",plan:context==="plan",
      context,full:s.homeMore.has(key),expanded});
    const next=template.content.firstElementChild;
    row.replaceWith(next);
    layoutChecks(next,s.homeNarrow,()=>task);
    if(focus)main.querySelector(focus.selector)?.focus({preventScroll:true});
  }
  homeTail();restoreHome(anchor);syncHomeSection();
}
// A successful checkbox write changes one task. Keep the focused checkbox and
// every other card mounted, and adopt only the revision/storage changes we made.
async function checkStep(id,stepId,checked){
  const task=copy(currentTask(id)),step=task.steps.find(x=>x.id===stepId);
  step.checked=checked;task.updatedAt=new Date().toISOString();
  await save({put:[task]},()=>{
    if(data.task?.id===id)data.task=task;
    for(const list of [data.active,data.waiting]){
      if(!list)continue;
      const index=list.findIndex(t=>t.id===id);
      if(index>=0)list[index]=task;
    }
    data.prefs.dirty=true;
    if(s.view==="home"&&Boolean(main.querySelector(".backup-note"))!==reminder(data.prefs,data.total)){
      paint();
    }else{
      const roots=s.view==="home"?main.querySelectorAll('[data-card="'+CSS.escape(id)+'"]'):[main];
      const count=task.steps.filter(x=>x.checked).length,total=task.steps.length;
      for(const root of roots){
        const input=root.querySelector('[data-act="step"][data-v="'+CSS.escape(stepId)+'"]');
        if(input)input.checked=checked;
        const bar=root.querySelector("progress");
        if(!bar)continue;
        bar.value=count;
        const caption=bar.nextElementSibling;
        if(s.view==="home"){
          caption.textContent=count+"/"+total;
          caption.setAttribute("aria-label",count+"件完了、全"+total+"件");
        }else caption.textContent=count+" / "+total;
      }
    }
    saveStatus("保存済み");
  });
}
async function act(a,id,v,el){
  if(busy)return;
  if(a==="rescue")return rescue();
  if(a==="reopen"){if(!editor||!editor.dirty||await confirmAction("再読込しますか？","確定していない入力は破棄されます。","再読込"))location.reload();return;}
  if(a==="retry")return tryWrite();
  if(a==="reloadData"){
    if((pending||editor)&&!await confirmAction("最新の内容を読み直しますか？","この画面の未保存の変更を破棄します。必要なら先に書き出してください。","読み直す"))return;
    pending=null;dismissToast();s.restore=null;s.clean=null;await navigate(s.view==="edit"?"home":s.view,s.id,true);return;
  }
  if(a==="closeError"){clearError();return;}
  if(locked||pending||!data)return;
  if(a==="menu"){const m=$("#menu");m.hidden=!m.hidden;$("#more").setAttribute("aria-expanded",String(!m.hidden));return;}
  if(a==="nav"){await navigate(v);return;}
  if(a==="back"){await navigate(s.view==="edit"?s.returnTo:s.origin,s.view==="edit"?s.returnId:"");return;}
  if(a==="detail"){if(s.view!=="task")s.origin=s.view;await navigate("task",id);return;}
  if(a==="add"||a==="edit"||a==="duplicate"){await beginEdit(a==="add"?null:currentTask(id),a==="duplicate");return;}
  if(a==="submit")return submit(v==="first");
  if(["quickSubject","newMaster","masterEdit","bulkBooks","preset"].includes(a))return masterAction(a,v,id);
  if(a==="deleteTask"){
    if(!await confirmAction("この課題を削除しますか？","課題とチェック項目・メモ・相談記録を削除します。","削除する",true))return;
    const p=copy(data.prefs);p.order=p.order.filter(x=>x!==id);
    return save({remove:[id],prefs:p},()=>navigate(s.origin,"",true));
  }
  if(s.view==="edit"&&await editAction(a,v,id,editor,data.prefs)){
    if(editor.auto&&["removeRange","clearLegacyPage"].includes(a)){try{cleanRange(editor.task.range);await regenerate(editor);}catch(e){errorUI(e);}}
    paint();if(a==="otherDate"){const n=main.querySelector(".other-date input");n?.focus();}return;
  }
  if(a==="step")return checkStep(id,v,el.checked);
  if(a==="state")return changeState(id,v);
  if(a==="undo")return undoState(v);
  if(a==="consult"||a==="memo")return editNote(id,a);
  if(a==="resolve")return finishConsult(id);
  if(a==="jumpHome"){jumpHome(v,true);return;}

  if(a==="toggleCard")return toggleHomeCard(el,id,v,false);
  if(a==="panel"){s.panel=s.panel===v?"":v;paint();return;}
  if(a==="rest"){s.rest=!s.rest;paint();return;}
  if(a==="moreSteps")return toggleHomeCard(el,id,v,true);
  if(a==="position")return position(id,v);
  if(a==="auto"){const prev=copy(data.prefs),p=copy(prev),rects=new Map([...main.querySelectorAll(".priority-list [data-row]")].map(el=>[el.dataset.row,el.getBoundingClientRect()]));p.mode="auto";p.order=[];return save({prefs:p},async rev=>{s.homeExpanded.clear();await load();if(duration())for(const el of main.querySelectorAll(".priority-list [data-row]")){const old=rects.get(el.dataset.row),r=el.getBoundingClientRect();if(old&&Math.abs(old.top-r.top)>1)el.animate([{transform:`translateY(${old.top-r.top}px)`},{transform:"translateY(0)"}],{duration:220,easing:"ease-out"});}toast("提出期限順に戻しました",{rev,mode:prev.mode,order:prev.order});});}
  if(a==="week"){s.week=Number(v)?s.week+Number(v):0;return load();}
  if(a==="overdue"){s.overdue=!s.overdue;paint();return;}
  if(a==="doneCalendar"){s.showDone=el.checked;return load();}
  if(a==="page"){if(v==="next"&&data.cursor)s.cursors.push(data.cursor);else if(v==="prev"&&s.cursors.length>1)s.cursors.pop();return load(true);}
  if(a==="data")return navigate("data");
  
  if(a==="expandSubject"){s.expanded=s.expanded===id?"":id;paint();return;}
  if(a==="snooze"){const p=copy(data.prefs);p.snoozeUntil=plus(today(),30);return save({prefs:p,metaOnly:true});}
  if(a==="export")return exportAll();
  if(a==="restoreCancel"||a==="cleanupCancel"){importSeq++;s.restore=null;s.clean=null;paint();return;}
  if(a==="restoreApply"&&s.restore){
    if(!await confirmAction("全データを置き換えますか？","現在の課題・進捗・教科教材設定を、確認したファイルの内容で置き換えます。","置き換える",true))return;
    return save({replace:s.restore.file},async()=>{s.restore=null;s.cursors=[null];await load();toast("復元しました");},s.restore.rev);
  }
  if(a==="cleanup"){importSeq++;return cleanupPreview();}
  if(a==="cleanupApply"&&s.clean){
    const c=s.clean;
    if(!await confirmAction("完了済み課題を削除しますか？",c.count+"件の削除を確定します。元に戻すには削除前のバックアップが必要です。","削除する",true))return;
    if(c.day!==today()){
      s.clean=null;paint();toast("日付が変わりました。対象件数をもう一度確認してください。");return;
    }
    return save({cleanup:c},async()=>{s.clean=null;s.cursors=[null];await load();toast(c.count+"件を削除しました");},c.rev);
  }
  if(a==="persist"){
    const result=navigator.storage&&navigator.storage.persist?await navigator.storage.persist().catch(()=>false):false;
    toast(result?"永続保存が許可されました":"永続保存は許可されませんでした。引き続き利用できます。");return;
  }
  if(a==="version"){await ask("更新情報",`<h3>v${VERSION}　実機評価用</h3><p>ホームの配置、開閉時の表示位置、提出待ちと相談の並び順を改善しました。相談の解決時にメモを追加できます。</p>`,[]);}
}
function report(e){
  if(e instanceof Conflict&&!pending){error(e.message,btn("rescue","入力の控えを書き出す")+btn("reloadData","最新の内容を読み直す"));return;}
  errorUI(e);
}
let dispatching=false;
async function dispatch(a,id,v,el){
  if(dispatching||drag)return;dispatching=true;actionElement=el;
  try{await act(a,id,v,el);}catch(e){report(e);}finally{dispatching=false;actionElement=null;queueDayCheck();}
}
let drag=null,suppressClick=0;
const reducedMotion=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const duration=()=>reducedMotion()?0:180;
function unmark(){main.querySelectorAll(".drop-target").forEach(x=>x.classList.remove("drop-target"));}
function visualRect(el){return el.getBoundingClientRect();}
// Read the destination rectangle, not the in-flight FLIP transform, to avoid oscillation.
function layoutRect(el){const r=visualRect(el),tr=getComputedStyle(el).transform;if(tr==="none")return r;
  const m=new DOMMatrixReadOnly(tr);return {top:r.top-m.m42,left:r.left-m.m41,width:r.width,height:r.height};}
function flip(d,fn){
  const old=new Map(d.rows.filter(r=>r!==d.row).map(r=>[r,visualRect(r)]));
  for(const r of old.keys())r.getAnimations().forEach(a=>a.cancel());
  fn();
  if(!duration())return;
  for(const [r,before] of old){const after=visualRect(r),dx=before.left-after.left,dy=before.top-after.top;
    if(Math.abs(dx)+Math.abs(dy)>1)r.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:"translate(0,0)"}],{duration:duration(),easing:"cubic-bezier(.2,.75,.25,1)"});}
}
function arrange(d,to){
  if(to===d.index)return;
  const ordered=move(d.rows,d.from,to);
  flip(d,()=>ordered.forEach((r,i)=>d.anchors[i].after(r===d.row?d.placeholder:r)));
  d.index=to;
}
function lift(d){
  d.rows=Array.from(main.querySelectorAll('[data-group="tasks"][data-row]'));
  d.row=d.h.closest('[data-row]');d.from=d.rows.indexOf(d.row);d.index=d.from;
  if(d.from<0)return false;
  const r=visualRect(d.row);d.offsetX=d.x-r.left;d.offsetY=d.y-r.top;
  d.anchors=d.rows.map(row=>{const a=document.createComment("sortable slot");row.before(a);return a;});
  d.placeholder=document.createElement("div");d.placeholder.className="sort-placeholder";d.placeholder.style.height=r.height+"px";d.placeholder.setAttribute("aria-hidden","true");
  d.ghost=document.createElement("div");d.ghost.className="sort-ghost";d.ghost.dataset.layout=main.dataset.layout;d.ghost.style.width=r.width+"px";d.ghost.style.transform=`translate3d(${r.left}px,${r.top}px,0)`;d.ghost.setAttribute("aria-hidden","true");d.ghost.inert=true;
  const clone=d.row.cloneNode(true);clone.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id"));d.ghost.append(clone);document.body.append(d.ghost);
  // Capture on a stable element before the original card is detached.
  try{main.setPointerCapture(d.pid);}catch{}
  d.row.replaceWith(d.placeholder);document.body.classList.add("sorting");
  d.moved=true;d.animated=true;d.revision=data.rev;d.allIds=sortIds("tasks");
  d.frame=requestAnimationFrame(()=>dragFrame(d));return true;
}
function dragFrame(d,again=true){
  if(drag!==d||d.settling)return;
  const x=d.cx-d.offsetX,y=d.cy-d.offsetY;
  d.ghost.style.transform=`translate3d(${x}px,${y}px,0)`;
  if(d.cy<72)window.scrollBy(0,-Math.ceil((72-d.cy)/5));else if(d.cy>innerHeight-84)window.scrollBy(0,Math.ceil((d.cy-innerHeight+84)/5));
  const bounds=main.getBoundingClientRect();
  if(d.cx>=bounds.left-20&&d.cx<=bounds.right+20){
    const others=move(d.rows,d.from,d.index).filter(r=>r!==d.row);
    const index=others.filter(r=>{const b=layoutRect(r);return d.cy>b.top+b.height/2;}).length;
    arrange(d,index);
  }
  if(again)d.frame=requestAnimationFrame(()=>dragFrame(d));
}
function restoreDragDOM(d){
  d.rows.forEach(r=>r.getAnimations().forEach(a=>a.cancel()));
  d.placeholder.replaceWith(d.row);d.anchors.forEach(a=>a.remove());d.ghost.remove();document.body.classList.remove("sorting");
}
function settle(d,cancel){
  if(d.settling)return;cancelAnimationFrame(d.frame);d.settling=true;
  if(cancel)arrange(d,d.from);
  const destination=visualRect(d.placeholder),current=visualRect(d.ghost);d.ghost.firstElementChild.style.transform="scale(1)";
  const finish=()=>{
    if(drag!==d)return;
    const target=d.rows[d.index]; // use original visible row at the destination to map into the complete priority list
    const to=d.allIds.indexOf(target.dataset.row),changed=!cancel&&d.index!==d.from;
    restoreDragDOM(d);drag=null;suppressClick=Date.now()+450;
    if(changed&&data.rev===d.revision&&to>=0){sortTo("tasks",d.id,to).catch(report);}else if(changed)report(new Conflict());
    queueDayCheck();
  };
  if(!duration()){finish();return;}
  const anim=d.ghost.animate([{transform:`translate3d(${current.left}px,${current.top}px,0)`},{transform:`translate3d(${destination.left}px,${destination.top}px,0)`}],{duration:duration(),easing:"cubic-bezier(.2,.75,.25,1)",fill:"forwards"});
  anim.onfinish=finish;anim.oncancel=finish;setTimeout(finish,duration()+100);
}
document.addEventListener("pointerdown",e=>{
  const h=e.target.closest(".handle");if(!h||e.button!==0||!e.isPrimary||drag||busy||pending||locked||loading||dispatching)return;
  drag={h,id:h.dataset.id,group:h.dataset.v,x:e.clientX,y:e.clientY,cx:e.clientX,cy:e.clientY,pid:e.pointerId,moved:false,target:null};
  try{h.setPointerCapture(e.pointerId);}catch{}
});
document.addEventListener("pointermove",e=>{
  const d=drag;if(!d||e.pointerId!==d.pid||d.settling)return;
  d.cx=e.clientX;d.cy=e.clientY;
  if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;
  e.preventDefault();
  if(d.group==="tasks") {if(!d.moved)lift(d);return;}
  d.moved=true;d.h.classList.add("dragging");
  if(e.clientY<80)window.scrollBy(0,-16);else if(e.clientY>innerHeight-90)window.scrollBy(0,16);
  const hit=document.elementFromPoint(e.clientX,e.clientY),row=hit&&hit.closest("[data-row]");
  unmark();d.target=row&&row.dataset.group===d.group?row.dataset.row:null;
  if(d.target&&d.target!==d.id)row.classList.add("drop-target");
},{passive:false});
function stopDrag(e,cancel=false){
  const d=drag;if(!d||e.pointerId!==d.pid||d.settling)return;
  if(d.animated){
    if(!cancel){d.cx=e.clientX;d.cy=e.clientY;dragFrame(d,false);const b=main.getBoundingClientRect();cancel=d.cx<b.left-20||d.cx>b.right+20||d.cy<0||d.cy>innerHeight;}
    settle(d,cancel);return;
  }
  drag=null;queueDayCheck();unmark();d.h.classList.remove("dragging");
  if(d.moved){suppressClick=Date.now()+450;if(!cancel&&d.target&&d.target!==d.id)sortTo(d.group,d.id,sortIds(d.group).indexOf(d.target)).catch(report);}
}
function cancelDrag(){if(drag&&!drag.settling)stopDrag({pointerId:drag.pid},true);}
document.addEventListener("pointerup",e=>stopDrag(e));document.addEventListener("pointercancel",e=>stopDrag(e,true));
main.addEventListener("lostpointercapture",e=>{if(e.target===main&&drag?.animated&&!drag.settling)cancelDrag();});
window.addEventListener("blur",cancelDrag);window.addEventListener("resize",cancelDrag);
// Native controls must not accept a second edit while the preceding commit is unresolved.
for(const type of ["click","beforeinput","keydown"]){
  document.addEventListener(type,e=>{
    if((busy||pending||locked) && !e.target.closest('#error,dialog,[data-act="dismissUndo"]') && e.key!=="Tab"){
      if(e.cancelable)e.preventDefault(); e.stopImmediatePropagation();
    }
  },true);
}
document.addEventListener("click",e=>{
  const dismiss=e.target.closest('[data-act="dismissUndo"]');
  if(dismiss){if(undo && dismiss.dataset.v===String(undo.rev))dismissToast();return;}
  if(drag||Date.now()<suppressClick){e.preventDefault();return;}
  if(!e.target.closest(".more-wrap"))closeMenu();
  const b=e.target.closest("[data-act]");
  if(!b){
    const card=e.target.closest("[data-card]");
    if(card&&!e.target.closest("label,button,input,a")&&!String(window.getSelection()))dispatch("detail",card.dataset.card,"",card);
    return;
  }
  if(b.tagName==="INPUT"||b.closest("dialog"))return;
  if(b.classList.contains("handle")&&Date.now()<suppressClick)return;
  dispatch(b.dataset.act,b.dataset.id,b.dataset.v,b);
});
document.addEventListener("keydown",e=>{
  if(drag){if(e.key==="Escape"){e.preventDefault();cancelDrag();}return;}
  if(e.key==="Escape"&&!$("#menu").hidden){closeMenu(true);return;}
  if(e.target===$("#more")&&e.key==="ArrowDown"){e.preventDefault();$("#menu").hidden=false;$("#more").setAttribute("aria-expanded","true");$("#menu button").focus();return;}
  const h=e.target.closest(".handle");if(!h||busy||pending||locked||!["ArrowUp","ArrowDown"].includes(e.key))return;
  e.preventDefault();const group=h.dataset.v,id=h.dataset.id;sortTo(group,id,sortIds(group).indexOf(id)+(e.key==="ArrowUp"?-1:1)).catch(report);
});
document.addEventListener("focusin",e=>{if(!e.target.closest(".more-wrap"))closeMenu();});
document.addEventListener("input",e=>{if(editor&&!busy&&!pending){fieldInput(editor,e.target);if(editor.dirty)saveStatus("編集中（未保存）");}});
document.addEventListener("change",e=>{
  const n=e.target;
  if(n.dataset.act)dispatch(n.dataset.act,n.dataset.id,n.dataset.v,n);
  if(n.id==="restoreFile"&&!pending&&!busy)readFile(n.files[0]).catch(report);
  if(n.id==="cutoff"){s.cutoff=n.value;s.clean=null;paint();}
  if(n.name==="period"&&n.closest("#searchform")){$(".date-range").hidden=n.value!=="range";}
  if(editor&&n.dataset.field==="auto"){paint();if(editor.auto){try{cleanRange(editor.task.range);}catch{return;}regenerate(editor).then(()=>paint()).catch(report);}}
  if(editor&&n.dataset.field==="due")paint();
  if(editor&&n.dataset.field&&n.dataset.field.startsWith("range.")&&editor.auto&&!editor.original){
    try{cleanRange(editor.task.range);}catch{return;}
    // Keep controls mounted during blur so the user's next click still reaches its target.
    if(JSON.stringify(cleanRange(editor.task.range))!==editor.rangeStamp){
      regenerate(editor,true).then(ok=>{if(ok&&editor)refreshSteps();}).catch(report);
    }
  }
});
function refreshSteps(){
  const old=main.querySelector("[data-zone=steps]");if(!old)return;
  const wrapper=document.createElement("div");wrapper.innerHTML=editorView(editor,data.prefs);
  old.replaceWith(wrapper.querySelector("[data-zone=steps]"));
}
document.addEventListener("submit",e=>{if(e.target.id!=="searchform")return;e.preventDefault();const f=Object.fromEntries(new FormData(e.target));
  if(f.period==="range"&&f.from&&f.until&&f.from>f.until){errorUI(new Error("終了日は開始日以降にしてください。"));return;}
  if(f.period!=="range"){f.from="";f.until="";}s.filter=f;s.cursors=[null];load().catch(report);
});
window.addEventListener("beforeunload",e=>{if(pending||busy||(editor&&editor.dirty)||$("#dialog").dataset.dirty==="yes"){e.preventDefault();e.returnValue="";}});
function canRefreshDay(){
  return store && data && !busy && !pending && !locked && !loading && !dispatching && !drag && !$("#dialog").open;
}
function queueDayCheck(){
  if(appliedDay!==today())setTimeout(tick,0);
}
async function tick(){
  const day=today();
  if(day===appliedDay || refreshingDay || !canRefreshDay())return;
  const token=run;
  refreshingDay=true;
  let stale=false;
  try{
    if(s.view==="calendar" || (s.view==="history" && ["7","30","365"].includes(s.filter.period))){
      const calendarView=s.view==="calendar";
      const next=calendarView
        ? await store.calendar(plus(day,s.week*7),s.showDone,day)
        : await store.archive({...historyFilter(day),cursor:null});
      // A foreground operation may have started while IndexedDB was reading.
      if(token!==run || !canRefreshDay() || day!==today()){stale=true;return;}
      data=next;
      if(calendarView){
        data.day=day;
        const scroll=$(".cal-scroll").scrollLeft;
        paint();
        $(".cal-scroll").scrollLeft=scroll;
      }else{
        s.cursors=[null];
        $(".archive-results").innerHTML=archiveResults(s,data);
      }
    }else if(editor){
      // Keep the same fields, selection, focus and input-method composition.
      refreshDateButtons(main,editor.task.due,day);
    }else if(s.view==="home" || s.view==="task"){
      paint();
    }
    if(s.clean && s.clean.day!==day){
      s.clean=null;
      const apply=main.querySelector('[data-act="cleanupApply"]');
      if(apply)apply.closest(".review").remove();
    }
    appliedDay=day;
  }catch(e){report(e);}
  finally{
    refreshingDay=false;
    if(stale || day!==today())queueDayCheck();
  }
}
window.addEventListener("focus",tick);
window.addEventListener("pageshow",tick);
document.addEventListener("resume",tick);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});
$("#dialog").addEventListener("close",queueDayCheck);
setInterval(tick,15000);
async function boot(){
  try{store=await openStore(undefined,notice);await load();}
  catch(e){
    locked=true;saveStatus("保存できません");
    const newer=e.name==="VersionError";
    main.innerHTML=newer?"<h1>新しい版のデータがあります</h1><p>このデータに対応するアプリ版を確認して、同じURLを開き直してください。</p>":"<h1>保存領域を開けません</h1><p>ブラウザの保存設定を確認し、同じURLで再読込してください。</p>";
    error(newer?"保存済みのデータはそのまま保持しています。":"この環境では保存を開始できませんでした。",btn("reopen","再読込"));
  }
}
boot();

