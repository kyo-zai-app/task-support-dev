import {today,days,dateText,late,rangeText,taskName} from "./model.js";
export const esc=value=>String(value==null?"":value).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
export const att=esc;
const paths={
  book:"M4 5c3-1.2 5.3-1 8 1 2.7-2 5-2.2 8-1v14c-3-.9-5.3-.5-8 1-2.7-1.5-5-1.9-8-1z M12 6v14",
  home:"m3 10 9-7 9 7 M5 9v11h14V9 M10 20v-6h4v6",
  cal:"M4 6h16v14H4z M8 3v5 M16 3v5 M4 11h16",
  check:"m4 12 5 5L20 6", clock:"M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  chat:"M4 4h16v12H9l-5 4z", flag:"M5 21V4c4-3 8 3 14 0v10c-6 3-10-3-14 0",
  arrow:"m9 6 6 6-6 6", down:"m6 9 6 6 6-6", back:"m15 6-6 6 6 6",
  wait:"M4 7h16v13H4z M7 7l2-4h6l2 4 M8 13h8",
  edit:"m5 15 11-11 4 4L9 19l-5 1z M14 6l4 4",
  archive:"M3 4h18v5H3z M5 9v11h14V9 M9 13h6", list:"M9 6h11 M9 12h11 M9 18h11 M4 6h1 M4 12h1 M4 18h1",
  plus:"M12 5v14 M5 12h14", trash:"M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 11v6 M14 11v6",
  save:"M4 4h13l3 3v13H4z M8 4v6h8V4 M8 20v-6h8v6",
  grip:"M9 5h.1 M15 5h.1 M9 12h.1 M15 12h.1 M9 19h.1 M15 19h.1",
  search:"M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  copy:"M8 8h12v13H8z M5 16H3V3h12v2", info:"M12 11v6 M12 7h.01 M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  layers:"m3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5"
};
export const icon=(name)=>paths[name]?`<svg aria-hidden="true" focusable="false" class="ico ${name}" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`:"";
export function btn(act,label,{id="",v="",cl="",ic="",extra=""}={}) {
  return `<button type="button" data-act="${att(act)}" data-id="${att(id)}" data-v="${att(v)}" class="${att(cl)}" ${extra}>${icon(ic)}${esc(label)}</button>`;
}
export const title=(s,right="")=>`<div class="page-title"><h1>${esc(s)}</h1>${right}</div>`;
export const dateLabel=()=>`<span class="today">${icon("cal")}${dateText(today(),true)}</span>`;
export const section=(name,body,trail="")=>`<section><div class="section-title"><h2>${esc(name)}</h2>${trail}</div>${body}</section>`;
export function due(t,detail=false) {
  const number=days(today(),t.due),warn=late(t);
  const tag=warn?(detail?"期限を過ぎています":"期限後"):t.state!=="done"?(number===0?"今日":number===1?"明日":""):"";
  return `<span class="deadline">${icon(warn?"clock":"cal")}<span>${dateText(t.due,detail)}</span>${tag?`<strong class="${warn?"amber":""}">${tag}</strong>`:""}</span>`;
}
export function tags(t) {
  return `<span class="tags">${t.planned?'<span>'+icon("flag")+'計画</span>':""}${t.consult?'<span>'+icon("chat")+'相談</span>':""}</span>`;
}
export function progress(t) {
  if(!t.steps.length) return "";
  const n=t.steps.filter(s=>s.checked).length;
  return `<div class="progress"><progress value="${n}" max="${t.steps.length}" aria-label="チェック項目の進捗"></progress><span>${n} / ${t.steps.length}</span></div>`;
}
function stepLabel(id,step) {
  return `<label class="step"><input type="checkbox" data-act="step" data-id="${att(id)}" data-v="${att(step.id)}" ${step.checked?"checked":""}><span>${esc(step.label)}</span></label>`;
}
export function steps(t,all=false,withProgress=true) {
  if(!t.steps.length)return "";
  const list=all?t.steps:t.steps.slice(0,6);
  return (withProgress?progress(t):"")+`<div class="steps ${list.some(s=>s.label.length>13)?"long":""}">${list.map(step=>stepLabel(t.id,step)).join("")}</div>`;
}
// Measure in the user's current font. Each box can still wrap the longest unbroken label.
let measureContext;
export function layoutChecks(root,narrow,getTask) {
  for(const panel of root.querySelectorAll(".card-checks")){
    const task=getTask(panel.closest("[data-card]").dataset.card);
    if(!task)continue;
    const grid=panel.querySelector(".steps"),style=getComputedStyle(grid.firstElementChild);
    const size=parseFloat(style.fontSize),gap=parseFloat(getComputedStyle(grid).columnGap)||0;
    measureContext??=document.createElement("canvas").getContext("2d");
    measureContext.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    let longest=0;
    for(const step of task.steps)longest=Math.max(longest,measureContext.measureText(step.label).width);
    const labelBox=20+parseFloat(style.columnGap)+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+2;
    const minWidth=Math.max(6*size,longest+labelBox);
    const columns=Math.max(1,Math.min(narrow?3:4,Math.floor((grid.clientWidth+gap)/(minWidth+gap))));
    grid.style.setProperty("--step-columns",columns);
    const limit=narrow?6:columns*2,full=panel.dataset.full==="true";
    const count=full?task.steps.length:Math.min(limit,task.steps.length);
    // Preserve mounted controls when resizing. Only the changing tail needs updating.
    while(grid.children.length>count)grid.lastElementChild.remove();
    if(grid.children.length<count)grid.insertAdjacentHTML("beforeend",task.steps.slice(grid.children.length,count).map(step=>stepLabel(task.id,step)).join(""));
    const more=panel.querySelector("[data-act=moreSteps]");
    more.hidden=limit>=task.steps.length;
    if(!more.hidden)more.textContent=full?"項目をたたむ":"残り"+(task.steps.length-count)+"項目を表示";
  }
}
export function actions(t) {
  if(t.state==="done")return `<div class="row">${btn("state","取り組む課題に戻す",{id:t.id,v:"active",cl:"primary"})}${btn("state","提出待ちに戻す",{id:t.id,v:"waiting"})}</div>`;
  if(t.state==="waiting")return `<div class="row">${btn("state","提出した",{id:t.id,v:"done",cl:"green",ic:"check"})}${btn("state","取り組む課題に戻す",{id:t.id,v:"active"})}${btn("consult","相談",{id:t.id,ic:"chat"})}</div>`;
  return `<div class="actions">${btn("state","完了",{id:t.id,v:"done",ic:"check",cl:"green"})}${btn("state","提出待ちに追加",{id:t.id,v:"waiting"})}${btn("consult","相談",{id:t.id,ic:"chat",cl:"subtle"})}</div>`;
}
export function grip(id,group,label) {
  return btn("position","",{id,v:group,cl:"handle",ic:"grip",extra:`aria-label="${att(label)}の順番を変更" title="ドラッグ、上下キー、または押して順番を変更"`});
}
export function card(t,{primary=false,full=false,sort=false,plan=false,expanded=primary,context="priority"}={}) {
  const name=taskName(t),range=rangeText(t.range),n=t.steps.filter(x=>x.checked).length;
  const toggle=btn("toggleCard",expanded?"閉じる":"詳細を展開",{id:t.id,v:context,cl:"card-toggle",ic:"down",extra:`aria-expanded="${expanded}" aria-label="${att(name)}の${expanded?"詳細を閉じる":"詳細を展開"}"`});
  return `<article class="card ${primary?"first":""} ${expanded?"open":"compact"}" data-card="${att(t.id)}" data-context="${context}" ${sort?`data-group="tasks" data-row="${att(t.id)}"`:""}>
    <div class="band"><div class="subject-row">${sort?grip(t.id,"tasks",name):icon(plan?"flag":"book")}<span class="subject">${esc(t.subjectName)}</span></div>${due(t)}</div>
    <div class="card-body"><div class="card-info"><div class="card-top"><button type="button" class="card-link" data-act="detail" data-id="${att(t.id)}" aria-label="${att(name)}"><span class="card-name">${esc(name)}</span>${icon("arrow")}</button></div>
    ${range||t.consult||t.planned?`<div class="card-meta">${range?`<span class="range">${esc(range)}</span>`:""}${tags(t)}</div>`:""}
    ${plan?`<div class="plan-time">${late(t)?"期限後":days(today(),t.due)===0?"今日が期限":"期限まであと"+days(today(),t.due)+"日"}</div>`:""}
    </div><div class="card-side"><div class="card-summary">${t.steps.length?`<div class="home-progress"><progress value="${n}" max="${t.steps.length}" aria-label="チェック項目の進捗"></progress><span aria-label="${n}件完了、全${t.steps.length}件">${n}/${t.steps.length}</span></div>`:""}${toggle}</div>
    ${expanded&&t.steps.length?`<div class="card-checks" data-full="${full}"><small>チェック項目</small>${steps(t,full,false)}${btn("moreSteps",full?"項目をたたむ":"残り"+Math.max(0,t.steps.length-6)+"項目を表示",{id:t.id,v:context,cl:"text",extra:`aria-expanded="${full}" ${t.steps.length<=6?"hidden":""}`})}</div>`:""}</div></div>
    ${expanded?`<div class="card-actions">${actions(t)}</div>`:""}</article>`;
}
export function empty(heading,note="",action="",ic="book") {
  return `<div class="empty"><span class="empty-icon">${icon(ic)}</span><h3>${esc(heading)}</h3>${note?`<p>${esc(note)}</p>`:""}${action}</div>`;
}
export function links(raw) {
  // Only explicitly typed HTTP(S) destinations become anchors. All display text is escaped.
  const re=/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"'「」『』（）。、]+)/gi;
  let out="",last=0,m;
  while((m=re.exec(raw))) {
    out+=esc(raw.slice(last,m.index));last=re.lastIndex;
    const dest=m[2]||m[3];let u;
    try{u=new URL(dest);}catch{out+=esc(m[0]);continue;}
    out+=["http:","https:"].includes(u.protocol)?`<a href="${att(u.href)}" target="_blank" rel="noopener noreferrer">${esc(m[1]||dest)}</a>`:esc(m[0]);
  }
  return out+esc(raw.slice(last));
}
export function download(payload,filename) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export const choice=(value,label,cl="")=>({value,label,cl});
export function ask(heading,html,buttons=[choice("yes","確定","primary")],validate=null) {
  const dialog=document.querySelector("#dialog"),prev=document.activeElement;
  const opts=[choice("cancel","キャンセル"),...buttons];
  dialog.innerHTML=`<form method="dialog"><h2 id="dialog-title">${esc(heading)}</h2><div class="dialog-content">${html}</div><div class="dialog-actions">${opts.map(b=>`<button type="button" data-answer="${att(b.value)}" class="${att(b.cl)}">${esc(b.label)}</button>`).join("")}</div></form>`;
  let dirty=false;dialog.dataset.dirty="";
  const closeCancel=()=>!dirty||window.confirm("入力した内容を破棄しますか？");
  return new Promise(ok=>{
    const finish=answer=>{
      const data=new FormData(dialog.querySelector("form"));
      dialog.onclick=null;dialog.oncancel=null;dialog.oninput=null;dialog.onsubmit=null;
      dialog.dataset.dirty="";dialog.close(); if(prev && prev.isConnected)prev.focus({preventScroll:true});ok({answer,data});
    };
    dialog.oninput=e=>{dirty=true;dialog.dataset.dirty="yes";if(validate)e.target.setCustomValidity?.("");};
    dialog.onclick=e=>{
      const b=e.target.closest("[data-answer]"); if(!b)return;
      if(b.dataset.answer==="cancel"&&!closeCancel())return;
      if(b.dataset.answer!=="cancel"){
        const form=dialog.querySelector("form");
        if(validate)validate(form);
        if(!form.reportValidity())return;
      }
      finish(b.dataset.answer);
    };
    dialog.onsubmit=e=>{e.preventDefault();};
    dialog.oncancel=e=>{e.preventDefault();if(closeCancel())finish("cancel");};
    dialog.showModal();const start=dialog.querySelector("[autofocus]")||dialog.querySelector('[data-answer="cancel"]');start.focus();
  });
}
export async function confirmAction(heading,text,label="確定",danger=false) {
  return (await ask(heading,`<p class="lines">${esc(text)}</p>`,[choice("yes",label,danger?"danger":"primary")])).answer==="yes";
}

