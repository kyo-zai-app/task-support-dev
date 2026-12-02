import {today,days,plus,dateText,deadlineOrder,waitingOrder,consultOrder,ordered,late,reminder,rangeText,taskName,states,band} from "./model.js";
import {esc,att,icon,btn,title,section,due,dateLabel,tags,card,progress,steps,actions,empty,links} from "./ui.js";
const byDate=a=>a.slice().sort(deadlineOrder);
export function listRow(t,action="",note="") {
  return `<div class="list-row" data-entry="${att(t.id)}"><div><span class="row-subject">${esc(t.subjectName)}</span>
    ${btn("detail",taskName(t),{id:t.id,cl:"list-name"})}${due(t)}${note?`<p class="lines">${esc(note)}</p>`:""}</div>${action}</div>`;
}
export function home(s,d) {
  const active=ordered(d.active,d.prefs),other=active.slice(3),plan=s.rest?[]:other.filter(t=>t.planned),waiting=d.waiting.slice().sort(waitingOrder),consult=active.concat(waiting).filter(t=>t.consult).sort(consultOrder);
  const soon=waiting.filter(t=>[0,1].includes(days(today(),t.due))).length,over=waiting.filter(t=>late(t)).length;
  const navItems=[["priority","優先順","list",null],["plan","計画課題","cal",plan.length],["waiting","提出待ち","wait",waiting.length],["consult","相談","chat",consult.length]];
  const nav=`<div class="home-nav" role="navigation" aria-label="ホーム内の移動">${navItems.map(([key,label,ic,count])=>`<button type="button" class="home-nav-button ${key===s.homeSection?"selected":""}" data-act="jumpHome" data-v="${key}" ${count===0?"disabled":""} ${key===s.homeSection?`aria-current="location"`:""} aria-label="${label}${count===null?"":` ${count}件`}${key==="waiting"&&(soon||over)?"、期限の注意あり":""}"><span class="home-nav-icon">${icon(ic)}${count?`<span class="nav-count ${key==="waiting"&&(soon||over)?"warn":""}">${count}</span>`:""}</span><span>${label}${key==="waiting"&&(soon||over)?'<span class="nav-warning" aria-hidden="true"> ⚠</span>':""}</span></button>`).join("")}</div>`;
  const makeCard=(t,i,context="priority")=>{const primary=context==="priority"&&i===0,key=context+":"+t.id;return card(t,{primary,sort:context==="priority",plan:context==="plan",context,full:s.homeMore?.has(key),expanded:s.homeExpanded?.has(key)?s.homeExpanded.get(key):primary&&!s.homeNarrow});};
  const area=(key,label,body,trail="")=>`<section id="home-${key}" class="home-area" data-home-section="${key}"><div class="section-title"><h2 tabindex="-1">${label}</h2>${trail}</div>${body}</section>`;
  const first=active[0];
  const reset=d.prefs.mode==="manual"?btn("auto","期限順に戻す",{cl:"reset-order"}):'<small class="auto-label">✓ 提出期限順</small>';
  const overdueActive=active.filter(t=>late(t)).length;
  const priorityTitle=`<span class="priority-heading">優先順${overdueActive?`<span class="amber overdue-count">${icon("clock")}期限後 ${overdueActive}件</span>`:""}</span>`;
  let body=area("priority",priorityTitle,first?`<div class="next-grid priority-list">${(s.rest?active:active.slice(0,3)).map((t,i)=>makeCard(t,i)).join("")}</div>${other.length?`<div class="order-tools">${btn("rest",s.rest?"閉じる":"残り"+other.length+"件を表示",{ic:"down",extra:`aria-expanded="${s.rest}"`})}</div>`:""}`:!d.prefs.subjects.some(x=>x.visible&&!x.removed)?empty("教科を設定しましょう","使う教科を登録してから、課題を追加できます。",btn("nav","教科を設定する",{v:"masters",cl:"primary",ic:"book"})):empty("取り組む課題はありません","＋ボタンから課題を登録しましょう。"),reset);
  if(plan.length)body+=area("plan","計画課題",`<div class="next-grid">${plan.map((t,i)=>makeCard(t,i,"plan")).join("")}</div>`);
  if(waiting.length)body+=area("waiting","提出待ち",`${soon||over?`<p class="waiting-summary amber">${soon?`今日・明日が期限：${soon}件`:""}${soon&&over?"　":""}${over?`期限後：${over}件`:""}</p>`:""}<div class="box status-list">${waiting.map(t=>listRow(t,btn("state","提出した",{id:t.id,v:"done",ic:"check",cl:"green"}))).join("")}</div>`);
  if(consult.length)body+=area("consult","相談",`<div class="box status-list">${consult.map(t=>listRow(t,btn("resolve","解決した",{id:t.id}),t.consultNote)).join("")}</div>`);
  if(reminder(d.prefs,d.total))body+=`<aside class="backup-note"><h3>バックアップを残しませんか</h3><div class="row">${btn("data","バックアップ")}${btn("snooze","30日後に再表示",{cl:"text"})}</div></aside>`;
  return title("ホーム",dateLabel())+`<div class="home-layout">${nav}<div class="home-content">${body}</div></div>`;
}
export function detail(s,t) {
  const toolbar=`<div class="toolbar">${btn("back","戻る",{ic:"back",cl:"text"})}${btn("edit","編集",{id:t.id,ic:"edit"})}</div>`;
  const note=t.memo?`<div class="memo lines">${links(t.memo)}</div>`:"";
  return toolbar+`<article class="detail box"><div class="band"><span class="subject">${icon("book")}${esc(t.subjectName)}</span>${due(t,true)}</div><div class="inset">
    ${t.state!=="active"||t.planned||t.consult?`<div class="detail-status">${t.state!=="active"?`<span>${icon(t.state==="done"?"check":"wait")}${states[t.state]}</span>`:""}${tags(t)}</div>`:""}
    <h1>${esc(taskName(t))}</h1>${rangeText(t.range)?`<p class="range">${esc(rangeText(t.range))}</p>`:""}
    ${t.steps.length?section("チェック項目",steps(t,true)):""}
    ${section("補足・メモ",note+btn("memo",t.memo?"メモを編集":"メモを追加",{id:t.id,ic:"edit",cl:"text"}))}
    ${t.consult?section("相談",(t.consultNote?`<p class="lines">${esc(t.consultNote)}</p>`:"")+btn("consult","相談を編集",{id:t.id,cl:"text"})+btn("resolve","解決した",{id:t.id})):""}
    ${t.lastConsult?`<details><summary>以前の相談内容</summary><p class="lines">${esc(t.lastConsult)}</p></details>`:""}
    <div class="detail-actions">${actions(t)}</div>
    <div class="record">登録日　${dateText(t.createdDay,true)}${t.previousDue?"<br>変更前の期限　"+esc(dateText(t.previousDue.day,true)):""}${t.completedDay?"<br>直近の完了日　"+esc(dateText(t.completedDay,true)):""}</div>
    ${btn("duplicate","この課題を複製",{id:t.id,cl:"text",ic:"copy"})}
    </div></article>`;
}
export function calendar(s,d) {
  const day=d.day||today(),start=plus(day,s.week*7),end=plus(start,6);
  const needsYear=due=>due.slice(0,4)!==start.slice(0,4)||due.slice(0,4)!==end.slice(0,4);
  let endWidth="";
  const overdue=byDate(d.overdue);let body="";
  if(overdue.length){
    body+=btn("overdue","期限を過ぎた課題 "+overdue.length+"件",{ic:"clock",cl:"overdue",extra:`aria-expanded="${s.overdue}"`});
    if(s.overdue)body+=`<div class="box status-list">${["active","waiting"].map(st=>{
      const items=overdue.filter(t=>t.state===st);
      return items.length?`<h3>${states[st]}</h3>${items.map(t=>listRow(t)).join("")}`:"";
    }).join("")}</div>`;
  }
  body+=`<div class="cal-controls"><div class="row">${btn("week","",{v:"-1",ic:"back",extra:'aria-label="前の7日間"'})}${btn("week","今日に戻る",{v:"0"})}${btn("week","",{v:"1",ic:"arrow",extra:'aria-label="次の7日間"'})}</div><label class="checkline"><input type="checkbox" data-act="doneCalendar" ${s.showDone?"checked":""}>完了した課題も表示</label></div>
    <h2 class="period">${dateText(start,true)} 〜 ${dateText(end,start.slice(0,4)!==end.slice(0,4))}</h2>`;
  const header=Array.from({length:7},(_,i)=>{
    const cellDay=plus(start,i),w="日月火水木金土"[new Date(cellDay+"T12:00:00Z").getUTCDay()];
    return `<div class="day ${cellDay===day?"current":""}">${cellDay===day?"今日":w}<b>${Number(cellDay.slice(8))}</b></div>`;
  }).join("");
  const rows=byDate(d.rows).map(t=>{
    const b=band(t,start);
    let endpoint="●";
    if(b.continues){
      const [year,month,date]=t.due.split("-");
      const withYear=needsYear(t.due);
      endpoint=(withYear?year+"/":"")+Number(month)+"/"+Number(date)+" ››";
      if(withYear||!endWidth)endWidth=withYear?" year-end":" date-end";
    }
    const cells=Array.from({length:7},(_,i)=>`<span class="cal-cell ${plus(start,i)===day?"current":""}" style="grid-column:${i+2}"></span>`).join("");
    const layout=b.continues?" continued":b.from===b.to && t.state!=="active"?" single-status":"";
    const mark=t.state==="waiting"?"提出待ち":t.state==="done"?"完了":"";
    return `<div class="cal-line"><button class="cal-label" data-act="detail" data-id="${att(t.id)}"><small>${esc(t.subjectName)}</small><b>${esc(taskName(t))}</b>${tags(t)}</button>${cells}
    <button class="ribbon ${t.state}${layout}" style="grid-column:${b.from+2}/${b.to+3}" data-act="detail" data-id="${att(t.id)}" aria-label="${att(taskName(t)+"、"+states[t.state]+"、期限 "+dateText(t.due,true))}" title="${att(dateText(t.due,true))}"><span>${t.state==="done"?"✓ ":t.state==="waiting"?"▣ ":""}${mark}</span><strong>${endpoint}</strong></button></div>`;
  }).join("");
  body+=`<div class="cal-scroll" tabindex="0" aria-label="7日間の課題。横にスクロールできます"><div class="cal-sheet${endWidth}"><div class="cal-line cal-head"><div class="cal-label">教科・課題名</div>${header}</div>${rows}</div></div>
   ${!rows?empty("この期間に表示する課題はありません","","","cal"):""}<div class="legend"><span>━ 取り組む課題</span><span>▣ 提出待ち</span>${s.showDone?"<span>✓ 完了</span>":""}<span>● 期限</span><span>›› 次週以降へ続く</span></div>`;
  return title("カレンダー",dateLabel())+body;
}
export function archive(s,d) {
  const f=s.filter;
  const options=(items,value)=>items.map(([v,n])=>`<option value="${att(v)}" ${v===value?"selected":""}>${esc(n)}</option>`).join("");
  return title("完了した課題")+`<p class="intro">課題を選ぶと、内容を確認したり、取り組む課題や提出待ちに戻したりできます。</p>
    <form id="searchform" class="box filters"><label>課題名<input name="query" type="search" value="${att(f.query)}" placeholder="課題名で検索"></label>
    <label>教科<select name="subject">${options([["","すべての教科"],...d.names.map(n=>[n,n])],f.subject)}</select></label>
    <label>完了時期<select name="period">${options([["","全期間"],["7","過去7日"],["30","過去30日"],["365","過去1年"],["range","期間を指定"]],f.period)}</select></label>
    <div class="date-range" ${f.period==="range"?"":"hidden"}><label>開始日<input type="date" name="from" value="${att(f.from)}"></label><label>終了日<input type="date" name="until" value="${att(f.until)}"></label></div>
    <button type="submit" class="primary">${icon("search")}検索</button></form>
    <div class="archive-results">${archiveResults(s,d)}</div>`;
}
export function archiveResults(s,d) {
  return `${d.items.length?`<div class="box history">${d.items.map(t=>listRow(t,"","完了日　"+dateText(t.completedDay,true))).join("")}</div>`:empty("該当する完了済み課題はありません","","","archive")}
    <div class="pager">${s.cursors.length>1?btn("page","前の25件",{v:"prev",ic:"back"}):""}${d.cursor?btn("page","次の25件",{v:"next",ic:"arrow"}):""}</div>`;
}

