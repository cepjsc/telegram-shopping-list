/* Отрисовка интерфейса и Sortable */
function renderTabs(){
 const tabs=$("tabs");tabs.innerHTML="";
 data.lists.slice().sort((a,b)=>a.order-b.order).forEach(list=>{
  const b=document.createElement("button");
  b.className="tab"+(list.id===activeListId?" active":"");
  b.textContent=list.icon+" "+list.name;
  b.onclick=()=>navigateToList(list.id);
  tabs.appendChild(b);
 });
 const active=tabs.querySelector(".tab.active");
 if(active)requestAnimationFrame(()=>active.scrollIntoView({behavior:"smooth",block:"nearest",inline:"center"}));
}
function renderShopSelect(){
 const list=currentList();const select=$("shopInput");select.innerHTML='<option value="">Без магазина</option>';
 if(list)list.shops.slice().sort((a,b)=>a.order-b.order).forEach(s=>select.add(new Option(s.name,s.id)));
}
function shopName(list,id){return id?(list.shops.find(s=>s.id===id)?.name||"Магазин удалён"):"Без магазина"}
function groupItems(items,list,target){
 const root=$(target);
 if(root._groupSortable){root._groupSortable.destroy();root._groupSortable=null}
 root.innerHTML="";
 const q=$("searchInput").value.trim().toLowerCase();
 const filtered=items.map((x,i)=>({...x,_index:i})).filter(x=>!q||x.name.toLowerCase().includes(q));
 if(!filtered.length){root.innerHTML='<div class="empty">'+(q?"Ничего не найдено":"Пока пусто")+'</div>';return}
 const shopIds=[...list.shops.slice().sort((a,b)=>a.order-b.order).map(s=>s.id),null];
 const used=new Set();
 shopIds.forEach(shopId=>{
  const group=filtered.filter(x=>(x.shopId||null)===shopId);if(!group.length)return;
  used.add(shopId);
  const block=document.createElement("section");block.className="shopGroup";block.dataset.shopId=shopId||"";
  const title=document.createElement("div");title.className="shopTitle";
  if(shopId&&!q){const drag=document.createElement("span");drag.className="groupDragHandle";drag.textContent="⠿";drag.title="Перетащить всю группу магазина";drag.setAttribute("aria-label","Перетащить группу магазина");title.appendChild(drag)}
  const titleText=document.createElement("span");titleText.textContent="🏪 "+shopName(list,shopId);title.appendChild(titleText);block.appendChild(title);
  const ul=document.createElement("ul");ul.dataset.status=target==="todoGroups"?"todo":"done";ul.dataset.shopId=shopId||"";
  group.forEach(item=>ul.appendChild(makeItem(item,list,target==="todoGroups"?"todo":"done")));
  block.appendChild(ul);root.appendChild(block);setupSortable(ul,list,target==="todoGroups"?"todo":"done");
 });
 filtered.filter(x=>!used.has(x.shopId||null)).forEach(item=>{
  const block=document.createElement("section");block.className="shopGroup";block.dataset.shopId=item.shopId||"";
  const title=document.createElement("div");title.className="shopTitle";
  if(item.shopId&&!q){const drag=document.createElement("span");drag.className="groupDragHandle";drag.textContent="⠿";drag.title="Перетащить всю группу магазина";title.appendChild(drag)}
  const titleText=document.createElement("span");titleText.textContent="🏪 "+shopName(list,item.shopId);title.appendChild(titleText);block.appendChild(title);
  const ul=document.createElement("ul");ul.dataset.status=target==="todoGroups"?"todo":"done";ul.dataset.shopId=item.shopId||"";
  ul.appendChild(makeItem(item,list,target==="todoGroups"?"todo":"done"));block.appendChild(ul);root.appendChild(block);setupSortable(ul,list,target==="todoGroups"?"todo":"done");
 });
 if(!q&&typeof Sortable!=="undefined"){
  root._groupSortable=new Sortable(root,{
   draggable:".shopGroup[data-shop-id]:not([data-shop-id=''])",
   handle:".groupDragHandle",
   animation:180,
   delay:180,
   delayOnTouchOnly:true,
   touchStartThreshold:4,
   forceFallback:true,
   fallbackOnBody:true,
   onEnd:function(){
    const active=currentList();if(!active||active.id!==list.id)return;
    const visibleIds=Array.from(root.querySelectorAll(".shopGroup[data-shop-id]")).map(block=>block.dataset.shopId).filter(id=>id&&active.shops.some(shop=>shop.id===id));
    const visibleSet=new Set(visibleIds);
    const fullOrder=active.shops.slice().sort((a,b)=>a.order-b.order).map(shop=>shop.id);
    let cursor=0;
    const merged=fullOrder.map(id=>visibleSet.has(id)?visibleIds[cursor++]:id);
    merged.forEach((id,index)=>{const shop=active.shops.find(item=>item.id===id);if(shop)shop.order=index});
    saveData();render();
   }
  });
 }
}
function makeItem(item,list,status){
 const li=document.createElement("li");li.dataset.id=item.id;
 const left=document.createElement("div");left.className="leftPart";
 const drag=document.createElement("span");drag.className="dragHandle";drag.textContent="⠿";drag.title="Перетащить";drag.setAttribute("aria-label","Перетащить товар");left.appendChild(drag);
 const check=document.createElement("input");check.type="checkbox";check.checked=status==="done";check.onchange=()=>toggleDone(item.id,status);
 const name=document.createElement("span");name.className="itemName";name.textContent=item.name;name.onclick=()=>editName(item.id,status);
 left.append(check,name);
 const tools=document.createElement("div");tools.className="itemTools";
 if(status==="todo"){
  const amount=document.createElement("div");amount.className="itemAmount";
  const minus=document.createElement("button");minus.textContent="−";minus.onclick=()=>changeAmount(item.id,-1);
  const val=document.createElement("input");val.className="amountInput";val.value=item.amount;val.inputMode="decimal";val.onchange=()=>setAmount(item.id,val.value);
  const plus=document.createElement("button");plus.textContent="+";plus.onclick=()=>changeAmount(item.id,1);
  amount.append(minus,val,plus);tools.append(amount);
 }else{
  const amount=document.createElement("span");amount.style.cssText="font-size:12px;color:#9aabba";const actual=item.purchase?.actualAmount??item.amount;amount.textContent=actual+" "+(item.purchase?.actualUnit||item.unit);tools.append(amount);
 }
 const unit=document.createElement("button");unit.className="unitBtn";unit.textContent=item.unit;unit.onclick=()=>editUnit(item.id,status);tools.append(unit);
 const shop=document.createElement("select");shop.className="shopSelect";shop.title="Изменить магазин";shop.add(new Option("Без магазина",""));
 list.shops.slice().sort((a,b)=>a.order-b.order).forEach(s=>shop.add(new Option(s.name,s.id)));
 shop.value=item.shopId||"";shop.onchange=()=>changeShop(item.id,status,shop.value);tools.append(shop);
 if(status==="done"){const del=document.createElement("button");del.className="deleteBtn";del.textContent="✖";del.onclick=()=>deleteDone(item.id);tools.append(del)}
 li.append(left,tools);return li;
}
function setupSortable(ul,list,status){
 if(typeof Sortable==="undefined"){console.error("Sortable.js не загружен");return}
 if($("searchInput").value.trim())return;
 new Sortable(ul,{
  group:{name:"shopping-"+status,pull:true,put:true},
  handle:".dragHandle",
  animation:0,
  delay:180,
  delayOnTouchOnly:true,
  touchStartThreshold:4,
  forceFallback:false,
  onStart:function(){document.body.classList.add("sorting-items")},
  onEnd:function(evt){
   document.body.classList.remove("sorting-items");
   const active=currentList();
   if(!active||active.id!==list.id)return;
   const moved=active[status].find(x=>x.id===evt.item.dataset.id);
   if(moved)moved.shopId=evt.to.dataset.shopId||null;
   const root=$(status==="todo"?"todoGroups":"doneGroups");
   let order=0;
   root.querySelectorAll("ul").forEach(group=>{
    group.querySelectorAll("li[data-id]").forEach(row=>{
     const item=active[status].find(x=>x.id===row.dataset.id);
     if(item)item.order=order++;
    });
   });
   active[status].sort((a,b)=>(a.order||0)-(b.order||0));
   saveData();
   render();
  }
 });
}
let uiInitialAnimationPending=true;
function toggleCostEnabled(enabled){const list=currentList();if(!list)return;list.costEnabled=!!enabled;saveData();render()}
function render(){ensureDefault();renderTabs();renderShopSelect();const list=currentList();groupItems(list.todo,list,"todoGroups");groupItems(list.done,list,"doneGroups");renderExpenseSummary();if(uiInitialAnimationPending){document.body.classList.add("ui-entering");uiInitialAnimationPending=false;setTimeout(()=>document.body.classList.remove("ui-entering"),500)}}
