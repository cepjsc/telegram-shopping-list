/* Запуск приложения и регистрация Service Worker */
window.addEventListener("online",()=>syncWithServer());window.addEventListener("offline",()=>setStatus("📡 Оффлайн · кэш"));
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&navigator.onLine)syncWithServer()});
setupSwipe();$("clearSearch").classList.toggle("visible",!!$("searchInput").value);loadSiteVersion();loadData();

if ("serviceWorker" in navigator && location.protocol === "https:") {
 window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").then(r=>r.update().catch(()=>{})).catch(e=>console.log("SW",e)));
}
