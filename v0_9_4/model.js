export const APP = "jp.kadai-support";
export const VERSION = "0.9.4";
export const SCHEMA = 3;
export const MAX_MEMO = 8000;
export const MAX_STEPS = 200;
export const kinds = {none:"指定なし", pages:"ページ", problems:"問題番号", sheets:"枚数", text:"自由記述"};
export const states = {active:"取り組む課題", waiting:"提出待ち", done:"完了"};
export const presets = {
  中学校:"国語 社会 数学 理科 音楽 美術 保健体育 技術・家庭 英語".split(" "),
  高等学校:"国語 地理歴史 公民 数学 理科 保健体育 芸術 外国語 家庭 情報".split(" ")
};
export const commonBooks = {プリント:"sheets", ワーク:"pages", ドリル:"pages", 教科書:"pages", 問題集:"problems", レポート:"text"};
export const copy = value => JSON.parse(JSON.stringify(value));
export function uid() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a,n => n.toString(16).padStart(2,"0")).join("");
}
export function initialPrefs() {
  return {mode:"auto",order:[],subjects:[],firstDay:null,lastExport:null,exportDay:null,snoozeUntil:null,dirty:false};
}
export const today = (d=new Date()) => [String(d.getFullYear()).padStart(4,"0"),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const dayValue = day => Date.parse(day+"T00:00:00Z");
export function isDay(d) {
  return typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) && d>="0001-01-01" &&
    Number.isFinite(dayValue(d)) && new Date(dayValue(d)).toISOString().slice(0,10)===d;
}
export function plus(day,n) { return new Date(dayValue(day)+n*86400000).toISOString().slice(0,10); }
export function days(a,b) { return Math.round((dayValue(b)-dayValue(a))/86400000); }
export function monthsBefore(day,n) {
  const d=new Date(dayValue(day)), original=d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth()-n+1,0);
  d.setUTCDate(Math.min(original,d.getUTCDate())); return d.toISOString().slice(0,10);
}
export function dateText(day,year=false) {
  const [y,m,d]=day.split("-").map(Number);
  return (year?y+"年":"")+m+"月"+d+"日（"+"日月火水木金土"[new Date(dayValue(day)).getUTCDay()]+"）";
}
export const late=(t,day=today())=>t.state!=="done" && t.due<day;
export function reminder(p,count,day=today()) {
  if(!count || !p.firstDay || (p.snoozeUntil && day<p.snoozeUntil)) return false;
  return p.exportDay ? p.dirty && days(p.exportDay,day)>=30 : days(p.firstDay,day)>=30;
}
export function ensure(ok,msg) { if(!ok) throw new Error(msg); }
export function newSubject(name) { return {id:uid(),name,visible:true,removed:false,books:[]}; }
export function newBook(name,kind="none",generate=false) { return {id:uid(),name,visible:true,removed:false,kind,generate}; }
export const visible=m=>m.visible && !m.removed;
export const generatable=k=>["pages","problems","sheets"].includes(k);
export function addMaster(list,entry,skip=false) {
  const name=entry.name.trim();
  ensure(name.length>0 && name.length<=100,"名前を1〜100文字で入力してください。");
  const same=list.find(x=>!x.removed && x.name===name);
  if(same && skip) return false;
  ensure(!same,same && !same.visible?"同じ名前が非表示です。教科・教材で再表示できます。":"同じ名前が登録されています。");
  list.push({...entry,name}); return true;
}
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export const deadlineOrder=(a,b)=>cmp(a.due,b.due)||cmp(a.createdAt,b.createdAt)||cmp(a.id,b.id);
export const waitingOrder=(a,b)=>cmp(b.waitingAddedAt,a.waitingAddedAt)||cmp(a.id,b.id);
export const consultOrder=(a,b)=>cmp(b.consultAddedAt,a.consultAddedAt)||cmp(a.id,b.id);
export function ordered(tasks,p) {
  if(p.mode==="auto") return tasks.slice().sort(deadlineOrder);
  const byId=new Map(tasks.map(t=>[t.id,t]));
  return p.order.map(id=>byId.get(id)).filter(Boolean);
}
// Moving across one existing deadline changes the inversion score by exactly one.
export function insertionIndex(list,due) {
  if(!list.length) return 0;
  let score=list.slice(1).filter(t=>t.due<=due).length;
  let bestScore=score, position=1;
  for(let i=1;i<list.length;i++) {
    score+=list[i].due>due?1:-1;
    if(score<bestScore) { bestScore=score; position=i+1; }
  }
  return position;
}
export function insertActive(p,active,t,first=false) {
  const list=ordered(active.filter(x=>x.id!==t.id),p);
  if(first) p.mode="manual";
  if(p.mode==="manual") {
    list.splice(first?0:insertionIndex(list,t.due),0,t); p.order=list.map(x=>x.id);
  }
}
export function move(list,from,to) {
  const next=list.slice();
  if(from<0 || to<0 || from>=list.length || to>=list.length) return next;
  next.splice(to,0,next.splice(from,1)[0]); return next;
}
export function blankTask(now=new Date()) {
  const stamp=now.toISOString();
  return {id:uid(),subjectId:"",subjectName:"",bookId:null,bookName:"",detail:"",range:{kind:"none"},
    due:"",createdDay:today(now),createdAt:stamp,updatedAt:stamp,previousDue:null,state:"active",
    completedAt:null,completedDay:null,waitingAddedAt:null,planned:false,consult:false,consultAddedAt:null,
    consultNote:"",lastConsult:"",memo:"",steps:[]};
}
export const taskName=t=>[t.bookName,t.detail].filter(Boolean).join(" ");
export const newStep=(label="",key=null)=>({id:uid(),label,key,checked:false});
export function duplicate(t,now=new Date()) {
  return {...blankTask(now),subjectId:t.subjectId,subjectName:t.subjectName,bookId:t.bookId,bookName:t.bookName,
    detail:t.detail,range:copy(t.range),steps:t.steps.map(s=>newStep(s.label,s.key)),memo:t.memo,planned:t.planned};
}
function integer(v) {
  const s=String(v).normalize("NFKC").trim();
  ensure(/^[0-9]{1,5}$/.test(s) && Number(s)>0,"1〜99999の整数を入力してください。");
  return Number(s);
}
function interval(a,b) {
  ensure(b>=a,"終了は開始と同じか、それより大きい数にしてください。");
}
const PROBLEM_LIMIT=1200;
// A one-digit item needs at least one separator before the next item.
const FORMATTED_LIMIT=PROBLEM_LIMIT+Math.floor((PROBLEM_LIMIT-1)/2);
function problemSegments(raw) {
  const input=String(raw||"");
  const limitMessage="問題番号は、区切りの「, 」を1文字として1200文字以内で入力してください。";
  ensure(input.length<=FORMATTED_LIMIT,limitMessage);
  const text=input.normalize("NFKC").trim();
  ensure(text.length,"問題番号を入力してください（例：1, 3-5）。");
  ensure(text.length<=FORMATTED_LIMIT && text.replace(/, /g,",").length<=PROBLEM_LIMIT,limitMessage);
  return text.split(/[,、，\s]+/).map(part=>{
    const m=/^(\d+)(?:[-〜~–](\d+))?$/.exec(part);
    ensure(m,"問題番号は「1, 3-5」のように入力してください。");
    const a=integer(m[1]), b=integer(m[2]||m[1]); interval(a,b); return [a,b];
  });
}
// Numeric rows are a draft representation. Merge overlaps without expanding large intervals.
export function numericRows(r) {
  if(r.rows) return r.rows.map(x=>({...x}));
  const pairs=r.kind==="pages"&&!r.numbers?(r.start==null?[]:[[r.start,r.end]]):r.numbers?problemSegments(r.numbers):[];
  return pairs.length?pairs.map(([a,b])=>({start:String(a),end:a===b?"":String(b),span:a!==b})):[{start:"",end:"",span:false}];
}
function mergeSegments(segments) {
  const out=[];
  for(const [a,b] of segments.slice().sort((x,y)=>x[0]-y[0]||x[1]-y[1])) {
    const last=out[out.length-1];
    if(last&&a<=last[1]+1)last[1]=Math.max(b,last[1]);else out.push([a,b]);
  }
  return out;
}
function fromRows(rows) {
  ensure(Array.isArray(rows)&&rows.length<=600,"番号の入力欄は600件までです。");
  return mergeSegments(rows.filter(x=>x.start!==""||(x.span&&x.end!=="")).map(x=>{
    const a=integer(x.start),b=x.span?integer(x.end):a;interval(a,b);return [a,b];
  }));
}
function formatSegments(pairs){return pairs.map(([a,b])=>a===b?String(a):a+"-"+b).join(", ");}
export function cleanRange(r) {
  ensure(r && Object.prototype.hasOwnProperty.call(kinds,r.kind),"範囲の種類を選んでください。");
  switch(r.kind) {
    case "pages": {
      if(r.rows||r.numbers!=null){
        const pairs=r.rows?fromRows(r.rows):mergeSegments(problemSegments(r.numbers));
        ensure(pairs.length,"ページ番号を入力してください。");
        if(pairs.length===1)return {kind:r.kind,start:pairs[0][0],end:pairs[0][1]};
        const numbers=formatSegments(pairs);problemSegments(numbers);return {kind:r.kind,numbers};
      }
      const start=integer(r.start),end=integer(r.end);interval(start,end);return {kind:r.kind,start,end};
    }
    case "sheets": return {kind:r.kind,count:integer(r.count)};
    case "problems": {
      const segments=r.rows?fromRows(r.rows):problemSegments(r.numbers);
      ensure(segments.length,"問題番号を入力してください。");
      const numbers=formatSegments(segments);problemSegments(numbers);
      return {kind:r.kind,numbers,page:r.page==null||r.page===""?null:integer(r.page)};
    }
    case "text": { const text=String(r.text||"").trim(); ensure(text && text.length<=500,"範囲を1〜500文字で入力してください。");return {kind:r.kind,text}; }
    default:return {kind:"none"};
  }
}
export function rangeText(r) {
  switch(r.kind) {
    case "pages":return r.numbers?"p. "+r.numbers.replace(/-/g,"〜"):r.start===r.end?"p. "+r.start:"p. "+r.start+" 〜 "+r.end;
    case "problems":return (r.page?"p. "+r.page+" ／ ":"")+"問 "+r.numbers;
    case "sheets":return r.count+"枚"; case "text":return r.text; default:return "";
  }
}
export function generateSteps(range,existing) {
  const r=cleanRange(range), specs=new Map();
  function add(key,label) {specs.set(key,label);ensure(specs.size<=MAX_STEPS,"一度に作れるチェック項目は200件までです。");}
  function series(a,b,prefix,format) {
    ensure(b-a+1<=MAX_STEPS,"一度に作れるチェック項目は200件までです。");
    for(let i=a;i<=b;i++) add(prefix+i,format(i));
  }
  if(r.kind==="pages") for(const [a,b] of r.numbers?problemSegments(r.numbers):[[r.start,r.end]]) series(a,b,"p:",i=>"p. "+i);
  if(r.kind==="sheets") series(1,r.count,"s:",i=>i+"枚目");
  if(r.kind==="problems") for(const [a,b] of mergeSegments(problemSegments(r.numbers))) series(a,b,"q:"+(r.page||"")+":",i=>(r.page?"p. "+r.page+" ":"")+"問"+i);
  const old=new Map(existing.filter(s=>s.key).map(s=>[s.key,s]));
  const result=Array.from(specs,([key,label])=>old.get(key)||newStep(label,key)).concat(existing.filter(s=>!s.key));
  ensure(result.length<=MAX_STEPS,"チェック項目は合計200件までです。"); return result;
}
export function setConsult(t,note,now=new Date()) {
  ensure(t.state!=="done","完了した課題は相談に追加できません。");
  ensure(typeof note==="string" && note.length<=2000,"相談内容は2000文字以内で入力してください。");
  if(!t.consult)t.consultAddedAt=now.toISOString();
  t.consult=true; t.consultNote=note;
}
export function resolveConsult(t,result="") {
  if(result.trim()) {
    const memo=t.memo+(t.memo?"\n\n":"")+"【相談の結果】\n"+result;
    ensure(memo.length<=MAX_MEMO,"既存の補足・メモと見出しを合わせて8000文字以内に収めてください（現在 "+memo.length+"文字）。");
    t.memo=memo;
  }
  if(t.consultNote.trim()) t.lastConsult=t.consultNote;
  t.consult=false; t.consultNote=""; t.consultAddedAt=null;
}
export function transition(t,target,p,active,now=new Date()) {
  ensure(Object.hasOwn ? Object.hasOwn(states,target) : Object.prototype.hasOwnProperty.call(states,target),"状態を確認してください。");
  ensure(t.state!==target,"すでに同じ状態です。");
  if(t.state==="active") p.order=p.order.filter(id=>id!==t.id);
  t.state=target; t.updatedAt=now.toISOString();
  t.waitingAddedAt=target==="waiting"?t.updatedAt:null;
  if(target==="active") insertActive(p,active,t);
  if(target==="done") { t.completedAt=t.updatedAt; t.completedDay=today(now); resolveConsult(t); }
}
export function confirmation(t,target) {
  const parts=[], rest=t.steps.filter(s=>!s.checked).length;
  if(target!=="active" && rest) {
    const destination=target==="waiting"?"提出待ち":"完了した課題";
    parts.push("チェックしていない項目が"+rest+"件あります。"+destination+"に移動しても、チェックした項目とチェックしていない項目の記録はそのまま残ります。");
  }
  if(target==="done" && t.consult) parts.push("相談事項が残っています。完了すると相談一覧から外れます。相談内容は履歴に残ります。");
  return parts.join("\n");
}
export function band(t,start) {
  const end=plus(start,6);
  if(t.createdDay>t.due || t.due<start || t.createdDay>end) return null;
  return {from:Math.max(0,days(start,t.createdDay)),to:Math.min(6,days(start,t.due)),continues:t.due>end};
}
export function makeBackup(p,tasks,stamp=new Date().toISOString()) {
  return {app:APP,schema:SCHEMA,version:VERSION,exportedAt:stamp,data:{prefs:p,tasks}};
}

