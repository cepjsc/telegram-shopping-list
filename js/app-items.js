/* Добавление и редактирование товаров */
function openModal(){$("modal").style.display="flex";$("nameInput").value="";setTimeout(()=>$("nameInput").focus(),100)}
function closeModal(){$("modal").style.display="none"}
function addItem(){
 const list=currentList(),name=$("nameInput").value.trim();if(!name)return;
 list.todo.unshift({id:uid(),name,amount:Number($("amountInput").value)>0?Number($("amountInput").value):1,unit:$("unitInput").value,shopId:$("shopInput").value||null,order:0});
 if(Number.isFinite(list.counterTotal))list.counterTotal++;
 saveData();closeModal();render();
}
function findItem(id,status){const list=currentList();return (status==="done"?list.done:list.todo).find(x=>x.id===id)}
function toggleDone(id,status){
 const list=currentList(),from=status==="done"?list.done:list.todo,index=from.findIndex(x=>x.id===id);if(index<0)return;
 if(status==="todo"&&list.costEnabled){openPurchaseModal(id);return}
 movePurchaseItem(id,status,null);
}
function movePurchaseItem(id,status,purchase){
 const list=currentList(),from=status==="done"?list.done:list.todo,to=status==="done"?list.todo:list.done,index=from.findIndex(x=>x.id===id);if(index<0)return;
 const sourceRoot=$(status==="done"?"doneGroups":"todoGroups");
 const rows=Array.from(sourceRoot.querySelectorAll("li[data-id]"));
 const rowIndex=rows.findIndex(row=>row.dataset.id===id);
 const anchor=rows[rowIndex+1]||rows[rowIndex-1];
 const anchorId=anchor?.dataset.id||null;
 const anchorTop=anchor?anchor.getBoundingClientRect().top:(sourceRoot.previousElementSibling?.getBoundingClientRect().top??0);
 const anchorTitle=!anchor;
 const item=from.splice(index,1)[0];
 if(!Array.isArray(list.counterPurchasedIds))list.counterPurchasedIds=[];
 if(status==="todo"){
  item.purchase=purchase||{hasPrice:false,total:null,purchasedAt:new Date().toISOString(),actualAmount:item.amount,actualUnit:item.unit,shopId:item.shopId||null};
  if(!list.counterPurchasedIds.includes(item.id))list.counterPurchasedIds.push(item.id);
 }else{
  item.purchase=null;
  list.counterPurchasedIds=list.counterPurchasedIds.filter(savedId=>savedId!==item.id);
  // Повторное добавление товара из «Куплено» — новая запланированная покупка.
  if(Number.isFinite(list.counterTotal))list.counterTotal++;
 }
 to.unshift(item);
 if(status==="todo"){$("searchInput").value="";$("clearSearch").classList.remove("visible")}
 saveData();render();
 if(status==="todo")requestAnimationFrame(()=>$("searchInput").focus());
 requestAnimationFrame(()=>{
  let restored=null;
  if(anchorId)restored=Array.from(sourceRoot.querySelectorAll("li[data-id]")).find(row=>row.dataset.id===anchorId);
  else if(anchorTitle)restored=sourceRoot.previousElementSibling;
  if(restored){const shift=restored.getBoundingClientRect().top-anchorTop;if(Math.abs(shift)>1)window.scrollBy(0,shift)}
 });
}
function deleteDone(id){const list=currentList();list.done=list.done.filter(x=>x.id!==id);list.counterPurchasedIds=(list.counterPurchasedIds||[]).filter(savedId=>savedId!==id);list.counterTotal=list.todo.length+list.counterPurchasedIds.length;saveData();render()}
function changeShop(id,status,shopId){
 const item=findItem(id,status);if(!item)return;
 const sourceRoot=$(status==="done"?"doneGroups":"todoGroups");
 const rows=Array.from(sourceRoot.querySelectorAll("li[data-id]"));
 const rowIndex=rows.findIndex(row=>row.dataset.id===id);
 const anchor=rows[rowIndex+1]||rows[rowIndex-1];
 const anchorId=anchor?.dataset.id||null;
 const anchorTop=anchor?anchor.getBoundingClientRect().top:(sourceRoot.previousElementSibling?.getBoundingClientRect().top??0);
 const anchorTitle=!anchor;
 item.shopId=shopId||null;if(status==="done"&&item.purchase)item.purchase.shopId=item.shopId;saveData();render();
 requestAnimationFrame(()=>{
  let restored=null;
  if(anchorId)restored=Array.from(sourceRoot.querySelectorAll("li[data-id]")).find(row=>row.dataset.id===anchorId);
  else if(anchorTitle)restored=sourceRoot.previousElementSibling;
  if(restored){const shift=restored.getBoundingClientRect().top-anchorTop;if(Math.abs(shift)>1)window.scrollBy(0,shift)}
 });
}
function changeAmount(id,delta){const item=findItem(id,"todo");if(!item)return;let n=Number(item.amount)||1;n=Math.max(.5,n+(delta>0?(n<1?.5:1):-(n>1?1:.5)));item.amount=Math.round(n*10)/10;saveData();render()}
function setAmount(id,value){const item=findItem(id,"todo"),n=Number(String(value).replace(",","."));if(item&&n>0){item.amount=n;saveData();render()}}
function editName(id,status){const item=findItem(id,status);if(!item)return;const name=prompt("Название товара:",item.name);if(name&&name.trim()){item.name=name.trim();saveData();render()}}
function editUnit(id,status){
 unitTarget={id,status};const units=["шт","кг","г","л","мл","уп","пач"];$("unitChoices").innerHTML="";
 units.forEach(u=>{const b=document.createElement("button");b.className="secondary";b.textContent=u;b.style.margin="3px";b.onclick=()=>{const item=findItem(id,status);if(item){item.unit=u;saveData();render()}closeUnitModal()};$("unitChoices").appendChild(b)});
 $("unitModal").style.display="flex";
}
function closeUnitModal(){$("unitModal").style.display="none"}

