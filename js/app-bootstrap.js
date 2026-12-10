/* Запуск приложения и регистрация Service Worker */
window.addEventListener("online",()=>syncWithServer());window.addEventListener("offline",()=>setStatus("📡 Оффлайн · кэш"));
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&navigator.onLine)syncWithServer()});
setupSwipe();$("clearSearch").classList.toggle("visible",!!$("searchInput").value);loadSiteVersion();loadData();
