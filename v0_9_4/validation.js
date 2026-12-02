import {APP,SCHEMA,MAX_MEMO,MAX_STEPS,cleanRange,generatable,isDay,kinds} from "./model.js";
const bad = part=>{throw new Error("バックアップの「"+part+"」を確認してください。現在のデータは保持されています。");};
const ck=(value,part)=>{if(!value) bad(part);};
const object=x=>x!==null && typeof x==="object" && !Array.isArray(x);
const keys=(x,fields)=>object(x) && Object.keys(x).length===fields.length && fields.every(k=>Object.prototype.hasOwnProperty.call(x,k));
const flag=x=>typeof x==="boolean";
const str=(x,max,min=0)=>typeof x==="string" && x.length<=max && (min===0 || x.trim().length>=min);
const id=x=>typeof x==="string" && /^[a-zA-Z0-9_-]{1,80}$/.test(x);
const stamp=x=>typeof x==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString()===x;
const nullable=(x,fn)=>x===null||fn(x);
function uniqueId(x,set,part) {ck(id(x)&&!set.has(x),part);set.add(x);}
const masterFields=["id","name","visible","removed"];
function master(m,ids,names) {
  uniqueId(m.id,ids,"教科・教材ID");
  ck(str(m.name,100,1)&&flag(m.visible)&&flag(m.removed)&&!(m.visible&&m.removed),"教科・教材");
  if(!m.removed) {ck(!names.has(m.name),"同名の教科・教材");names.add(m.name);}
}
export function validateBackup(b) {
  ck(object(b)&&b.app===APP,"アプリ識別子");
  if(b.schema!==SCHEMA)throw new Error("このバックアップのデータ版には対応していません。データ版3のファイルを選んでください。現在のデータは保持されています。");
  ck(keys(b,["app","schema","version","exportedAt","data"])&&stamp(b.exportedAt)&&str(b.version,40,1)&&keys(b.data,["prefs","tasks"]),"書出し情報");
  const {prefs:p,tasks}=b.data;
  ck(Array.isArray(tasks),"課題件数");
  ck(keys(p,["mode","order","subjects","firstDay","lastExport","exportDay","snoozeUntil","dirty"]),"設定");
  ck(["auto","manual"].includes(p.mode)&&Array.isArray(p.order)&&Array.isArray(p.subjects)&&flag(p.dirty),"順位・設定");
  ck(nullable(p.firstDay,isDay)&&nullable(p.exportDay,isDay)&&nullable(p.snoozeUntil,isDay)&&nullable(p.lastExport,stamp),"案内日付");
  ck((p.lastExport===null)===(p.exportDay===null)&&(!tasks.length||p.firstDay!==null),"書出し日・初回登録日");
  const masterIds=new Set(), names=new Set(), subjects=new Map();
  for(const s of p.subjects) {
    ck(keys(s,masterFields.concat("books"))&&Array.isArray(s.books),"教科");
    master(s,masterIds,names);
    const books=new Set(),bookNames=new Set();subjects.set(s.id,books);
    for(const m of s.books) {
      ck(keys(m,masterFields.concat("kind","generate")),"教材"); master(m,masterIds,bookNames);
      ck(Object.keys(kinds).includes(m.kind)&&flag(m.generate)&&(!m.generate||generatable(m.kind)),"教材の初期値");
      books.add(m.id);
    }
  }
  const ids=masterIds,active=new Set();
  for(const t of tasks) {
    ck(keys(t,["id","subjectId","subjectName","bookId","bookName","detail","range","due","createdDay","createdAt","updatedAt","previousDue","state","completedAt","completedDay","waitingAddedAt","planned","consult","consultAddedAt","consultNote","lastConsult","memo","steps"]),"課題の構造");
    uniqueId(t.id,ids,"課題ID");
    ck(subjects.has(t.subjectId) && (t.bookId===null||subjects.get(t.subjectId).has(t.bookId)),"教科・教材の参照");
    ck(str(t.subjectName,100,1)&&str(t.bookName,321,1)&&str(t.detail,180)&&[t.bookName,t.detail].filter(Boolean).join(" ").length<=321&&str(t.memo,MAX_MEMO)&&str(t.consultNote,2000)&&str(t.lastConsult,2000),"課題名・記録");
    ck(isDay(t.due)&&isDay(t.createdDay)&&stamp(t.createdAt)&&stamp(t.updatedAt),"課題の日付");
    ck(t.previousDue===null||(keys(t.previousDue,["day","at"])&&isDay(t.previousDue.day)&&stamp(t.previousDue.at)),"以前の期限");
    ck(["active","waiting","done"].includes(t.state)&&flag(t.planned)&&flag(t.consult),"状態・タグ");
    ck(t.state==="waiting"?stamp(t.waitingAddedAt):t.waitingAddedAt===null,"提出待ちの追加日時");
    ck(t.consult?stamp(t.consultAddedAt):t.consultAddedAt===null,"相談の追加日時");
    ck((t.consult||t.consultNote==="")&&!(t.state==="done"&&t.consult),"相談");
    ck(nullable(t.completedAt,stamp)&&nullable(t.completedDay,isDay)&&(t.completedAt===null)===(t.completedDay===null)&&(t.state!=="done"||!!t.completedAt),"完了日時");
    if(t.range && (t.range.kind==="problems"||t.range.kind==="pages"&&Object.prototype.hasOwnProperty.call(t.range,"numbers")))ck(typeof t.range.numbers==="string","問題番号の型");
    let normalized;
    try { normalized=cleanRange(t.range); } catch {bad("範囲");}
    ck(keys(t.range,Object.keys(normalized))&&Object.keys(normalized).every(k=>t.range[k]===normalized[k]),"範囲の型・値");
    ck(Array.isArray(t.steps)&&t.steps.length<=MAX_STEPS,"チェック項目数");
    const generated=new Set();
    for(const s of t.steps) {
      ck(keys(s,["id","label","checked","key"])&&str(s.label,300,1)&&flag(s.checked),"チェック項目");
      uniqueId(s.id,ids,"チェック項目ID");
      if(s.key!==null) {ck(typeof s.key==="string"&&/^(?:[ps]:[1-9]\d{0,4}|q:(?:[1-9]\d{0,4})?:[1-9]\d{0,4})$/.test(s.key)&&!generated.has(s.key),"生成項目の対応");generated.add(s.key);}
    }
    if(t.state==="active") active.add(t.id);
  }
  ck(p.mode==="auto"?p.order.length===0:p.order.length===active.size && new Set(p.order).size===p.order.length&&p.order.every(i=>active.has(i)),"取り組む課題の順位");
  return b;
}

