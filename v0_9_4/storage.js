import {SCHEMA, initialPrefs, copy, band, plus, today} from "./model.js";
import {validateBackup} from "./validation.js";
export const dbName=path=>"kadai-support.rc.v094/"+path;
export class Conflict extends Error {
  constructor(){super("別の画面で保存内容が変わりました。最新の内容を読み直してください。");this.name="Conflict";}
}
const measure=t=>new TextEncoder().encode(JSON.stringify(t)).byteLength;
const req=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});
const end=tx=>new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error||new Error("保存を中断しました。"));});
function scan(q,each) {
  return new Promise((ok,no)=>{q.onerror=()=>no(q.error);q.onsuccess=()=>{
    const cur=q.result;
    if(!cur) {ok();return;}
    try {if(each(cur)===false) ok(); else cur.continue();} catch(e){no(e);}
  };});
}
export async function openStore(name=dbName(new URL(".",document.baseURI).pathname),notice=()=>{}) {
  try { return await openVersion(name,notice); }
  catch(error) {
    if(error.name!=="VersionError") throw error;
    // Some engines report the pending higher version briefly while an upgrade is rolling back.
    // Request the identical version once more; a genuinely newer database still rejects it.
    await new Promise(resolve=>setTimeout(resolve,160));
    return openVersion(name,notice);
  }
}
function openVersion(name,notice) {
  return new Promise((ok,no)=>{
    const q=indexedDB.open(name,SCHEMA);
    q.onblocked=()=>notice("別のタブを閉じると、保存領域の準備を続けられます。",false);
    q.onerror=()=>no(q.error);
    q.onupgradeneeded=e=>{
      const db=q.result;
      if(e.oldVersion!==0){q.transaction.abort();return;}
      db.createObjectStore("meta").put({rev:0,bytes:0,prefs:initialPrefs()},"root");
      const tasks=db.createObjectStore("tasks",{keyPath:"id"});
      tasks.createIndex("state","state");
      tasks.createIndex("waitingAddedAt","waitingAddedAt");
      tasks.createIndex("consultAddedAt","consultAddedAt");
      tasks.createIndex("span",["state","due","createdDay"]);
      tasks.createIndex("history",["state","completedAt","id","subjectName","bookName","detail","completedDay"]);
      tasks.createIndex("subject",["state","subjectName"]);
      tasks.createIndex("finishedDay",["state","completedDay"]);
    };
    q.onsuccess=()=>{
      const db=q.result;
      db.onversionchange=()=>{db.close();notice("保存領域の版が変わりました。入力中の内容を控えてから読み直してください。",true);};
      ok(new Store(db));
    };
  });
}
export class Store {
  constructor(db){this.db=db;}
  async read(fn) {
    const tx=this.db.transaction(["meta","tasks"],"readonly"),done=end(tx);done.catch(()=>{});
    const [m,data]=await Promise.all([req(tx.objectStore("meta").get("root")),fn(tx.objectStore("tasks"))]);
    await done; if(!m) throw new Error("保存情報を読み込めません。バックアップを確認してください。");
    return {...m,...data};
  }
  home(){return this.read(async s=>{const [active,waiting,total]=await Promise.all([req(s.index("state").getAll("active")),req(s.index("state").getAll("waiting")),req(s.count())]);return {active,waiting,total};});}
  task(id){return this.read(async s=>({task:await req(s.get(id)),active:await req(s.index("state").getAll("active"))}));}
  stats(){return this.read(async s=>({counts:await Promise.all(["active","waiting","done"].map(v=>req(s.index("state").count(v))))}));}
  all(){return this.read(async s=>({tasks:await req(s.getAll())}));}
  calendar(start,showDone,day=today()) {
    return this.read(async s=>{
      const span=s.index("span"), found=[], overdue=[];
      const reads=["active","waiting"].concat(showDone?["done"]:[]).map(state=>
        scan(span.openKeyCursor(IDBKeyRange.bound([state,start],[state,[]])),c=>{
          if(band({due:c.key[1],createdDay:c.key[2]},start)) found.push(c.primaryKey);
        }));
      for(const st of ["active","waiting"]) reads.push(scan(span.openKeyCursor(IDBKeyRange.bound([st],[st,day],false,true)),c=>{overdue.push(c.primaryKey);}));
      await Promise.all(reads);
      const ids=Array.from(new Set(found.concat(overdue)));
      const data=new Map(await Promise.all(ids.map(async id=>[id,await req(s.get(id))])));
      return {rows:found.map(id=>data.get(id)),overdue:overdue.map(id=>data.get(id))};
    });
  }
  archive({query="",subject="",from="",until="",cursor=null},limit=25) {
    return this.read(async s=>{
      const names=[],keys=[],needle=query.normalize("NFKC").trim().toLocaleLowerCase();
      const lo=["done",from ? plus(from,-1)+"T00:00:00.000Z" : ""];
      const upper=until ? ["done",plus(until,1)+"T23:59:59.999Z",[]] : ["done",[]];
      const bounds=IDBKeyRange.bound(lo,cursor||upper,false,!!cursor);
      await Promise.all([
        scan(s.index("subject").openKeyCursor(IDBKeyRange.bound(["done"],["done",[]]),"nextunique"),c=>{names.push(c.key[1]);}),
        scan(s.index("history").openKeyCursor(bounds,"prev"),c=>{
          const k=c.key;
          if(subject && k[3]!==subject) return;
          if((from && k[6]<from)||(until && k[6]>until)) return;
          if(needle && !(k[4]+" "+k[5]).normalize("NFKC").toLocaleLowerCase().includes(needle)) return;
          keys.push({id:c.primaryKey,key:k});
          if(keys.length>limit) return false;
        })
      ]);
      const page=keys.slice(0,limit);
      return {items:await Promise.all(page.map(x=>req(s.get(x.id)))),names,cursor:keys.length>limit?page[limit-1].key:null};
    });
  }
  cleanupPreview(cutoff){
    return this.read(async s=>({count:await req(s.index("finishedDay").count(this.cleanupRange(cutoff)))}));
  }
  cleanupRange(cutoff){return IDBKeyRange.bound(["done"],cutoff?["done",cutoff]:["done",[]]);}
  async write(expected,change) {
    if(change.replace) validateBackup(change.replace);
    const tx=this.db.transaction(["meta","tasks"],"readwrite"),complete=end(tx);complete.catch(()=>{});
    const root=tx.objectStore("meta"),s=tx.objectStore("tasks");
    try {
      const current=await req(root.get("root"));
      if(!current||current.rev!==expected)throw new Conflict();
      let bytes=current.bytes,p=copy(change.prefs||current.prefs);
      if(change.replace) {
        p=copy(change.replace.data.prefs);bytes=0;
        const obsolete=new Set(await req(s.getAllKeys()));
        const incoming=change.replace.data.tasks;
        // Avoid clear-and-reinsert of the same keys. Limit outstanding requests in this single transaction.
        for(let i=0;i<incoming.length;i+=96){
          const chunk=incoming.slice(i,i+96);
          await Promise.all(chunk.map(async t=>{obsolete.delete(t.id);bytes+=measure(t);return req(s.put(t));}));
        }
        const discarded=Array.from(obsolete);
        for(let i=0;i<discarded.length;i+=96){
          await Promise.all(discarded.slice(i,i+96).map(async id=>req(s.delete(id))));
        }
      } else if(change.cleanup) {
        const range=this.cleanupRange(change.cleanup.cutoff);
        const count=await req(s.index("finishedDay").count(range));
        if(count!==change.cleanup.count || (change.cleanup.day && change.cleanup.day!==today()))throw new Conflict();
        await scan(s.index("finishedDay").openCursor(range),c=>{bytes-=measure(c.value);c.delete();});
      } else {
        for(const id of change.remove||[]) {const old=await req(s.get(id));if(old){s.delete(id);bytes-=measure(old);}}
        for(const task of change.put||[]) {
          const old=await req(s.get(task.id));
          let t=task;
          // Only a newly recorded addition advances the clock. Undo and restoration keep the original instant.
          const field=change.additionField;
          if(field) {
            if(!["waitingAddedAt","consultAddedAt"].includes(field)||old?.[field]||!t[field])throw new Error("追加日時を確認してください。");
            const newest=await req(s.index(field).openKeyCursor(null,"prev"));
            if(newest && t[field]<=newest.key) {
              const next=new Date(Date.parse(newest.key)+1).toISOString();
              if(next.length!==24)throw new Error("追加日時が記録できる範囲を超えています。バックアップ内の日時を確認してください。");
              t={...t,[field]:next};
            }
          }
          s.put(t);bytes+=measure(t)-(old?measure(old):0);
        }
      }
      if(!change.metaOnly && !change.replace)p.dirty=true;
      root.put({rev:current.rev+1,bytes,prefs:p},"root");
      await complete;
      return current.rev+1;
    } catch(e){try{tx.abort();}catch{} await complete.catch(()=>{});throw e;}
  }
}

