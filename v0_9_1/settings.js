import {VERSION,visible,kinds,generatable,commonBooks,presets,newSubject,newBook,addMaster,copy} from "./model.js";
import {esc,att,icon,btn,title,section,grip,choice,ask,confirmAction} from "./ui.js";
const opt=(v,n,sel)=>`<option value="${att(v)}" ${v===sel?"selected":""}>${esc(n)}</option>`;
const checks=(name,list)=>list.map(([v,n])=>`<label class="checkline"><input type="checkbox" name="${name}" value="${att(v)}">${esc(n)}</label>`).join("");
export function masterList(p,s) {
  const subjects=p.subjects.filter(x=>!x.removed);
  const row=(x,group,open=false)=>`<div class="master-row" data-group="${att(group)}" data-row="${att(x.id)}">${grip(x.id,group,x.name)}${group==="subjects"?btn("expandSubject",x.name,{id:x.id,ic:"book",cl:"master-name",extra:`aria-expanded="${open}"`}):`<span class="master-name">${esc(x.name)}</span>`}${!x.visible?'<small>非表示</small>':""}${btn("masterEdit","編集",{id:x.id,v:group,cl:"text"})}</div>`;
  return `<div class="row master-tools">${btn("preset","教科の一括登録")}${btn("bulkBooks","教材の一括登録")}${btn("newMaster","教科を追加",{v:"subjects",ic:"plus"})}</div>${subjects.length?`<div class="box master-list">${subjects.map(x=>{
    const open=s.expanded===x.id;
    return row(x,"subjects",open)+(open?`<div class="books">${x.books.filter(b=>!b.removed).map(b=>row(b,x.id)).join("")}${btn("newMaster","教材を追加",{v:x.id,ic:"plus",cl:"text"})}</div>`:"");
  }).join("")}</div>`:`<div class="box inset"><h3>教科を設定しましょう</h3><p>中学校・高等学校の教科をまとめて登録するか、使う教科を一つずつ追加できます。</p></div>`}`;
}
export const cutoffs={"6":"半年以上前","12":"1年以上前","24":"2年以上前",all:"すべての完了済み"};
function dataView(s,d){
  const p=d.prefs,size=d.bytes<1024?(d.bytes+" B"):d.bytes<1048576?(d.bytes/1024).toFixed(1)+" KiB":(d.bytes/1048576).toFixed(2)+" MiB";
  const stats=["取り組む課題","提出待ち","完了済み"].map((x,i)=>`<div><dt>${x}</dt><dd>${d.counts[i]}<small> 件</small></dd></div>`).join("");
  const r=s.restore;
  const preview=r?`<div class="review"><h3>復元する内容</h3><p>書出し日時　${esc(new Date(r.file.exportedAt).toLocaleString("ja-JP"))}</p><p>課題 ${r.file.data.tasks.length}件 ／ 教科 ${r.file.data.prefs.subjects.filter(x=>!x.removed).length}件 ／ 教材 ${r.file.data.prefs.subjects.filter(x=>!x.removed).reduce((n,x)=>n+x.books.filter(y=>!y.removed).length,0)}件</p><p>現在のデータはすべて置き換わります。必要な場合は先に書き出してください。</p><div class="row">${btn("export","置換前にバックアップ")}${btn("restoreApply","全体を置き換える",{cl:"danger"})}${btn("restoreCancel","キャンセル")}</div></div>`:"";
  return section("保存データの状況",`<div class="box inset"><dl class="counts">${stats}</dl><p>課題データの容量（概算）　<strong>${size}</strong></p>${btn("persist","端末に永続保存をリクエスト",{cl:"text"})}</div>`)
    +section("バックアップ・復元",`<div class="box inset"><p>このブラウザの課題・設定を、1つのJSONファイルで保存します。</p><p class="quiet">最終書出し　${p.lastExport?esc(new Date(p.lastExport).toLocaleString("ja-JP")):"まだありません"}</p><div class="row">${btn("export","バックアップを書き出す",{ic:"save",cl:"primary"})}<label class="file-button">復元ファイルを選ぶ<input type="file" id="restoreFile" accept=".json,application/json" aria-label="復元ファイルを選ぶ"></label></div>${preview}</div>`)
    +section("完了済み課題の整理",`<div class="box inset"><label>削除する完了時期<select id="cutoff">${Object.entries(cutoffs).map(([v,l])=>opt(v,l,s.cutoff)).join("")}</select></label>${btn("cleanup","対象件数を確認",{cl:"text"})}
    ${s.clean?`<div class="review"><h3>削除対象　${s.clean.count}件</h3><p>${esc(cutoffs[s.cutoff])}の課題と、その下位項目・メモ・相談記録を削除します。取り組む課題・提出待ち・教科教材設定は保持します。</p><div class="row">${btn("export","削除前にバックアップ")}${btn("cleanupApply","削除へ進む",{cl:"danger",extra:s.clean.count?"":"disabled"})}${btn("cleanupCancel","キャンセル")}</div></div>`:""}</div>`);
}
export function settings(s,d){
  const mode=s.settingsTab;
  return title("設定")+`<div class="segmented">${["教科・教材","データ管理"].map((n,i)=>btn("settingsTab",n,{v:i?"data":"masters",cl:mode===(i?"data":"masters")?"selected":"",extra:`aria-pressed="${mode===(i?"data":"masters")}"`})).join("")}</div>`+
    (mode==="data"?dataView(s,d):section("教科・教材",masterList(d.prefs,s)))+`<footer>課題サポート　v${VERSION}　${btn("version","更新情報",{cl:"text"})}</footer>`;
}
export async function masterDialog(action,group,id,prefs) {
  const p=copy(prefs), subject=p.subjects.find(s=>s.id===group),isSubject=group==="subjects";
  const list=isSubject?p.subjects:subject?subject.books:[];
  if(action==="preset") {
    const res=await ask("教科の一括登録","<p>使う教科を選んで始められます。既存の教科は保持します。</p>",[...Object.keys(presets),"自分で設定"].map(k=>choice(k,k)));
    if(res.answer==="cancel"||res.answer==="自分で設定")return null;
    for(const n of presets[res.answer])addMaster(p.subjects,newSubject(n),true);
  }else if(action==="bulkBooks") {
    const available=p.subjects.filter(x=>!x.removed);
    if(!available.length)throw new Error("先に教科を追加してください。");
    const res=await ask("教材の一括登録",`<h3>登録先の教科</h3><div class="check-grid">${checks("sub",available.map(x=>[x.id,x.name]))}</div><h3>追加する教材</h3><div class="check-grid">${checks("book",Object.entries(commonBooks).map(([n,k])=>[n,n+"（"+kinds[k]+"）"]))}</div>`,[choice("ok","まとめて登録","primary")]);
    if(res.answer==="cancel")return null;
    const selected=res.data.getAll("sub"),books=res.data.getAll("book");
    if(!selected.length||!books.length)throw new Error("登録先の教科と教材をそれぞれ選んでください。");
    for(const x of available.filter(x=>selected.includes(x.id)))for(const n of books)addMaster(x.books,newBook(n,commonBooks[n],generatable(commonBooks[n])),true);
  }else{
    const cur=list.find(x=>x.id===id),noun=isSubject?"教科":"教材",m=cur|| (isSubject?newSubject(""):newBook(""));
    const res=await ask(noun+(cur?"を編集":"を追加"),`<label>${noun}名<input name="name" maxlength="100" value="${att(m.name)}" required autofocus></label>${isSubject?"":`<label>範囲の初期値<select name="kind">${Object.entries(kinds).map(([k,n])=>opt(k,n,m.kind)).join("")}</select></label><label class="checkline"><input type="checkbox" name="generate" ${m.generate?"checked":""}>数値の範囲から下位項目を作る</label>`}<label class="checkline"><input type="checkbox" name="visible" ${m.visible?"checked":""}>登録時の選択肢に表示</label>`,[...(cur?[choice("delete","削除","danger-text")]:[]),choice("ok","保存","primary")]);
    if(res.answer==="cancel")return null;
    if(res.answer==="delete") {
      if(!await confirmAction(noun+"を削除しますか？",m.name+"を選択肢から削除します。登録済みの課題名とチェックは保持します。","削除する",true))return null;
      m.removed=true;m.visible=false;
    }else{
      const name=String(res.data.get("name")).trim(),others=list.filter(x=>x.id!==m.id);
      addMaster(others,{...m,name});m.name=name;m.visible=res.data.has("visible");
      if(!isSubject){m.kind=res.data.get("kind");m.generate=generatable(m.kind)&&res.data.has("generate");}
      if(!cur)list.push(m);
    }
  }
  return p;
}

