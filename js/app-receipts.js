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


/* Редактирование чеков, архив и отчёты */
let receiptViewMode="current",receiptEditingTarget=null,receiptReportRange=null;
function receiptEnsureTabs(){
 if(document.getElementById("receiptTabs"))return;
 const root=$("expenseReportBody"),tabs=document.createElement("div");tabs.id="receiptTabs";tabs.className="expenseTabs";
 tabs.innerHTML='<button id="receiptTabCurrent" class="active" onclick="setReceiptView(\'current\')">Текущий</button><button id="receiptTabHistory" onclick="setReceiptView(\'history\')">История</button><button id="receiptTabReports" onclick="setReceiptView(\'reports\')">Отчёты</button>';
 root.parentNode.insertBefore(tabs,root);
 const style=document.createElement("style");style.textContent='.expenseTabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;position:sticky;top:-20px;z-index:2;padding:4px 0 10px;background:linear-gradient(155deg,#1b2939,#111b28 78%)}.expenseTabs button{padding:9px 5px!important;font-size:12px!important;background:#1a2a3c;border:1px solid #35495e!important;color:#a9bfd5!important}.expenseTabs button.active{background:linear-gradient(135deg,#376f9f,#284f75);color:#fff!important;border-color:#65a8dc!important}.receiptToolbar{display:flex;gap:7px;flex-wrap:wrap;margin:5px 0 12px}.receiptToolbar button{padding:8px 10px!important;font-size:12px!important}.receiptEditShop{padding:10px;border:1px solid #34485e;border-radius:12px;margin:9px 0;background:#142131}.receiptEditHead{display:flex;gap:7px;margin-bottom:8px}.receiptEditHead input{flex:1;min-width:0;font-weight:700}.receiptEditLine{display:grid;grid-template-columns:1fr 1fr;gap:7px;padding:8px 0;border-top:1px solid #2a3c50}.receiptEditLine label,.receiptReportFilters label{display:flex;flex-direction:column;gap:4px;color:#91a5ba;font-size:10px}.receiptEditLine input,.receiptEditLine select,.receiptReportFilters input{width:100%;min-width:0;padding:9px!important;font-size:13px!important}.receiptEditLine .receiptLineTotalInput{border:2px solid #54b9ff!important;color:#eff8ff;font-weight:800;font-size:16px!important}.receiptLineCalculated{grid-column:1/-1;text-align:right;color:#9bd2ff;font-size:11px}.receiptGrand,.receiptReportSummary{display:flex;justify-content:space-between;align-items:center;padding:13px;margin:12px 0;border:1px solid #42627e;border-radius:13px;background:linear-gradient(135deg,#18334a,#17283a);color:#eaf4ff}.receiptGrand b,.receiptReportSummary b{font-size:22px;color:#9bd2ff}.receiptHistoryRow,.receiptReportStore{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 4px;border-bottom:1px solid #2a3c50;color:#dcecff}.receiptHistoryRow{cursor:pointer}.receiptHistoryRow small{display:block;color:#91a5ba;margin-top:4px}.receiptReportFilters{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}.receiptNoData{padding:20px 4px;text-align:center;color:#91a2b6;font-size:13px}';
 document.head.appendChild(style);
}
function setReceiptView(mode){receiptViewMode=mode;["current","history","reports"].forEach(x=>$("receiptTab"+x[0].toUpperCase()+x.slice(1))?.classList.toggle("active",x===mode));renderReceiptWorkspace()}
function openExpenseReport(){receiptEnsureTabs();receiptViewMode="current";receiptEditingTarget=null;setReceiptView("current");$("expenseReportModal").style.display="flex"}
function receiptUnitFactor(unit){return unit==="кг"||unit==="л"?1000:1}
function receiptUnitBase(unit){return unit==="кг"||unit==="л"?1000:1}
function receiptBaseLabel(unit){return unit==="кг"?"за 1 кг":unit==="г"?"за 1 г":unit==="л"?"за 1 л":unit==="мл"?"за 1 мл":unit==="уп"?"за 1 упаковку":unit==="пач"?"за 1 пачку":"за 1 шт"}
function receiptHistorySave(list,name,shopId,line,at){if(!line.hasPrice)return;if(!Array.isArray(list.priceHistory))list.priceHistory=[];const kind=unitKind(line.unit),key=priceHistoryKey(name,shopId,line.componentName||""),record={name,componentName:line.componentName||"",shopId:shopId||null,kind,pricePerBase:Number(line.pricePerBase),priceBase:Number(line.priceBase)||receiptUnitBase(line.unit),priceBaseLabel:line.priceBaseLabel||receiptBaseLabel(line.unit),updatedAt:at};const i=list.priceHistory.findIndex(x=>priceHistoryKey(x.name,x.shopId,x.componentName||"")===key&&x.kind===kind);if(i>=0)list.priceHistory[i]=record;else list.priceHistory.push(record)}
function receiptNormalizePurchase(item){const p=item.purchase||(item.purchase={});if(!Array.isArray(p.lines)||!p.lines.length)p.lines=[{componentName:"",amount:p.actualAmount??item.amount??1,unit:p.actualUnit||item.unit||"шт",hasPrice:!!p.hasPrice,total:p.total??null,pricePerBase:p.pricePerBase,priceBase:p.priceBase,priceBaseLabel:p.priceBaseLabel}];return p}
function renderReceiptWorkspace(){const list=currentList(),root=$("expenseReportBody");if(!list)return;if(receiptViewMode==="current")renderEditableReceipt(list,root,null);else if(receiptViewMode==="history")renderReceiptHistory(list,root);else renderReceiptPeriodReport(list,root)}
function renderEditableReceipt(list,root,receipt){
 const pending=!receipt,items=pending?pendingReceiptItems(list):receipt.items||[],total=items.reduce((s,item)=>s+(item.purchase?.hasPrice?Number(item.purchase.total)||0:0),0);
 let html='<div class="expenseEmpty">'+(pending?"Текущий чек":"Чек № "+(receipt.number||"—"))+(receipt?.createdAt?' · '+new Date(receipt.createdAt).toLocaleString():'')+'</div>';
 if(!items.length){root.innerHTML=html+'<div class="receiptNoData">Пока нет покупок.</div>';return}
 html+='<div class="receiptToolbar"><button class="secondary" onclick="saveReceiptWorkspace()">Сохранить изменения</button>'+(pending?'<button class="primary" onclick="createReceipt()">Сформировать чек</button>':'<button class="secondary" onclick="setReceiptView(\'history\')">К архиву</button>')+'</div>';
 items.forEach((item,ii)=>{const p=receiptNormalizePurchase(item),shopId=p.shopId??item.shopId??null;html+='<section class="receiptEditShop"><div class="receiptEditHead"><input data-item-name="'+ii+'" value="'+esc(item.name)+'"><select data-item-shop="'+ii+'"><option value="">Без магазина</option>'+list.shops.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===shopId?'selected':'')+'>'+esc(s.name)+'</option>').join("")+'</select></div>';
 p.lines.forEach((line,li)=>{const unit=line.unit||item.unit||"шт",amount=Number(line.amount)||0,totalLine=line.hasPrice&&Number.isFinite(Number(line.total))?Number(line.total):"";html+='<div class="receiptEditLine"><label>Количество<input type="number" min="0.001" step="0.001" data-line-amount="'+ii+'-'+li+'" value="'+esc(amount)+'"></label><label>Единица<select data-line-unit="'+ii+'-'+li+'">'+purchaseUnitOptions().map(u=>'<option '+(u===unit?'selected':'')+'>'+u+'</option>').join("")+'</select></label><label>Сумма за это количество, ₽<input class="receiptLineTotalInput" type="number" min="0" step="0.01" placeholder="Не указана" data-line-total="'+ii+'-'+li+'" value="'+esc(totalLine)+'"></label><label>Вариант<input data-line-component="'+ii+'-'+li+'" value="'+esc(line.componentName||"")+'"></label><div class="receiptLineCalculated">'+(line.hasPrice?esc(formatMoney(line.total))+" · "+esc(formatMoney(line.pricePerBase))+" "+esc(line.priceBaseLabel||""):"Цена не указана")+'</div></div>'});html+='</section>'});
 html+='<div class="receiptGrand"><span>Итого</span><b>'+formatMoney(total)+'</b></div><div class="expenseEmpty">Введи сумму за указанное количество — приложение рассчитает цену за единицу и сохранит её в истории выбранного магазина.</div>';root.innerHTML=html;receiptEditingTarget=receipt?{type:"receipt",id:receipt.id}:{type:"pending"};
}
function saveReceiptWorkspace(){
 const list=currentList(),target=receiptEditingTarget;if(!list||!target)return;const items=target.type==="pending"?pendingReceiptItems(list):list.receipts.find(r=>r.id===target.id)?.items;if(!items)return;const root=$("expenseReportBody"),now=new Date().toISOString();
 items.forEach((item,ii)=>{const name=(root.querySelector('[data-item-name="'+ii+'"]')?.value||item.name).trim()||item.name,shopId=root.querySelector('[data-item-shop="'+ii+'"]')?.value||null;item.name=name;item.shopId=shopId;const p=receiptNormalizePurchase(item);p.shopId=shopId;
 p.lines.forEach((line,li)=>{const amount=parseDecimal(root.querySelector('[data-line-amount="'+ii+'-'+li+'"]')?.value),unit=root.querySelector('[data-line-unit="'+ii+'-'+li+'"]')?.value||line.unit||"шт",raw=String(root.querySelector('[data-line-total="'+ii+'-'+li+'"]')?.value??"").trim(),sum=raw===""?null:parseDecimal(raw);line.amount=amount>0?amount:line.amount;line.unit=unit;line.componentName=(root.querySelector('[data-line-component="'+ii+'-'+li+'"]')?.value||"").trim();
 if(sum!==null&&sum>=0){const base=receiptUnitBase(unit),canonical=line.amount*receiptUnitFactor(unit);line.hasPrice=canonical>0;line.total=line.hasPrice?sum:null;line.priceBase=base;line.pricePerBase=line.hasPrice?sum*base/canonical:0;line.priceBaseLabel=receiptBaseLabel(unit);if(line.hasPrice){const sourceId=item.itemId||item.id,sourceItem=[...list.todo,...list.done].find(x=>x.id===sourceId);receiptHistorySave(list,sourceItem?.name||name,shopId,line,now)}}else{line.hasPrice=false;line.total=null;line.pricePerBase=null;line.priceBase=receiptUnitBase(unit);line.priceBaseLabel=receiptBaseLabel(unit)}});
 const priced=p.lines.filter(x=>x.hasPrice);p.hasPrice=priced.length>0;p.total=priced.length?Math.round(priced.reduce((s,x)=>s+(Number(x.total)||0),0)*100)/100:null;if(p.lines.length===1){const x=p.lines[0];p.actualAmount=x.amount;p.actualUnit=x.unit;item.amount=x.amount;item.unit=x.unit;Object.assign(p,{pricePerBase:x.pricePerBase,priceBase:x.priceBase,priceBaseLabel:x.priceBaseLabel})}else{p.actualAmount=p.lines.reduce((s,x)=>s+(Number(x.amount)||0),0);p.actualUnit=p.lines.map(x=>x.unit).join(" / ")}});
 if(target.type==="receipt"){const r=list.receipts.find(x=>x.id===target.id);if(r)r.editedAt=now}saveData();render();renderReceiptWorkspace();
}
function renderReceiptHistory(list,root){const receipts=(list.receipts||[]).slice().sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));if(!receipts.length){root.innerHTML='<div class="receiptNoData">Сформированных чеков пока нет.</div>';return}root.innerHTML=receipts.map(r=>{const sum=(r.items||[]).reduce((s,x)=>s+(x.purchase?.hasPrice?Number(x.purchase.total)||0:0),0);return '<div class="receiptHistoryRow" onclick="openSavedReceipt(\''+esc(r.id)+'\')"><span><b>Чек № '+esc(r.number||"—")+'</b><small>'+esc(new Date(r.createdAt).toLocaleString())+' · '+(r.items||[]).length+' позиций</small></span><b>'+esc(formatMoney(sum))+' ›</b></div>'}).join("")}
function openSavedReceipt(id){const list=currentList(),r=list?.receipts.find(x=>x.id===id);if(!r)return;receiptViewMode="current";["current","history","reports"].forEach(x=>$("receiptTab"+x[0].toUpperCase()+x.slice(1))?.classList.toggle("active",x==="current"));renderEditableReceipt(list,$("expenseReportBody"),r)}
function renderReceiptPeriodReport(list,root){const d=new Date(),start=new Date(d.getFullYear(),d.getMonth(),1),end=new Date(d.getFullYear(),d.getMonth()+1,0),from=receiptReportRange?.from||start.toISOString().slice(0,10),to=receiptReportRange?.to||end.toISOString().slice(0,10),receipts=(list.receipts||[]).filter(r=>{const x=String(r.createdAt||"").slice(0,10);return x>=from&&x<=to}),sum=receipts.reduce((s,r)=>s+(r.items||[]).reduce((v,x)=>v+(x.purchase?.hasPrice?Number(x.purchase.total)||0:0),0),0),shops=new Map();receipts.forEach(r=>(r.items||[]).forEach(x=>{const key=shopName(list,x.purchase?.shopId??x.shopId??null);shops.set(key,(shops.get(key)||0)+(x.purchase?.hasPrice?Number(x.purchase.total)||0:0))}));root.innerHTML='<div class="receiptReportFilters"><label>С даты<input id="receiptReportFrom" type="date" value="'+from+'"></label><label>По дату<input id="receiptReportTo" type="date" value="'+to+'"></label></div><div class="receiptToolbar"><button class="primary" onclick="applyReceiptReportRange()">Показать</button><button class="secondary" onclick="setReceiptPreset(\'day\')">День</button><button class="secondary" onclick="setReceiptPreset(\'week\')">Неделя</button><button class="secondary" onclick="setReceiptPreset(\'month\')">Месяц</button><button class="secondary" onclick="setReceiptPreset(\'year\')">Год</button></div><div class="receiptReportSummary"><span>Расходы за период<br><small>'+from+' — '+to+' · '+receipts.length+' чеков</small></span><b>'+formatMoney(sum)+'</b></div>'+([...shops.entries()].sort((a,b)=>b[1]-a[1]).map(([n,v])=>'<div class="receiptReportStore"><span>🏪 '+esc(n)+'</span><b>'+formatMoney(v)+'</b></div>').join("")||'<div class="receiptNoData">Чеков за период нет.</div>')}
function applyReceiptReportRange(){const from=$("receiptReportFrom").value,to=$("receiptReportTo").value;if(!from||!to||from>to){alert("Проверь даты периода.");return}receiptReportRange={from,to};renderReceiptWorkspace()}
function setReceiptPreset(p){const d=new Date(),s=new Date(d);if(p==="day")s.setHours(0,0,0,0);if(p==="week")s.setDate(d.getDate()-(d.getDay()+6)%7);if(p==="month")s.setDate(1);if(p==="year")s.setMonth(0,1);receiptReportRange={from:s.toISOString().slice(0,10),to:d.toISOString().slice(0,10)};renderReceiptWorkspace()}
function createReceipt(){const list=currentList();if(!list||!list.costEnabled)return;const covered=pendingReceiptItems(list);if(!covered.length){alert("В текущем списке пока нет новых покупок для чека.");return}if(!Array.isArray(list.receipts))list.receipts=[];const r={id:uid(),number:list.receipts.length+1,createdAt:new Date().toISOString(),items:aggregateReceiptItems(covered)};list.receipts.push(r);list.currentPurchases=[];list.counterPurchasedIds=[];list.counterTotal=list.todo.length;saveData();render();receiptEnsureTabs();receiptViewMode="current";renderEditableReceipt(list,$("expenseReportBody"),r);$("expenseReportModal").style.display="flex"}
