/* Переключение категорий, поиск и свайпы */
function closeExpenseReport(){$("expenseReportModal").style.display="none"}

function orderedLists(){return data.lists.slice().sort((a,b)=>a.order-b.order)}
function changeListByDirection(dx){
 const lists=orderedLists();
 if(lists.length<2)return;
 const i=Math.max(0,lists.findIndex(l=>l.id===activeListId));
 const step=dx<0?1:-1;
 const nextIndex=(i+step+lists.length)%lists.length;
 switchListAnimated(lists[nextIndex].id,step);
}
function navigateToList(listId){
 if(listId===activeListId)return;
 const lists=orderedLists(),from=lists.findIndex(l=>l.id===activeListId),to=lists.findIndex(l=>l.id===listId);
 if(to<0)return;
 const forward=(to-from+lists.length)%lists.length;
 const backward=(from-to+lists.length)%lists.length;
 const direction=forward<=backward?1:-1;
 switchListAnimated(listId,direction);
}
function switchListAnimated(listId,direction){
 const area=$("pageSwipe");
 if(!area||listId===activeListId){activeListId=listId;render();return}
 area.style.transition="transform .19s cubic-bezier(.22,.75,.25,1),opacity .16s ease";
 area.style.transform="translateX("+(-direction*window.innerWidth*.32)+"px)";
 area.style.opacity=".35";
 setTimeout(()=>{
  activeListId=listId;
  render();
  area.style.transition="none";
  area.style.transform="translateX("+(direction*window.innerWidth*.28)+"px)";
  area.style.opacity=".45";
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   area.style.transition="transform .23s cubic-bezier(.22,.75,.25,1),opacity .2s ease";
   area.style.transform="translateX(0)";
   area.style.opacity="1";
  }));
 },190);
}
function onSearchInput(){
 const value=$("searchInput").value;
 $("clearSearch").classList.toggle("visible",value.length>0);
 render();
}
function clearSearch(){
 $("searchInput").value="";
 $("clearSearch").classList.remove("visible");
 render();
 $("searchInput").focus();
}
function setupSwipe(){
 const area=$("pageSwipe");
 let startX=0,startY=0,lastRawDx=0,tracking=false,horizontal=false;
 const threshold=()=>Math.round(window.innerWidth*.75);
 area.addEventListener("touchstart",e=>{
  if(e.touches.length!==1)return;
  const target=e.target;
  if(target.closest("input,textarea,select") || target.closest("button:not(.tab)") || target.closest("[contenteditable=true]"))return;
  startX=e.touches[0].clientX;startY=e.touches[0].clientY;
  lastRawDx=0;tracking=true;horizontal=false;
  area.classList.add("swiping");
 },{passive:true});
 area.addEventListener("touchmove",e=>{
  if(!tracking||e.touches.length!==1)return;
  const dx=e.touches[0].clientX-startX,dy=e.touches[0].clientY-startY;
  if(!horizontal){
   if(Math.abs(dy)>Math.abs(dx)*1.15){tracking=false;area.classList.remove("swiping");return}
   if(Math.abs(dx)<10)return;
   horizontal=true;
  }
  if(horizontal){
   e.preventDefault();
   const lists=orderedLists(),index=lists.findIndex(l=>l.id===activeListId);
   const atEdge=(dx>0&&index===0)||(dx<0&&index===lists.length-1);
   lastRawDx=dx;
   area.style.transform="translateX("+(atEdge?dx*.18:dx*.68)+"px)";
  }
 },{passive:false});
 const finish=(cancelled=false)=>{
  if(!tracking)return;
  tracking=false;area.classList.remove("swiping");
  const dx=lastRawDx,lists=orderedLists();
  if(!cancelled&&horizontal&&lists.length>1&&Math.abs(dx)>=threshold()){
   const direction=dx<0?-1:1;
   area.style.transition="transform .2s cubic-bezier(.22,.75,.25,1)";
   area.style.transform="translateX("+(direction<0?-window.innerWidth:window.innerWidth)+"px)";
   setTimeout(()=>{
    changeListByDirection(direction);
    area.style.transition="none";
    area.style.transform="translateX("+(direction<0?window.innerWidth:-window.innerWidth)+"px)";
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
     area.style.transition="transform .22s cubic-bezier(.22,.75,.25,1)";
     area.style.transform="translateX(0)";
    }));
   },200);
  }else{
   area.style.transition="transform .22s cubic-bezier(.22,.75,.25,1)";
   area.style.transform="translateX(0)";
  }
  startX=0;lastRawDx=0;horizontal=false;
 };
 area.addEventListener("touchend",()=>finish(false),{passive:true});
 area.addEventListener("touchcancel",()=>finish(true),{passive:true});
}
