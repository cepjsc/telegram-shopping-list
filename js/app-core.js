/* Основные данные, нормализация и локальное хранилище */
const API_URL="https://script.google.com/macros/s/AKfycbxS1TAlGtBXdksEppy27IksJfLF8L02M-OV7v6rR8MbgRfFJXxrAj2WDtUEo9nQWevV/exec";
const CACHE_KEY="shopping_list_cache_v2", OLD_CACHE_KEYS=["shopping_list_cache_v1","shopping_cache"];
const ICONS=["🛒","💊","🏠","🎁","🐾","🚗","🧰","📦","🎨","⚽"];
let data={schemaVersion:2,revision:0,lists:[]},activeListId=null,pendingSync=false,lastSync=0;
let localRevision=0,syncInProgress=false,syncRequested=false,syncTimer=null,unitTarget=null,editingShopId=null;
const $=id=>document.getElementById(id);
function uid(){return "id-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10)}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function currentList(){return data.lists.find(x=>x.id===activeListId)||data.lists[0]||null}
function normalizeItem(x,i){return {id:x.id||uid(),name:String(x.name||"").trim(),amount:Number(x.amount)>0?Number(x.amount):1,unit:x.unit||"шт",shopId:x.shopId||null,order:Number.isFinite(x.order)?x.order:i,purchase:x.purchase&&typeof x.purchase==="object"?{...x.purchase}:null}}
function normalizeList(x,i){
 const todo=(Array.isArray(x.todo)?x.todo:[]).map(normalizeItem),done=(Array.isArray(x.done)?x.done:[]).map(normalizeItem);
 const doneIds=new Set(done.map(item=>item.id));
 const counterPurchasedIds=Array.isArray(x.counterPurchasedIds)?x.counterPurchasedIds.filter(id=>typeof id==="string"&&doneIds.has(id)):[];
 const currentPurchases=Array.isArray(x.currentPurchases)?x.currentPurchases.filter(p=>p&&typeof p==="object").map(p=>({...p,id:p.id||uid(),purchase:p.purchase&&typeof p.purchase==="object"?{...p.purchase}:null})):done.filter(item=>counterPurchasedIds.includes(item.id)&&item.purchase&&!item.purchase.receiptId&&!item.purchase.skipReceipt).map(item=>({id:uid(),itemId:item.id,name:item.name,amount:item.purchase.actualAmount??item.amount,unit:item.purchase.actualUnit||item.unit,shopId:item.purchase.shopId??item.shopId??null,purchase:{...item.purchase}}));
 return {id:x.id||uid(),name:x.name||"Список "+(i+1),icon:x.icon||"🛒",order:Number.isFinite(x.order)?x.order:i,costEnabled:!!x.costEnabled,counterTotal:Number.isFinite(x.counterTotal)?Math.max(0,x.counterTotal):todo.length+counterPurchasedIds.length,counterPurchasedIds:[...new Set(counterPurchasedIds)],currentPurchases,currentReceiptTotal:Number.isFinite(x.currentReceiptTotal)?Math.max(0,x.currentReceiptTotal):0,currentReceiptShopName:String(x.currentReceiptShopName||""),receipts:Array.isArray(x.receipts)?x.receipts.filter(r=>r&&typeof r==="object").map(r=>({...r,items:Array.isArray(r.items)?r.items.map(item=>({...item,purchase:item.purchase&&typeof item.purchase==="object"?{...item.purchase}:null})):[]})):[],priceHistory:Array.isArray(x.priceHistory)?x.priceHistory.filter(p=>p&&typeof p==="object").map(p=>({...p})):[],shops:Array.isArray(x.shops)?x.shops.map((shop,j)=>({id:shop.id||uid(),name:shop.name||"Магазин "+(j+1),order:Number.isFinite(shop.order)?shop.order:j})):[],todo,done};
}
function migrateLocal(raw){
  if(raw&&Array.isArray(raw.lists))return {data:{schemaVersion:2,revision:Number(raw.revision)||0,updatedAt:raw.updatedAt||"",lists:raw.lists.map(normalizeList)},pending:!!raw.pendingSync,lastSync:Number(raw.lastSync)||0};
  if(raw&&Array.isArray(raw.todo)&&Array.isArray(raw.done)){
    return {data:{schemaVersion:2,revision:Number(raw.revision)||0,lists:[normalizeList({name:"Продукты",icon:"🛒",todo:raw.todo,done:raw.done},0)]},pending:!!raw.pendingSync,lastSync:Number(raw.lastSync)||0};
  }
  return null;
}
function readCache(){try{let raw=localStorage.getItem(CACHE_KEY);if(raw)return migrateLocal(JSON.parse(raw));for(const key of OLD_CACHE_KEYS){raw=localStorage.getItem(key);if(raw){const result=migrateLocal(JSON.parse(raw));if(result)return result}}}catch(e){console.log("Кэш недоступен",e)}return null}
function writeCache(){try{localStorage.setItem(CACHE_KEY,JSON.stringify({...data,pendingSync,lastSync,savedAt:Date.now()}));return true}catch(e){setStatus("⚠️ Ошибка локального сохранения");return false}}
function setStatus(s,spin=false){$("syncStatus").textContent=s;$("syncArea").title=s;$("syncArea").setAttribute("aria-label",s);$("syncIcon").classList.toggle("syncing",spin)}
function timeText(){return lastSync?new Date(lastSync).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):""}
function showSynced(){setStatus(lastSync?"☁️ "+timeText():"☁️ Синхр.")}
async function loadSiteVersion(){try{const r=await fetch("./version.json?nocache="+Date.now(),{cache:"no-store"});if(!r.ok)throw new Error("version");const m=await r.json();if(m&&m.version)$("siteVersion").textContent="v"+m.version}catch(e){$("siteVersion").textContent="версия недоступна"}}
function ensureDefault(){if(!data.lists.length)data.lists=[normalizeList({name:"Продукты",icon:"🛒"},0)];if(!activeListId||!data.lists.some(x=>x.id===activeListId))activeListId=data.lists[0].id}
