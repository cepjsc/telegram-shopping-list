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
 list.currentReceiptTotal=0;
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



/* Редактируемый кассовый чек 1.10.16 */
let receiptViewMode="current",receiptEditingTarget=null,receiptReportRange=null,receiptEditContext=null;
function receiptEnsureTabs(){
 if(document.getElementById("receiptTabs"))return;
 const root=$("expenseReportBody"),tabs=document.createElement("div");tabs.id="receiptTabs";tabs.className="expenseTabs";
 tabs.innerHTML='<button id="receiptTabCurrent" class="active" onclick="setReceiptView(\'current\')">Текущий</button><button id="receiptTabHistory" onclick="setReceiptView(\'history\')">История</button><button id="receiptTabReports" onclick="setReceiptView(\'reports\')">Отчёты</button>';
 root.parentNode.insertBefore(tabs,root);
}
function setReceiptView(mode){receiptViewMode=mode;["current","history","reports"].forEach(x=>$("receiptTab"+x[0].toUpperCase()+x.slice(1))?.classList.toggle("active",x===mode));renderReceiptWorkspace()}
function openExpenseReport(){receiptEnsureTabs();receiptViewMode="current";receiptEditingTarget=null;receiptEditContext=null;setReceiptView("current");$("expenseReportModal").style.display="flex"}
function receiptUnitFactor(unit){return unit==="кг"||unit==="л"?1000:1}
function receiptUnitBase(unit){return unit==="кг"||unit==="л"?1000:1}
function receiptBaseLabel(unit){return unit==="кг"?"за 1 кг":unit==="г"?"за 1 г":unit==="л"?"за 1 л":unit==="мл"?"за 1 мл":unit==="уп"?"за 1 упаковку":unit==="пач"?"за 1 пачку":"за 1 шт"}
function receiptHistorySave(list,name,shopId,line,at){if(!line.hasPrice)return;if(!Array.isArray(list.priceHistory))list.priceHistory=[];const kind=unitKind(line.unit),key=priceHistoryKey(name,shopId,line.componentName||""),record={name,componentName:line.componentName||"",shopId:shopId||null,kind,pricePerBase:Number(line.pricePerBase),priceBase:Number(line.priceBase)||receiptUnitBase(line.unit),priceBaseAmount:Number(line.priceBaseAmount)||(Number(line.priceBase)||receiptUnitBase(line.unit))/receiptUnitFactor(line.priceBaseUnit||line.unit),priceBaseUnit:line.priceBaseUnit||line.unit,priceBaseLabel:line.priceBaseLabel||receiptBaseLabel(line.unit),estimated:!!line.estimated,updatedAt:at};const i=list.priceHistory.findIndex(x=>priceHistoryKey(x.name,x.shopId,x.componentName||"")===key&&x.kind===kind);if(i>=0)list.priceHistory[i]=record;else list.priceHistory.push(record)}
function receiptNormalizePurchase(item){const p=item.purchase||(item.purchase={});if(!Array.isArray(p.lines)||!p.lines.length)p.lines=[{componentName:"",amount:p.actualAmount??item.amount??1,unit:p.actualUnit||item.unit||"шт",hasPrice:!!p.hasPrice,total:p.total??null,pricePerBase:p.pricePerBase,priceBase:p.priceBase,priceBaseAmount:p.priceBaseAmount,priceBaseUnit:p.priceBaseUnit,priceBaseLabel:p.priceBaseLabel}];return p}
function receiptGetItems(){const list=currentList();if(!list)return [];if(receiptEditingTarget?.type==="receipt")return list.receipts.find(r=>r.id===receiptEditingTarget.id)?.items||[];return pendingReceiptItems(list)}
function receiptBuildRows(items){
 const rows=[];
 items.forEach((item,itemIndex)=>{const p=receiptNormalizePurchase(item);p.lines.forEach((line,lineIndex)=>rows.push({item,itemIndex,line,lineIndex,name:item.name||"",itemId:item.sourceItemId||item.itemId||item.id||null,shopId:p.shopId??item.shopId??null}))});
 const counts=new Map(),seen=new Map();
 rows.forEach(row=>{const key=(row.name||"").trim().toLocaleLowerCase()+"|"+String(row.line.unit||"шт").toLocaleLowerCase();counts.set(key,(counts.get(key)||0)+1)});
 rows.forEach(row=>{const key=(row.name||"").trim().toLocaleLowerCase()+"|"+String(row.line.unit||"шт").toLocaleLowerCase();const n=(seen.get(key)||0)+1;seen.set(key,n);row.variantCount=counts.get(key)||1;row.variantNumber=n});
 return rows;
}
function receiptSelectedShop(list,rows){
 const ids=[...new Set(rows.map(r=>r.shopId||"").filter(Boolean))];
 if(ids.length===1)return list.shops.find(s=>s.id===ids[0])?.name||"";
 return "";
}
function renderReceiptWorkspace(){
 const list=currentList(),root=$("expenseReportBody");if(!list)return;
 if(receiptViewMode==="current"){receiptEditingTarget=receiptEditingTarget?.type==="receipt"?receiptEditingTarget:{type:"pending"};renderEditableReceipt(list,root,receiptEditingTarget.type==="receipt"?list.receipts.find(r=>r.id===receiptEditingTarget.id):null)}
 else if(receiptViewMode==="history")renderReceiptHistory(list,root);
 else renderReceiptPeriodReport(list,root);
}

function renderEditableReceipt(list,root,receipt){
 const pending=!receipt,items=pending?pendingReceiptItems(list):receipt.items||[],rows=receiptBuildRows(items);
 const storedTotal=pending?Number(list.currentReceiptTotal)||0:Number(receipt.total)||0;
 const known=rows.reduce((s,r)=>s+(r.line.hasPrice?Number(r.line.total)||0:0),0);
 const totalValue=storedTotal>0?storedTotal:known;
 const shopValue=receipt?.shopName||list.currentReceiptShopName||receiptSelectedShop(list,rows);
 receiptEditContext={pending,receipt,items,rows,shopName:shopValue,total:totalValue};
 receiptEditingTarget=receipt?{type:"receipt",id:receipt.id}:{type:"pending"};
 let html='<div class="receiptPaper"><div class="receiptStoreHead"><div class="receiptPickerWrap receiptShopPicker"><input class="receiptStoreName" id="receiptStoreName" autocomplete="off" placeholder="Название магазина" value="'+esc(shopValue)+'"><div class="receiptPickerMenu" id="receiptShopPickerMenu"></div></div><div class="receiptPaperSub">'+(receipt?'ЧЕК № '+esc(receipt.number||"—")+' · ':'')+esc(new Date(receipt?.createdAt||Date.now()).toLocaleString())+'</div></div><div class="receiptDash"></div>';
 if(!rows.length)html+='<div class="receiptNoData">Пока нет покупок.</div>';
 rows.forEach((row,index)=>{
  const line=row.line,unit=line.unit||"шт",qty=Number(line.amount)||1,amount=line.hasPrice&&Number(line.total)>=0?Number(line.total):null;
  const unitPrice=amount!==null&&qty>0?amount/qty:"";
  const variant=row.variantCount>1&&row.variantNumber>1?'<span class="receiptVariant">Вариант '+row.variantNumber+'</span>':"";
  html+='<div class="receiptProduct" data-receipt-row="'+index+'"><div class="receiptProductNameRow"><div class="receiptPickerWrap receiptProductPicker"><input class="receiptProductName" autocomplete="off" data-r-name="'+index+'" value="'+esc(row.name)+'" placeholder="Название товара"><div class="receiptPickerMenu" data-r-picker-menu="'+index+'"></div></div>'+variant+'<button class="receiptRemoveLine" type="button" title="Удалить позицию" onclick="removeReceiptLine('+index+')">×</button></div><div class="receiptProductDetails"><div class="receiptQtyControls"><button type="button" onclick="adjustReceiptQty('+index+',-1)">−</button><input type="number" min="0.001" step="0.1" inputmode="decimal" data-r-qty="'+index+'" value="'+esc(qty)+'"><button type="button" onclick="adjustReceiptQty('+index+',1)">+</button><select data-r-unit="'+index+'">'+purchaseUnitOptions().map(u=>'<option value="'+u+'" '+(u===unit?'selected':'')+'>'+u+'</option>').join("")+'</select></div><label class="receiptPriceField">Цена за 1 '+esc(unit)+'<input type="number" min="0" step="0.01" inputmode="decimal" data-r-price="'+index+'" value="'+esc(unitPrice)+'" placeholder="—"></label><label class="receiptSumField">Сумма, ₽<input type="number" min="0" step="0.01" inputmode="decimal" data-r-total="'+index+'" value="'+(amount===null?"":esc(amount))+'" placeholder="—"></label></div><div class="receiptEstimateLabel" data-r-estimate="'+index+'">'+(line.estimated?'<span>Предполагаемая цена</span>':"")+'</div></div>';
 });
 const canEstimate=rows.some(r=>!r.line.hasPrice||r.line.estimated);
 html+='<div class="receiptDash"></div><div class="receiptTotalEdit"><span>ИТОГО</span><input id="receiptGrandTotal" type="number" min="0" step="0.01" inputmode="decimal" value="'+(totalValue>0?esc(totalValue):"")+'" placeholder="0,00 ₽"></div><div id="receiptEstimateSummary" class="receiptEstimateSummary"></div><div class="receiptPaperActions"><button class="secondary" onclick="saveReceiptWorkspace()">Сохранить</button>'+(pending?'<button class="primary" onclick="createReceipt()">Сформировать чек</button>':'<button class="secondary" onclick="setReceiptView(\'history\')">К архиву</button><button class="dangerReceipt" onclick="deleteReceipt(\''+esc(receipt.id)+'\')">Удалить чек</button>')+'</div></div>';
 root.innerHTML=html;
 receiptAttachLiveHandlers();
}
function receiptReadDomRows(){
 const root=$("expenseReportBody"),ctx=receiptEditContext;if(!ctx)return [];
 return ctx.rows.map((row,index)=>({row,index,name:root.querySelector('[data-r-name="'+index+'"]')?.value?.trim()||row.name,qty:parseDecimal(root.querySelector('[data-r-qty="'+index+'"]')?.value),unit:root.querySelector('[data-r-unit="'+index+'"]')?.value||row.line.unit||"шт",priceRaw:String(root.querySelector('[data-r-price="'+index+'"]')?.value??"").trim(),totalRaw:String(root.querySelector('[data-r-total="'+index+'"]')?.value??"").trim()})).filter(x=>!root.querySelector('[data-receipt-row="'+x.index+'"]')?.classList.contains("receipt-row-removed"));
}

function receiptPickerAttach(input,menu,values,onSelect){
 if(!input||!menu)return;
 const render=()=>{
  const q=input.value.trim().toLocaleLowerCase();
  const matches=values().filter(v=>String(v).toLocaleLowerCase().includes(q));
  menu.innerHTML="";
  if(!matches.length){menu.innerHTML='<div class="receiptPickerEmpty">Ничего не найдено</div>';menu.style.display="block";return}
  matches.forEach(value=>{
   const option=document.createElement("button");option.type="button";option.className="receiptPickerOption";option.textContent=value;
   option.addEventListener("mousedown",e=>e.preventDefault());
   option.addEventListener("click",()=>{input.value=value;menu.style.display="none";onSelect?.(value);input.dispatchEvent(new Event("change",{bubbles:true}))});
   menu.appendChild(option);
  });
  menu.style.display="block";
 };
 input.addEventListener("focus",render);input.addEventListener("click",render);input.addEventListener("input",render);
 input.addEventListener("keydown",e=>{if(e.key==="Escape")menu.style.display="none";if(e.key==="ArrowDown"&&menu.firstElementChild){e.preventDefault();menu.firstElementChild.focus()}});
 input.addEventListener("blur",()=>setTimeout(()=>{menu.style.display="none"},180));
}
function receiptAttachLiveHandlers(){
 const root=$("expenseReportBody"),ctx=receiptEditContext;if(!ctx)return;
 const list=currentList();
 receiptPickerAttach($("receiptStoreName"),$("receiptShopPickerMenu"),()=>list.shops.slice().sort((a,b)=>a.order-b.order).map(s=>s.name));
 ctx.rows.forEach((row,i)=>receiptPickerAttach(root.querySelector('[data-r-name="'+i+'"]'),root.querySelector('[data-r-picker-menu="'+i+'"]'),()=>[...new Set([...list.todo,...list.done].map(x=>x.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ru")),()=>refreshReceiptVariantBadges()));
 const sync=(changed,index)=>{
  const qtyEl=root.querySelector('[data-r-qty="'+index+'"]'),priceEl=root.querySelector('[data-r-price="'+index+'"]'),totalEl=root.querySelector('[data-r-total="'+index+'"]');
  const q=Math.max(0,parseDecimal(qtyEl?.value)),priceRaw=String(priceEl?.value??"").trim(),sumRaw=String(totalEl?.value??"").trim();
  if(changed==="price"){
   if(priceRaw==="")totalEl.value="";
   else if(qtyEl?.value!==""&&q>0)totalEl.value=(q*parseDecimal(priceRaw)).toFixed(2);
  }else if(changed==="total"){
   if(sumRaw==="")priceEl.value="";
   else if(q>0)priceEl.value=(parseDecimal(sumRaw)/q).toFixed(2);
  }else if(changed==="qty"){
   if(priceRaw!=="")totalEl.value=(q*parseDecimal(priceRaw)).toFixed(2);
   else if(sumRaw!==""&&q>0)priceEl.value=(parseDecimal(sumRaw)/q).toFixed(2);
  }else if(changed==="unit"){
   if(sumRaw!==""&&q>0)priceEl.value=(parseDecimal(sumRaw)/q).toFixed(2);
   refreshReceiptVariantBadges();
  }
  const liveRows=receiptReadDomRows(),hasUnknown=liveRows.some(x=>x.totalRaw==="");
  if(!hasUnknown){
   const sum=liveRows.reduce((v,x)=>v+Math.max(0,parseDecimal(x.totalRaw)),0);
   const grand=$("receiptGrandTotal");if(grand)grand.value=sum.toFixed(2);
  }
  refreshReceiptEstimatePreview();
 };
 ctx.rows.forEach((row,i)=>{
  ["price","total","qty","unit"].forEach(field=>{const el=root.querySelector('[data-r-'+field+'="'+i+'"]');el?.addEventListener("input",()=>sync(field,i));el?.addEventListener("change",()=>sync(field,i))});
  const name=root.querySelector('[data-r-name="'+i+'"]');name?.addEventListener("change",()=>{const v=name.value.trim();if(v)row.name=v;refreshReceiptVariantBadges()});
 });
 $("receiptGrandTotal")?.addEventListener("input",refreshReceiptEstimatePreview);
 refreshReceiptEstimatePreview();
}
function refreshReceiptVariantBadges(){
 const root=$("expenseReportBody"),rows=receiptReadDomRows(),counts=new Map(),seen=new Map();
 rows.forEach(x=>{const k=x.name.toLocaleLowerCase()+"|"+x.unit.toLocaleLowerCase();counts.set(k,(counts.get(k)||0)+1)});
 rows.forEach(x=>{const k=x.name.toLocaleLowerCase()+"|"+x.unit.toLocaleLowerCase(),n=(seen.get(k)||0)+1;seen.set(k,n);const host=root.querySelector('[data-receipt-row="'+x.index+'"] .receiptVariant');if(counts.get(k)>1){const badge=host||document.createElement("span");badge.className="receiptVariant";badge.textContent="Вариант "+n;if(!host)root.querySelector('[data-receipt-row="'+x.index+'"] .receiptProductNameRow')?.insertBefore(badge,root.querySelector('[data-receipt-row="'+x.index+'"] .receiptRemoveLine'))}else host?.remove()});
}
function refreshReceiptEstimatePreview(){
 const root=$("expenseReportBody"),rows=receiptReadDomRows(),targetRaw=String($("receiptGrandTotal")?.value??"").trim(),target=targetRaw===""?null:parseDecimal(targetRaw);
 let known=0,unknown=[];
 rows.forEach(x=>{if(x.totalRaw!=="")known+=Math.max(0,parseDecimal(x.totalRaw));else unknown.push(x)});
 const remaining=target===null?0:Math.max(0,Math.round((target-known)*100)/100),per=unknown.length?Math.floor(remaining/unknown.length*100)/100:0;
 let distributed=0;
 unknown.forEach((x,i)=>{const estimate=i===unknown.length-1?Math.round((remaining-distributed)*100)/100:per;distributed+=estimate;const label=root.querySelector('[data-r-estimate="'+x.index+'"]');if(label){const unitCost=x.qty>0?estimate/x.qty:0;label.innerHTML=target!==null&&remaining>0?'<span>≈ '+formatMoney(estimate)+' · '+formatMoney(unitCost)+' за '+esc(x.unit)+' · предполагаемая цена</span>':""}});
 const summary=$("receiptEstimateSummary");
 if(summary){if(unknown.length&&target!==null){summary.textContent=remaining>0?"Остаток "+formatMoney(remaining)+" распределён поровну между "+unknown.length+" позициями.":"Общая сумма меньше уже указанных цен.";summary.style.display="block"}else{summary.textContent="";summary.style.display="none"}}
}
function adjustReceiptQty(index,delta){
 const input=$("expenseReportBody").querySelector('[data-r-qty="'+index+'"]');if(!input)return;let n=parseDecimal(input.value)||1;n=Math.max(.5,n+(delta>0?(n<1?.5:1):-(n>1?1:.5)));input.value=String(Math.round(n*10)/10);input.dispatchEvent(new Event("input",{bubbles:true}));
}
function removeReceiptLine(index){
 const row=$("expenseReportBody").querySelector('[data-receipt-row="'+index+'"]');if(!row)return;
 row.classList.add("receipt-row-removed");row.style.display="none";refreshReceiptVariantBadges();refreshReceiptEstimatePreview();
}
function receiptApplyEdits(){
 const list=currentList(),ctx=receiptEditContext;if(!list||!ctx)return false;
 const root=$("expenseReportBody"),rows=receiptReadDomRows(),shopName=String($("receiptStoreName")?.value||"").trim(),targetRaw=String($("receiptGrandTotal")?.value??"").trim(),target=targetRaw===""?null:Math.max(0,parseDecimal(targetRaw)),now=new Date().toISOString();
 let shop=list.shops.find(s=>s.name.trim().toLocaleLowerCase()===shopName.toLocaleLowerCase())||null;
 if(shopName&&!shop){shop={id:uid(),name:shopName,order:list.shops.length};list.shops.push(shop)}
 const shopId=shop?.id||null;
 const grouped=new Map();
 rows.forEach(x=>{const p=x.row.item.purchase||(x.row.item.purchase={});if(!grouped.has(x.row.item))grouped.set(x.row.item,{p,lines:[]});
  const line=x.row.line,qty=x.qty>0?x.qty:(Number(line.amount)||1),unit=x.unit,price=x.priceRaw===""?null:Math.max(0,parseDecimal(x.priceRaw)),sum=x.totalRaw===""?null:Math.max(0,parseDecimal(x.totalRaw));
  let finalSum=sum,estimated=false;
  if(finalSum===null&&target!==null){const known=rows.filter(z=>z.totalRaw!=="").reduce((s,z)=>s+Math.max(0,parseDecimal(z.totalRaw)),0),missing=rows.filter(z=>z.totalRaw===""),remaining=Math.max(0,Math.round((target-known)*100)/100),pos=missing.findIndex(z=>z.index===x.index),base=Math.floor(remaining/missing.length*100)/100,distributed=base*Math.max(0,pos);finalSum=pos===missing.length-1?Math.round((remaining-distributed)*100)/100:base;estimated=finalSum>0}
  const finalPrice=finalSum!==null&&qty>0?finalSum/qty:price;
  const hasPrice=finalPrice!==null&&finalPrice>=0&&qty>0&&((sum!==null)||estimated||price!==null);
  const base=receiptUnitBase(unit),factor=receiptUnitFactor(unit);
  const unchanged=hasPrice&&line.hasPrice&&Math.abs(Number(line.total||0)-Number(finalSum??line.total??0))<0.005&&Math.abs(Number(line.amount||0)-qty)<0.000001&&String(line.unit||"шт")===unit;
  const saved={...line,amount:qty,unit,hasPrice,total:hasPrice?Math.round((finalSum!==null?finalSum:qty*finalPrice)*100)/100:null,pricePerBase:hasPrice?(unchanged?line.pricePerBase:finalPrice*base/factor):null,priceBase:hasPrice?(unchanged?line.priceBase:base):null,priceBaseAmount:hasPrice?(unchanged?line.priceBaseAmount:1):null,priceBaseUnit:hasPrice?(unchanged?line.priceBaseUnit:unit):null,priceBaseLabel:hasPrice?(unchanged?line.priceBaseLabel:receiptBaseLabel(unit)):"",estimated:hasPrice&&estimated,componentName:line.componentName||""};
  if(hasPrice){const productName=x.name||x.row.item.name;receiptHistorySave(list,productName,shopId,saved,now)}
  grouped.get(x.row.item).lines.push({saved,name:x.name,row:x.row});
 });
 // Update product names and rebuild line arrays without touching unrelated receipts.
 grouped.forEach((group,item)=>{
  const active=group.lines;if(!active.length)return;
  const names=[...new Set(active.map(x=>x.name).filter(Boolean))],newName=names[0]||item.name;
  const sourceId=item.sourceItemId||item.itemId||item.id,source=[...list.todo,...list.done].find(x=>x.id===sourceId);
  const catalogMatch=[...list.todo,...list.done].find(x=>x.name.trim().toLocaleLowerCase()===newName.trim().toLocaleLowerCase());
  if(source&&newName&&newName!==item.name&&!catalogMatch){source.name=newName;item.name=newName}
  else if(catalogMatch){item.catalogItemId=catalogMatch.id;item.name=catalogMatch.name}
  else if(newName)item.name=newName;
  const p=group.p;p.lines=active.map(x=>x.saved);p.shopId=shopId;p.hasPrice=p.lines.some(x=>x.hasPrice);p.total=p.lines.filter(x=>x.hasPrice).reduce((s,x)=>s+(Number(x.total)||0),0);p.total=p.hasPrice?Math.round(p.total*100)/100:null;p.actualAmount=p.lines.reduce((s,x)=>s+(Number(x.amount)||0),0);p.actualUnit=p.lines.length===1?p.lines[0].unit:p.lines.map(x=>x.unit).join(" / ");
  item.shopId=shopId;
 });
 // Drop purchase groups with all their lines removed.
 ctx.items.splice(0,ctx.items.length,...Array.from(grouped.entries()).filter(([item,g])=>g.lines.length).map(([item])=>item));
 const actualTotal=rows.reduce((s,x)=>s+(x.totalRaw!==""?Math.max(0,parseDecimal(x.totalRaw)):0),0);
 if(ctx.pending){list.currentReceiptTotal=target!==null?target:actualTotal;list.currentReceiptShopName=shopName}
 else if(ctx.receipt){ctx.receipt.shopName=shopName;ctx.receipt.shopId=shopId;ctx.receipt.total=target!==null?target:actualTotal;ctx.receipt.editedAt=now}
 if(ctx.pending){ctx.shopName=shopName;ctx.total=target!==null?target:actualTotal}
 saveData();return true;
}
function saveReceiptWorkspace(){
 if(!receiptApplyEdits())return;
 const list=currentList();render();if(receiptEditingTarget?.type==="receipt"){const r=list.receipts.find(x=>x.id===receiptEditingTarget.id);renderEditableReceipt(list,$("expenseReportBody"),r)}else renderEditableReceipt(list,$("expenseReportBody"),null);
}
function receiptStoredTotal(r){return r.total!==undefined&&r.total!==null?Number(r.total)||0:(r.items||[]).reduce((sum,x)=>sum+(Number(x.purchase?.total)||0),0)}
function renderReceiptHistory(list,root){
 const receipts=(list.receipts||[]).slice().sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
 if(!receipts.length){root.innerHTML='<div class="receiptNoData">Сформированных чеков пока нет.</div>';return}
 root.innerHTML=receipts.map(r=>{const sum=receiptStoredTotal(r);return '<div class="receiptHistoryRow" onclick="openSavedReceipt(\''+esc(r.id)+'\')"><span><b>'+esc(r.shopName||"Магазин")+' · чек № '+esc(r.number||"—")+'</b><small>'+esc(new Date(r.createdAt).toLocaleString())+' · '+(r.items||[]).length+' позиций</small></span><b>'+esc(formatMoney(sum))+' ›</b></div>'}).join("");
}
function openSavedReceipt(id){const list=currentList(),r=list?.receipts.find(x=>x.id===id);if(!r)return;receiptViewMode="current";["current","history","reports"].forEach(x=>$("receiptTab"+x[0].toUpperCase()+x.slice(1))?.classList.toggle("active",x==="current"));renderEditableReceipt(list,$("expenseReportBody"),r)}
function deleteReceipt(id){
 const list=currentList(),r=list?.receipts.find(x=>x.id===id);if(!r)return;
 if(!confirm("Удалить чек № "+(r.number||"")+"? Это действие нельзя отменить."))return;
 list.receipts=list.receipts.filter(x=>x.id!==id);saveData();receiptViewMode="history";setReceiptView("history");
}
function renderReceiptPeriodReport(list,root){
 const d=new Date(),start=new Date(d.getFullYear(),d.getMonth(),1),end=d,from=receiptReportRange?.from||start.toISOString().slice(0,10),to=receiptReportRange?.to||end.toISOString().slice(0,10),receipts=(list.receipts||[]).filter(r=>{const x=String(r.createdAt||"").slice(0,10);return x>=from&&x<=to}),sum=receipts.reduce((s,r)=>s+receiptStoredTotal(r),0),shops=new Map();
 receipts.forEach(r=>{const key=r.shopName||shopName(list,r.shopId||null)||"Без магазина";shops.set(key,(shops.get(key)||0)+receiptStoredTotal(r))});
 root.innerHTML='<div class="receiptReportFilters"><label>С даты<input id="receiptReportFrom" type="date" value="'+from+'"></label><label>По дату<input id="receiptReportTo" type="date" value="'+to+'"></label></div><div class="receiptToolbar"><button class="primary" onclick="applyReceiptReportRange()">Показать</button><button class="secondary" onclick="setReceiptPreset(\'day\')">День</button><button class="secondary" onclick="setReceiptPreset(\'week\')">Неделя</button><button class="secondary" onclick="setReceiptPreset(\'month\')">Месяц</button><button class="secondary" onclick="setReceiptPreset(\'year\')">Год</button></div><div class="receiptReportSummary"><span>Расходы за период<br><small>'+from+' — '+to+' · '+receipts.length+' чеков</small></span><b>'+formatMoney(sum)+'</b></div>'+([...shops.entries()].sort((a,b)=>b[1]-a[1]).map(([n,v])=>'<div class="receiptReportStore"><span>🏪 '+esc(n)+'</span><b>'+formatMoney(v)+'</b></div>').join("")||'<div class="receiptNoData">Чеков за период нет.</div>');
}
function applyReceiptReportRange(){const from=$("receiptReportFrom").value,to=$("receiptReportTo").value;if(!from||!to||from>to){alert("Проверь даты периода.");return}receiptReportRange={from,to};renderReceiptWorkspace()}
function setReceiptPreset(p){const d=new Date(),s=new Date(d);if(p==="day")s.setHours(0,0,0,0);if(p==="week")s.setDate(d.getDate()-(d.getDay()+6)%7);if(p==="month")s.setDate(1);if(p==="year")s.setMonth(0,1);receiptReportRange={from:s.toISOString().slice(0,10),to:d.toISOString().slice(0,10)};renderReceiptWorkspace()}
function createReceipt(){
 const list=currentList();if(!list||!list.costEnabled)return;const covered=pendingReceiptItems(list);
 if(!covered.length){alert("В текущем списке пока нет новых покупок для чека.");return}
 receiptApplyEdits();
 const firstShopId=covered[0]?.purchase?.shopId??covered[0]?.shopId??null;const r={id:uid(),number:(list.receipts||[]).length+1,createdAt:new Date().toISOString(),shopName:$("receiptStoreName")?.value?.trim()||"",shopId:firstShopId,total:Number(list.currentReceiptTotal)||0,items:aggregateReceiptItems(covered)};
 // Preserve any manually edited line totals, names, and estimated flags in the snapshot.
 if(!Array.isArray(list.receipts))list.receipts=[];list.receipts.push(r);list.currentPurchases=[];list.currentReceiptTotal=0;list.currentReceiptShopName="";list.counterPurchasedIds=[];list.counterTotal=list.todo.length;
 saveData();render();receiptEnsureTabs();receiptViewMode="current";renderEditableReceipt(list,$("expenseReportBody"),r);$("expenseReportModal").style.display="flex";
}
