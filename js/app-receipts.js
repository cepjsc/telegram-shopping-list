/* Отчёты, чеки и отмена покупки */
function renderExpenseReport(receipt){
 const list=currentList(),root=$("expenseReportBody");if(!list){root.innerHTML='<div class="expenseEmpty">Нет данных.</div>';return}
 const pendingItems=pendingReceiptItems(list),selected=receipt||(pendingItems.length?null:(list.receipts[list.receipts.length-1]||null)),items=selected?(selected.items||[]):aggregateReceiptItems(pendingItems);
 const total=items.reduce((sum,item)=>sum+(item.purchase?.hasPrice?Number(item.purchase.total)||0:0),0),shopIds=[...new Set([...list.shops.slice().sort((a,b)=>a.order-b.order).map(shop=>shop.id),...items.map(item=>item.purchase?.shopId??item.shopId??null)])],sections=[];
 shopIds.forEach(shopId=>{
  const group=items.filter(item=>(item.purchase?.shopId??item.shopId??null)===shopId);if(!group.length)return;
  const shopTotal=group.reduce((sum,item)=>sum+(item.purchase?.hasPrice?Number(item.purchase.total)||0:0),0);
  const rows=group.map(item=>{
   const purchase=item.purchase||{},lines=Array.isArray(purchase.lines)?purchase.lines:null,number=items.indexOf(item)+1;
   if(lines&&(lines.length>1||lines.some(line=>line.componentName&&!/^Цена\s*\d+$/i.test(String(line.componentName).trim())))){
    const detail=lines.map(line=>{const title=line.componentName?esc(line.componentName):esc(item.name),amount=esc(line.amount+" "+(line.unit||item.unit)),cost=line.hasPrice?esc(formatMoney(line.total)):'<span class="expenseNoPrice">цена не указана</span>',basis=line.hasPrice?'<small>'+esc(formatMoney(line.pricePerBase))+' '+esc(line.priceBaseLabel||"")+'</small>':"";return '<div class="expenseRow expenseDetail"><span>'+title+'<br><small>'+amount+'</small> '+basis+'</span><b>'+cost+'</b></div>'}).join("");
    return '<div class="expenseRow"><span><b>'+number+'. '+esc(item.name)+'</b></span><b>'+esc(formatMoney(purchase.total||0))+'</b></div>'+detail;
   }
   const quantity=purchase.actualAmount??item.amount,unit=purchase.actualUnit||item.unit,detail=purchase.hasPrice?esc(formatMoney(purchase.total)):'<span class="expenseNoPrice">цена не указана</span>',basis=purchase.hasPrice?'<small>'+esc(formatMoney(purchase.pricePerBase))+' '+esc(purchase.priceBaseLabel||"")+'</small>':"";
   return '<div class="expenseRow"><span>'+number+'. '+esc(item.name)+'<br><small>'+esc(quantity+" "+unit)+'</small> '+basis+'</span><b>'+detail+'</b></div>';
  }).join("");
  sections.push('<section class="expenseShop"><div class="expenseShopHead"><span>🏪 '+esc(shopName(list,shopId))+'</span><span>'+esc(formatMoney(shopTotal))+'</span></div>'+rows+'</section>');
 });
 const date=selected?.createdAt?new Date(selected.createdAt).toLocaleString():"";
 root.innerHTML='<div class="expenseEmpty">'+(selected?'Чек № '+esc(selected.number||"—")+' · '+esc(date):"Предварительный просмотр текущей покупки")+'</div>'+(sections.join("")||'<div class="expenseEmpty">В чеке пока нет товаров с учётом пропусков.</div>')+'<div class="expenseGrand"><span>Итого</span><b>'+esc(formatMoney(total))+'</b></div><div class="expenseEmpty">Товаров в чеке: '+items.length+'. Товары без цены не входят в сумму.</div>';
}
function receiptCanAggregateUnit(unit){
 // Объединяем любые одинаковые единицы измерения, если совпадает цена за единицу.
 return true;
}
function receiptLinePriceKey(line){
 if(!line.hasPrice||!Number.isFinite(Number(line.pricePerBase))||!(Number(line.priceBase)>0))return null;
 const perUnit=Number(line.pricePerBase)/Number(line.priceBase);
 return String(Math.round(perUnit*1000000)/1000000);
}
function aggregateReceiptItems(items){
 const productGroups=new Map(),orderedGroups=[];
 const normalizedName=value=>String(value||"").trim().toLocaleLowerCase();
 items.forEach(item=>{
  const purchase=item.purchase||{},shopId=purchase.shopId??item.shopId??null;
  const sourceLines=Array.isArray(purchase.lines)&&purchase.lines.length?purchase.lines:[{
   componentName:"",amount:purchase.actualAmount??item.amount,unit:purchase.actualUnit||item.unit||"шт",
   hasPrice:!!purchase.hasPrice,total:purchase.total,pricePerBase:purchase.pricePerBase,
   priceBase:purchase.priceBase,priceBaseLabel:purchase.priceBaseLabel
  }];
  sourceLines.forEach((sourceLine,lineIndex)=>{
   const line={...sourceLine,amount:Number(sourceLine.amount)||0,unit:String(sourceLine.unit||item.unit||"шт").trim(),
    hasPrice:!!sourceLine.hasPrice,total:sourceLine.hasPrice&&Number.isFinite(Number(sourceLine.total))?Number(sourceLine.total):null};
   const canMerge=receiptCanAggregateUnit(line.unit);
   const productKey=[normalizedName(item.name),shopId||"",line.unit.toLocaleLowerCase()].join("|");
   let group;
   if(canMerge){
    group=productGroups.get(productKey);
    if(!group){
     group={id:item.id,name:item.name,shopId,lines:new Map(),sourceCount:0};
     productGroups.set(productKey,group);orderedGroups.push(group);
    }
    group.sourceCount++;
   }else{
    group={id:item.id,name:item.name,shopId,lines:new Map(),sourceCount:1};
    orderedGroups.push(group);
   }
   const priceKey=receiptLinePriceKey(line),componentKey=normalizedName(line.componentName);
   const lineKey=!canMerge||priceKey===null
    ?"separate|"+item.id+"|"+lineIndex
    :[componentKey,line.unit.toLocaleLowerCase(),priceKey].join("|");
   const saved=group.lines.get(lineKey);
   if(!saved)group.lines.set(lineKey,{...line});
   else{
    saved.amount+=line.amount;
    if(saved.hasPrice&&line.hasPrice)saved.total=(Number(saved.total)||0)+(Number(line.total)||0);
   }
  });
 });
 return orderedGroups.map(group=>{
  const lines=Array.from(group.lines.values()).map(line=>({...line,
   amount:Math.round((Number(line.amount)||0)*1000)/1000,
   total:line.hasPrice?Math.round((Number(line.total)||0)*100)/100:null
  }));
  if(lines.length>1)lines.forEach((line,index)=>{if(/^Цена\s*\d+$/i.test(String(line.componentName||"").trim()))line.componentName=group.name+" "+(index+1)});
  const priced=lines.filter(line=>line.hasPrice),total=priced.reduce((sum,line)=>sum+(Number(line.total)||0),0),first=lines[0]||{};
  const purchase={hasPrice:priced.length>0,total:priced.length?Math.round(total*100)/100:null,
   actualAmount:lines.length===1?first.amount:0,actualUnit:lines.length===1?first.unit:"",
   shopId:group.shopId,lines,sourceCount:group.sourceCount};
  if(lines.length===1)Object.assign(purchase,{pricePerBase:first.pricePerBase,priceBase:first.priceBase,priceBaseLabel:first.priceBaseLabel});
  return {id:group.id,name:group.name,amount:purchase.actualAmount,unit:purchase.actualUnit,shopId:group.shopId,purchase};
 });
}
function openCancelPurchaseModal(){
 const list=currentList();if(!list)return;
 const items=pendingReceiptItems(list).slice().sort((a,b)=>String(b.purchase?.purchasedAt||"").localeCompare(String(a.purchase?.purchasedAt||"")));
 const root=$("cancelPurchaseList");
 if(!items.length){root.innerHTML='<div class="expenseEmpty">В текущем чеке ещё нет покупок, которые можно отменить.</div>'}
 else root.innerHTML=items.map(entry=>{
  const p=entry.purchase||{},amount=entry.amount??p.actualAmount??1,unit=entry.unit||p.actualUnit||"шт",shop=shopName(list,p.shopId??entry.shopId??null),price=p.hasPrice&&Number.isFinite(Number(p.total))?formatMoney(p.total):"цена не указана";
  const time=p.purchasedAt?new Date(p.purchasedAt).toLocaleString():"";
  return '<label class="cancelPurchaseRow"><input type="checkbox" value="'+esc(entry.id)+'"><span class="cancelPurchaseInfo"><b>'+esc(entry.name)+'</b><small>'+esc(amount+" "+unit)+' · '+esc(shop)+' · '+esc(price)+'</small>'+(time?'<small>'+esc(time)+'</small>':"")+'</span></label>';
 }).join("");
 $("cancelPurchaseModal").style.display="flex";
}
function closeCancelPurchaseModal(){$("cancelPurchaseModal").style.display="none"}
function confirmCancelPurchases(){
 const list=currentList();if(!list)return;
 const selected=new Set(Array.from($("cancelPurchaseList").querySelectorAll('input[type="checkbox"]:checked')).map(input=>input.value));
 if(!selected.size){alert("Выбери хотя бы одну покупку.");return}
 const removed=(list.currentPurchases||[]).filter(entry=>selected.has(entry.id));
 if(!removed.length){closeCancelPurchaseModal();return}
 list.currentPurchases=(list.currentPurchases||[]).filter(entry=>!selected.has(entry.id));
 const affectedIds=new Set(removed.map(entry=>entry.itemId).filter(Boolean));
 affectedIds.forEach(itemId=>{
  if(list.currentPurchases.some(entry=>entry.itemId===itemId))return;
  const index=list.done.findIndex(item=>item.id===itemId);
  if(index>=0){
   const item=list.done.splice(index,1)[0];
   item.purchase=null;
   list.todo.unshift(item);
  }
  list.counterPurchasedIds=(list.counterPurchasedIds||[]).filter(id=>id!==itemId);
 });
 // Отменяется только выбранная запись покупки; остальные покупки этого товара остаются в чеке.
 saveData();closeCancelPurchaseModal();render();
}
function createReceipt(){
 const list=currentList();if(!list||!list.costEnabled)return;
 const covered=pendingReceiptItems(list);
 if(!covered.length){alert("В текущем списке пока нет новых покупок для чека.");return}
 if(!Array.isArray(list.receipts))list.receipts=[];
 const receipt={id:uid(),number:list.receipts.length+1,createdAt:new Date().toISOString(),items:aggregateReceiptItems(covered)};
 list.receipts.push(receipt);
 // Чек хранит собственный снимок покупок. Карточки товаров больше не управляют его содержимым.
 list.currentPurchases=[];
 list.counterPurchasedIds=[];
 list.counterTotal=list.todo.length; // совместимость со старыми версиями данных
 saveData();render();renderExpenseReport(receipt);$("expenseReportModal").style.display="flex";
}
function openExpenseReport(){renderExpenseReport();$("expenseReportModal").style.display="flex"}
