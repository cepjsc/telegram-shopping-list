/* Управление категориями и магазинами */
function createList(){openListEditor(null)}
function manageList(){renderListManager();$("listManageModal").style.display="flex"}
function renderListManager(){
 const root=$("listManageList");root.innerHTML="";
 if(!data.lists.length){root.innerHTML='<div class="empty">Списков пока нет.</div>';return}
 data.lists.slice().sort((a,b)=>a.order-b.order).forEach(list=>{
  const row=document.createElement("div");row.className="listManageRow";row.dataset.id=list.id;
  const drag=document.createElement("span");drag.className="manageDrag";drag.textContent="⠿";drag.title="Перетащить категорию";
  const name=document.createElement("div");name.className="listManageName";name.textContent=list.icon+" "+list.name;name.title="Нажмите, чтобы изменить";name.onclick=()=>openListEditor(list.id);
  const edit=document.createElement("button");edit.className="manageIconBtn";edit.textContent="✏️";edit.title="Изменить";edit.onclick=()=>openListEditor(list.id);
  const del=document.createElement("button");del.className="manageIconBtn manageDeleteBtn";del.textContent="❌";del.title="Удалить";del.onclick=()=>removeList(list.id);
  row.append(drag,name,edit,del);root.appendChild(row);
 });
 if(typeof Sortable!=="undefined")new Sortable(root,{handle:".manageDrag",animation:160,delay:180,delayOnTouchOnly:true,touchStartThreshold:4,forceFallback:true,fallbackOnBody:true,onEnd:()=>{
  root.querySelectorAll(".listManageRow").forEach((row,i)=>{const item=data.lists.find(x=>x.id===row.dataset.id);if(item)item.order=i});
  saveData();renderTabs();
 }});
}
function closeListManage(){$("listManageModal").style.display="none"}
function openListEditor(listId){
 window.editingListId=listId;const list=listId?data.lists.find(x=>x.id===listId):null;
 $("listEditorTitle").textContent=list?"Изменить категорию":"Новая категория";
 $("listNameInput").value=list?list.name:"";$("listIconInput").value=list?list.icon:"📦";
 $("listEditorModal").style.display="flex";setTimeout(()=>$("listNameInput").focus(),100);
}
function closeListEditor(){$("listEditorModal").style.display="none";window.editingListId=null}
function saveListEditor(){
 const name=$("listNameInput").value.trim(),icon=$("listIconInput").value.trim()||"📦";if(!name){alert("Введи название категории.");return}
 const id=window.editingListId,list=id?data.lists.find(x=>x.id===id):null;
 if(data.lists.some(x=>x.id!==id&&x.name.toLowerCase()===name.toLowerCase())){alert("Категория с таким названием уже есть.");return}
 if(list){list.name=name;list.icon=icon}else{const created=normalizeList({name,icon,order:data.lists.length},data.lists.length);data.lists.push(created);activeListId=created.id}
 saveData();render();closeListEditor();renderListManager();
}
function removeList(listId){
 const list=data.lists.find(x=>x.id===listId);if(!list)return;
 if(data.lists.length===1){alert("Нельзя удалить последнюю категорию.");return}
 if(!confirm("Удалить категорию «"+list.name+"» вместе со всеми её товарами?"))return;
 data.lists=data.lists.filter(x=>x.id!==listId);
 if(activeListId===listId)activeListId=data.lists.slice().sort((a,b)=>a.order-b.order)[0].id;
 data.lists.forEach((x,i)=>x.order=i);saveData();render();renderListManager();
}
function createShop(){openShopEditor(null)}
function manageShops(){
 const list=currentList();if(!list)return;
 renderShopManager();
 $("shopManageModal").style.display="flex";
}
function renderShopManager(){
 const list=currentList(),root=$("shopManageList");root.innerHTML="";
 if(!list||!list.shops.length){root.innerHTML='<div class="empty">Пока нет магазинов. Добавь первый магазин.</div>';return}
 list.shops.slice().sort((a,b)=>a.order-b.order).forEach(shop=>{
  const row=document.createElement("div");row.className="shopManageRow";row.dataset.id=shop.id;
  const drag=document.createElement("span");drag.className="manageDrag";drag.textContent="⠿";drag.title="Перетащить магазин";
  const name=document.createElement("div");name.className="shopManageName";name.textContent="🏪 "+shop.name;name.title="Нажмите, чтобы изменить";name.onclick=()=>openShopEditor(shop.id);
  const edit=document.createElement("button");edit.className="manageIconBtn";edit.textContent="✏️";edit.title="Изменить";edit.onclick=()=>openShopEditor(shop.id);
  const del=document.createElement("button");del.className="manageIconBtn manageDeleteBtn";del.textContent="❌";del.title="Удалить";del.onclick=()=>removeShop(shop.id);
  row.append(drag,name,edit,del);root.appendChild(row);
 });
 if(typeof Sortable!=="undefined")new Sortable(root,{handle:".manageDrag",animation:160,delay:180,delayOnTouchOnly:true,touchStartThreshold:4,forceFallback:true,fallbackOnBody:true,onEnd:()=>{
  const active=currentList();if(!active||active.id!==list.id)return;
  root.querySelectorAll(".shopManageRow").forEach((row,i)=>{const shop=active.shops.find(x=>x.id===row.dataset.id);if(shop)shop.order=i});
  saveData();render();
 }});
}
function closeShopManage(){$("shopManageModal").style.display="none"}
function openShopEditor(shopId){
 editingShopId=shopId;
 const list=currentList(),shop=shopId?list.shops.find(s=>s.id===shopId):null;
 $("shopEditorTitle").textContent=shop?"Изменить магазин":"Новый магазин";
 $("shopNameInput").value=shop?shop.name:"";
 $("shopEditorModal").style.display="flex";
 setTimeout(()=>$("shopNameInput").focus(),100);
}
function closeShopEditor(){$("shopEditorModal").style.display="none";editingShopId=null}
function saveShopEditor(){
 const list=currentList(),name=$("shopNameInput").value.trim();
 if(!name){alert("Введи название магазина.");return}
 if(list.shops.some(s=>s.id!==editingShopId&&s.name.toLowerCase()===name.toLowerCase())){alert("Такой магазин уже есть в этом списке.");return}
 if(editingShopId){const shop=list.shops.find(s=>s.id===editingShopId);if(shop)shop.name=name}
 else list.shops.push({id:uid(),name,order:list.shops.length});
 saveData();render();closeShopEditor();renderShopManager();
}
function removeShop(shopId){
 const list=currentList(),shop=list.shops.find(s=>s.id===shopId);if(!shop)return;
 if(!confirm("Удалить магазин «"+shop.name+"»? Его товары останутся в списке, но станут «Без магазина»."))return;
 list.shops=list.shops.filter(s=>s.id!==shopId);
 [...list.todo,...list.done].forEach(item=>{if(item.shopId===shopId)item.shopId=null;if(item.purchase?.shopId===shopId)item.purchase.shopId=null});
 saveData();render();renderShopManager();
}
