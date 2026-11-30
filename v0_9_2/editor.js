import {today,plus,dateText,visible,kinds,generatable,rangeText,cleanRange,newStep,generateSteps,MAX_STEPS,numericRows,taskName} from "./model.js";
import {esc,att,btn,title,icon,section,confirmAction} from "./ui.js";
export function makeEditor(t,original=null) {
  return {task:t,original,auto:false,nameEdited:!!t.bookName,rangeStamp:JSON.stringify(t.range),dirty:false,error:"",invalid:""};
}
const picked=(active)=>`class="pick ${active?"selected":""}" aria-pressed="${active}"`;
function pick(act,value,label,selected) {return `<button type="button" data-act="${act}" data-v="${att(value)}" ${picked(selected)}>${esc(label)}</button>`;}
function field(key,label,value,max,opts="") {
  return `<label>${esc(label)}<input data-field="${key}" value="${att(value)}" ${max==null?"":'maxlength="'+max+'"'} ${opts}></label>`;
}
function rangeFields(r) {
  const num=(k,label)=>field("range."+k,label,r[k]||"",5,'inputmode="numeric"');
  switch(r.kind) {
    case "pages":case "problems": {
      const rows=numericRows(r),noun=r.kind==="pages"?"ページ":"問題番号";
      const cell=(i,k,v,label)=>field(`range.row.${i}.${k}`,label,v,5,'inputmode="numeric"');
      return `<div class="numeric-rows">${rows.map((x,i)=>`<div class="numeric-row">${cell(i,"start",x.start,x.span?"はじめ":noun)}${x.span?`<span class="range-tilde">〜</span>${cell(i,"end",x.end,"おわり")}`:""}${rows.length>1||x.span?btn("removeRange","",{v:String(i),ic:"trash",extra:`aria-label="${i+1}番目の指定を削除"`}):""}</div>`).join("")}</div><div class="row range-tools">${btn("addNumber",noun+"を追加",{ic:"plus",cl:"text"})}${btn("addRange","範囲で指定",{cl:"text"})}</div>${r.page?`<p class="quiet">登録時のページ：${esc(r.page)}（既存データのため保持しています）</p>${btn("clearLegacyPage","ページ指定を外す",{cl:"text"})}`:""}`;
    }
    case "sheets":return num("count","枚数");
    case "text":return field("range.text","範囲の内容",r.text||"",500);
    default:return "";
  }
}
function dateChoices(due,base) {
  return Array.from({length:7},(_,i)=>{
    const day=plus(base,i);
    return {day,label:(i===0?"今日":i===1?"明日":"日月火水木金土"[new Date(day+"T12:00:00Z").getUTCDay()]+"曜"),short: Number(day.slice(5,7))+"/"+Number(day.slice(8)),selected:due===day};
  });
}
export function refreshDateButtons(root,due,base) {
  const choices=dateChoices(due,base);
  root.querySelectorAll(".dates [data-act=date]").forEach((button,i)=>{
    const {day,label,short,selected}=choices[i];
    button.dataset.v=day;
    button.innerHTML=`<small>${esc(label)}</small><b>${esc(short)}</b>`;button.setAttribute("aria-label",label+" "+dateText(day,true));
    button.classList.toggle("selected",selected);
    button.setAttribute("aria-pressed",String(selected));
  });
  const other=root.querySelector("[data-act=otherDate]");if(other){const selected=!!due&&!choices.some(x=>x.selected);other.classList.toggle("selected",selected);other.setAttribute("aria-pressed",String(selected));}
}
export function editorView(e,p) {
  const t=e.task,selected=p.subjects.find(x=>x.id===t.subjectId);
  const subjects=p.subjects.filter(visible),books=selected&&visible(selected)?selected.books.filter(visible):[];
  const preservedSubject=t.subjectId && !subjects.some(s=>s.id===t.subjectId&&s.name===t.subjectName);
  const preservedBook=t.bookId && !books.some(b=>b.id===t.bookId);
  const subjectPart=`<div data-zone="subject" tabindex="-1"><h3>教科 <small>必須</small></h3><div class="picks">${preservedSubject?pick("keepSubject","",t.subjectName+"（登録時）",true):""}${subjects.map(s=>pick("subject",s.id,s.name,s.id===t.subjectId&&s.name===t.subjectName)).join("")}</div>${!subjects.length?`<p>利用できる教科がありません。</p>${btn("nav","教科・教材を開く",{v:"masters",cl:"primary"})}`:""}</div>`;
  const bookPart=`<div data-zone="book" tabindex="-1"><h3>課題名 <small>必須</small></h3><div class="picks">${preservedBook?pick("keepBook","","登録時の教材",true):""}${books.map(b=>pick("book",b.id,b.name,b.id===t.bookId)).join("")}${pick("book","","その他",t.bookId===null)}</div><input data-field="taskTitle" aria-label="課題名" value="${att(taskName(t))}" maxlength="321" placeholder="課題名を入力"></div>`;
  const subitems=t.steps.map((x,i)=>`<div class="edit-step"><label><span class="sr">チェック項目${i+1}</span><input data-step-label="${att(x.id)}" value="${att(x.label)}" maxlength="300" placeholder="取り組むこと"></label>${btn("dropStep","",{id:x.id,ic:"trash",extra:`aria-label="${i+1}番目を削除"`})}</div>`).join("");
  const dates=dateChoices(t.due,today()).map(({day,label,short,selected})=>`<button type="button" data-act="date" data-v="${att(day)}" ${picked(selected)} aria-label="${att(label+" "+dateText(day,true))}"><small>${esc(label)}</small><b>${esc(short)}</b></button>`).join("");
  const error=e.error?`<div class="field-error" role="alert">${esc(e.error)}</div>`:"";
  return btn("back","戻る",{ic:"back",cl:"text"})+title(e.original?"課題を編集":"課題を追加")+error+`<div class="editor box">
    ${subjectPart}${bookPart}<div data-zone="range" tabindex="-1"><h3>範囲</h3><div class="picks">${Object.entries(kinds).map(([k,n])=>pick("range",k,n,k===t.range.kind)).join("")}</div>${rangeFields(t.range)}</div>
    <div data-zone="steps" tabindex="-1"><h3>チェック項目 <small>任意</small></h3>
    ${generatable(t.range.kind)?`<label class="checkline"><input data-field="auto" type="checkbox" ${e.auto?"checked":""}>範囲からチェック項目を作る</label>${e.auto?btn("generate","範囲を項目に反映",{ic:"list",cl:"text"}):""}`:""}
    <div class="edit-steps">${subitems}</div>${btn("addStep","項目を追加",{ic:"plus",cl:"text"})}</div>
    <div data-zone="due" tabindex="-1"><h3>提出期限 <small>必須</small></h3><div class="picks dates">${dates}<button type="button" data-act="otherDate" ${picked(!!t.due&&!dateChoices(t.due,today()).some(x=>x.selected))}>${icon("cal")}<small>その他</small></button></div><label class="other-date" ${e.otherDate||t.due&&!dateChoices(t.due,today()).some(x=>x.selected)?"":"hidden"}>その他の日付<input type="date" data-field="due" value="${att(t.due)}" min="0001-01-01" max="9999-12-31"></label></div>
    <div><label class="checkline"><input type="checkbox" data-field="planned" ${t.planned?"checked":""}><span>計画的に進める課題<small class="plan-help">長期休みの宿題やレポートなど、時間をかけて取り組む課題をホーム画面で分けて確認できます。</small></span></label>
    <label>補足・メモ <small>任意</small><textarea data-field="memo" maxlength="8000" rows="3">${esc(t.memo)}</textarea></label></div></div>
    <div class="register ${e.original?"single":""}">${btn("submit",e.original?"変更を保存":"課題を登録する",{cl:"primary"})}${e.original?"":btn("submit","最優先で登録",{v:"first"})}</div>
    ${e.original?btn("deleteTask","この課題を削除",{id:t.id,cl:"text danger-text",ic:"trash"}):""}`;
}
export function fieldInput(e,node) {
  const k=node.dataset.field,id=node.dataset.stepLabel;
  if(!k&&!id)return;
  e.dirty=true;
  if(id){const s=e.task.steps.find(x=>x.id===id);if(s)s.label=node.value;return;}
  if(k==="auto")e.auto=node.checked;
  else if(k==="taskTitle"){e.task.bookName=node.value;e.task.detail="";e.nameEdited=true;}
  else if(k.startsWith("range.row.")){
    const [, ,i,key]=k.split(".");const r=e.task.range;const rows=numericRows(r);rows[Number(i)][key]=node.value;r.rows=rows;
  }
  else if(k.startsWith("range."))e.task.range[k.slice(6)]=node.value;
  else e.task[k]=node.type==="checkbox"?node.checked:node.value;
}
export async function regenerate(e,confirm=true) {
  const next=generateSteps(e.task.range,e.task.steps),ids=new Set(next.map(s=>s.id));
  const removed=e.task.steps.filter(s=>!ids.has(s.id));
  if(removed.length && confirm && !await confirmAction("チェック項目を作り直しますか？","新しい範囲から外れる"+removed.length+"件が削除されます。同じページ・問題のチェックと、手動で追加した項目は残ります。","反映する"))return false;
  if(e.original && !removed.length && next.length-e.task.steps.length>=10 && confirm &&
      !await confirmAction("チェック項目を追加しますか？",(next.length-e.task.steps.length)+"件追加します。既存のチェックは保持します。","反映する"))return false;
  e.task.steps=next;e.rangeStamp=JSON.stringify(cleanRange(e.task.range));e.dirty=true;return true;
}
export async function editAction(a,v,id,e,p) {
  const t=e.task;
  if(a==="keepSubject"||a==="keepBook")return true;
  if(a==="subject"){
    const s=p.subjects.find(x=>x.id===v);if(!s)return false;
    if(t.subjectId!==v){t.bookId=null;if(!e.nameEdited){t.bookName="";t.detail="";}t.range={kind:"none"};e.auto=false;}
    t.subjectId=v;t.subjectName=s.name;
  }else if(a==="book"){
    const s=p.subjects.find(x=>x.id===t.subjectId),b=s&&s.books.find(x=>x.id===v);
    if(t.bookId===(b?b.id:null))return true;
    if(!e.nameEdited){t.bookName=b?b.name:"";t.detail="";}
    t.bookId=b?b.id:null;t.range={kind:b?b.kind:"none"};e.auto=!!(b&&b.generate);e.rangeStamp="";
  }else if(a==="range"){
    if(t.range.kind===v)return true;
    t.range={kind:v};if(!generatable(v))e.auto=false;
  }else if(a==="date"){t.due=v;e.otherDate=false;}
  else if(a==="otherDate"){e.otherDate=true;}
  else if(["addNumber","addRange","removeRange","clearLegacyPage"].includes(a)){
    const r=t.range,rows=numericRows(r);
    if(a==="clearLegacyPage"){r.page=null;}
    else if(a==="removeRange"){rows.splice(Number(v),1);if(!rows.length)rows.push({start:"",end:"",span:false});r.rows=rows;}
    else {if(rows.length>=600)throw new Error("番号の入力欄は600件までです。");
      const x={start:"",end:"",span:a==="addRange"};if(rows.length===1&&!rows[0].start&&!rows[0].end)rows[0]=x;else rows.push(x);r.rows=rows;}
  }
  else if(a==="addStep"){if(t.steps.length>=MAX_STEPS)throw new Error("チェック項目は200件までです。");t.steps.push(newStep());}
  else if(a==="dropStep")t.steps=t.steps.filter(s=>s.id!==id);
  else if(a==="generate"){await regenerate(e);}
  else return false;
  e.dirty=true;e.error="";return true;
}

