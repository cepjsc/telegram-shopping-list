/* Синхронизация с сервером */
function saveData(){localRevision++;pendingSync=true;writeCache();setStatus(navigator.onLine?"⏳ Отправка…":"⏳ Сохранено офлайн");clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncWithServer(),800)}
function payload(){return {...data,baseRevision:data.revision}}
async function loadData(){
 const cached=readCache();if(cached){data=cached.data;pendingSync=cached.pending;lastSync=cached.lastSync;ensureDefault();render();setStatus(pendingSync?"⏳ Ждёт отправки":"📡 Проверка…")}
 else{ensureDefault();render();setStatus("🔄 Загрузка…")}
 if(!navigator.onLine){setStatus("📡 Оффлайн · кэш");return}
 await syncWithServer({initial:true,hadCache:!!cached});
}
async function manualSync(){if(!navigator.onLine){setStatus("📡 Оффлайн · кэш");return}await syncWithServer({manual:true})}
async function syncWithServer(opts={}){
 if(syncInProgress){syncRequested=true;return}
 if(!navigator.onLine){setStatus("📡 Оффлайн · кэш");return}
 syncInProgress=true;const start=localRevision;setStatus(pendingSync?"⏳ Отправка…":"🔄 Синхронизация…",true);
 try{
  if(pendingSync){
   const response=await fetch(API_URL,{method:"POST",body:JSON.stringify(payload())});
   const result=await response.json();
   if(result.conflict){
    const remote=migrateLocal(result.data).data;
    const keepLocal=confirm("На сервере есть более свежие изменения.\n\nОК — оставить мои изменения и отправить их поверх серверных.\nОтмена — загрузить серверную версию.");
    if(keepLocal){data.revision=remote.revision;pendingSync=true;writeCache();syncRequested=true}
    else{data=remote;pendingSync=false;activeListId=data.lists[0]?.id||null;render();writeCache();lastSync=Date.now();showSynced()}
   }else if(!result.ok)throw new Error(result.error||"Ошибка сохранения");
   else if(start===localRevision){data.revision=result.revision;data.updatedAt=result.updatedAt;pendingSync=false;lastSync=Date.now();writeCache();showSynced()}
   else{data.revision=result.revision;writeCache();syncRequested=true}
  }else{
   const response=await fetch(API_URL,{method:"GET",cache:"no-store"});const remote=await response.json();
   if(!remote||!Array.isArray(remote.lists))throw new Error("Сервер вернул неверный формат");
   if(start===localRevision&&!pendingSync){data=migrateLocal(remote).data;activeListId=data.lists[0]?.id||null;ensureDefault();lastSync=Date.now();writeCache();render();showSynced()}
   else{pendingSync=true;writeCache();syncRequested=true}
  }
 }catch(e){console.log("Sync error",e);setStatus(pendingSync?"⏳ Изменения не отправлены":"📡 Сервер недоступен")}
 finally{syncInProgress=false;if(syncRequested){syncRequested=false;if(navigator.onLine)setTimeout(()=>syncWithServer(),250)}}
}
