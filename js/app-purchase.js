/* Окно покупки, цены и история цен */
let purchaseTargetId=null;
function unitKind(unit){if(unit==="кг"||unit==="г")return "mass";if(unit==="л"||unit==="мл")return "volume";if(unit==="уп"||unit==="пач")return "pack";return "count"}
function unitFactor(unit){if(unit==="кг"||unit==="л")return 1000;return 1}
function priceBaseOptions(kind){if(kind==="mass")return [{value:1000,label:"кг"},{value:1,label:"г"}];if(kind==="volume")return [{value:1000,label:"л"},{value:1,label:"мл"}];return [{value:1,label:"шт"},{value:1,label:"уп"},{value:1,label:"пач"}]}
function canonicalAmount(amount,unit){return Number(amount)*unitFactor(unit)}
function compatibleUnits(a,b){const kind=unitKind(a);return (kind==="mass"||kind==="volume")?kind===unitKind(b):a===b}
function getPurchaseTotal(price,baseAmount,baseUnit,amount,unit){if(!(price>=0)||!(baseAmount>0)||!(amount>=0)||!compatibleUnits(unit,baseUnit))return 0;return price*canonicalAmount(amount,unit)/canonicalAmount(baseAmount,baseUnit)}

function priceHistoryKey(name,shopId,componentName=""){return String(name||"").trim().toLocaleLowerCase()+"|"+(shopId||"")+"|"+String(componentName||"").trim().toLocaleLowerCase()}
function findPriceHistory(list,item,componentName="",shopId=item.shopId,unit=item.unit){
 const kind=unitKind(unit),history=(list.priceHistory||[]).filter(p=>p.name?.trim().toLocaleLowerCase()===(item.name||"").trim().toLocaleLowerCase()&&(p.shopId||null)===(shopId||null)&&p.kind===kind&&((kind==="mass"||kind==="volume")||(p.priceBaseUnit||unit)===unit));
 if(componentName){const key=priceHistoryKey(item.name,shopId,componentName);return history.find(p=>priceHistoryKey(p.name,p.shopId,p.componentName||"")===key)||null}
 return history.sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")))[0]||null;
}
function parseDecimal(value){const n=Number(String(value??"").replace(",","."));return Number.isFinite(n)?n:0}
function formatMoney(value){return new Intl.NumberFormat("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2}).format(value)+" ₽"}
function purchaseUnitOptions(){return ["шт","кг","г","л","мл","уп","пач"]}
function refreshPurchaseLine(line,preferredBase,loadHistory=false){
 const f=line._fields;if(!f)return;
 const item=currentList()?.todo.find(x=>x.id===purchaseTargetId);if(!item)return;
 if(loadHistory){
  f.price.value="";
  const h=findPriceHistory(currentList(),item,f.name.value.trim(),$("purchaseShopSelect").value||null,f.unit.value);
  if(h){f.price.value=h.pricePerBase;f.base.value=String(h.priceBaseAmount??(h.priceBase?Number(h.priceBase)/unitFactor(h.priceBaseUnit||f.unit.value):1));f.baseUnit.value=h.priceBaseUnit||f.unit.value;f.price.placeholder=h.estimated?"Проверь цену":"Введи цену";f.price.title=h.estimated?"Предполагаемая цена из чека — проверь её при покупке":"";f.price.style.borderColor=h.estimated?"#d99a32":"";f.price.style.background=h.estimated?"linear-gradient(145deg,#3b2b13,#1c2631)":""}
 }
 updatePurchasePreview();
}
function createPurchaseLine(lineData={},isFirst=false){
 const list=currentList(),item=list?.todo.find(x=>x.id===purchaseTargetId);if(!item)return;
 const line=document.createElement("div");line.className="purchaseLine";
 const head=document.createElement("div");head.className="purchaseLineHead";
 const name=document.createElement("input");name.type="text";name.placeholder="Название цены";name.value=lineData.componentName||("Цена "+($("purchaseLines").querySelectorAll(".purchaseLine").length+1));name.setAttribute("aria-label","Название ценовой позиции");
 const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.title="Удалить строку";remove.onclick=()=>{line.remove();renumberPurchaseLines();updatePurchasePreview()};if(isFirst)remove.style.visibility="hidden";head.append(name,remove);
 const grid=document.createElement("div");grid.className="purchaseLineGrid";
 const makeField=(labelText,element)=>{const label=document.createElement("label");label.textContent=labelText;label.appendChild(element);grid.appendChild(label)};
 const qty=document.createElement("input");qty.type="number";qty.min="0.001";qty.step="0.001";qty.inputMode="decimal";qty.value=lineData.amount??(isFirst?(item.amount||1):1);qty.className="purchaseLineAmount";makeField("Куплено",qty);
 const unit=document.createElement("select");unit.className="purchaseLineUnit";purchaseUnitOptions().forEach(u=>unit.add(new Option(u,u)));unit.value=purchaseUnitOptions().includes(lineData.unit||item.unit)?(lineData.unit||item.unit):item.unit;makeField("Единица покупки",unit);
 const price=document.createElement("input");price.type="number";price.min="0";price.step="0.01";price.inputMode="decimal";price.placeholder="Введи цену";price.className="purchaseLinePrice";price.value=lineData.pricePerBase??"";makeField("Цена, ₽",price);
 const base=document.createElement("input");base.type="number";base.min="0.001";base.step="0.001";base.inputMode="decimal";base.className="purchaseLineBase";base.value=lineData.priceBaseAmount??(lineData.priceBase?lineData.priceBase/unitFactor(lineData.priceBaseUnit||unit.value):1);makeField("Цена за количество",base);
 const baseUnit=document.createElement("select");baseUnit.className="purchaseLineBaseUnit";purchaseUnitOptions().forEach(u=>baseUnit.add(new Option(u,u)));baseUnit.value=purchaseUnitOptions().includes(lineData.priceBaseUnit)?lineData.priceBaseUnit:unit.value;makeField("Единица цены",baseUnit);
 const total=document.createElement("div");total.className="purchaseLineTotal";line.append(head,grid,total);$("purchaseLines").appendChild(line);
 line._fields={name,qty,price,base,baseUnit,unit,total};if(lineData.estimated){price.placeholder="Проверь цену";price.title="Предполагаемая цена из чека — проверь её при покупке";price.style.borderColor="#d99a32";price.style.background="linear-gradient(145deg,#3b2b13,#1c2631)"}
 const update=()=>updatePurchasePreview();[qty,price,base,baseUnit,unit].forEach(el=>el.addEventListener("input",update));[baseUnit,unit].forEach(el=>el.addEventListener("change",update));
 price.addEventListener("input",()=>{price.title="";price.placeholder="Введи цену";price.style.borderColor="";price.style.background=""});
 name.addEventListener("change",()=>refreshPurchaseLine(line,null,true));
 updatePurchasePreview();
}
function renumberPurchaseLines(){
 Array.from($("purchaseLines").querySelectorAll(".purchaseLine")).forEach((line,index)=>{
  const input=line._fields?.name;if(input&&!input.value.trim())input.value="Цена "+(index+1);
 });
}
function addPurchaseLine(){
 const lines=Array.from($("purchaseLines").querySelectorAll(".purchaseLine"));
 if(lines.length){
  const first=lines[0],fields=first._fields,amount=parseDecimal(fields.qty.value);
  const half=amount/2,rounded=Math.round(half*1000)/1000;
  // Делим первую позицию пополам только если обе части точно представимы
  // с точностью до 0,001 и сумма не теряется.
  if(amount>0&&rounded>0&&Math.abs(rounded*2-amount)<0.0000001)fields.qty.value=String(rounded);
  else {createPurchaseLine({},false);updatePurchasePreview();return}
  createPurchaseLine({amount:rounded,unit:fields.unit.value},false);
  return;
 }
 createPurchaseLine({},false);
}
function getPurchaseLineData(){return Array.from($("purchaseLines").querySelectorAll(".purchaseLine")).map(line=>{const f=line._fields;return {componentName:f.name.value.trim(),amount:parseDecimal(f.qty.value),pricePerBase:parseDecimal(f.price.value),priceBaseAmount:parseDecimal(f.base.value),priceBaseUnit:f.baseUnit.value,unit:f.unit.value}})}
function openPurchaseModal(id){
 const list=currentList(),item=list.todo.find(x=>x.id===id);if(!item)return;purchaseTargetId=id;
 $("purchaseTitle").textContent="🧾 Подтверждение покупки";$("purchaseProductName").textContent=item.name;
 const shopSelect=$("purchaseShopSelect");shopSelect.innerHTML="";shopSelect.add(new Option("Без магазина",""));list.shops.slice().sort((a,b)=>a.order-b.order).forEach(shop=>shopSelect.add(new Option(shop.name,shop.id)));shopSelect.value=item.shopId||"";
 $("purchaseLines").innerHTML="";const history=findPriceHistory(list,item,"",item.shopId,item.unit);createPurchaseLine(history?{...history,amount:item.amount||1,unit:item.unit}:{componentName:"Цена 1",amount:item.amount||1,unit:item.unit},true);
 shopSelect.onchange=()=>{Array.from($("purchaseLines").querySelectorAll(".purchaseLine")).forEach(line=>refreshPurchaseLine(line,null,true))};$("purchaseModal").style.display="flex";
}
function updatePurchasePreview(){
 const item=currentList()?.todo.find(x=>x.id===purchaseTargetId);if(!item)return;let total=0,hasAny=false;
 Array.from($("purchaseLines").querySelectorAll(".purchaseLine")).forEach(line=>{const f=line._fields,qty=parseDecimal(f.qty.value),price=parseDecimal(f.price.value),base=parseDecimal(f.base.value),baseUnit=f.baseUnit.value,compatible=compatibleUnits(f.unit.value,baseUnit),amount=qty>0&&base>0&&compatible?getPurchaseTotal(price,base,baseUnit,qty,f.unit.value):0;f.total.textContent=price>0&&qty>0&&base>0?(compatible?formatMoney(amount):"Несовместимые единицы"):"Без цены";if(price>0&&qty>0&&base>0&&compatible){total+=amount;hasAny=true}});
 $("purchasePreview").textContent=hasAny?formatMoney(total):"Без цены";
}
function savePurchase(){
 const list=currentList(),item=list?.todo.find(x=>x.id===purchaseTargetId);if(!item)return;const lines=getPurchaseLineData();
 if(!lines.length||lines.some(x=>x.amount<=0)){alert("Укажи количество больше нуля во всех строках.");return}
 if(lines.some(x=>x.pricePerBase>0&&(x.priceBaseAmount<=0||!compatibleUnits(x.unit,x.priceBaseUnit)))){alert("Проверь количество и единицу, за которые указана цена. Единицы должны быть совместимы.");return}
 const purchasedAt=new Date().toISOString(),savedLines=[],selectedShopId=$("purchaseShopSelect").value||null;
 lines.forEach(line=>{
  const row={componentName:line.componentName,amount:line.amount,unit:line.unit,hasPrice:line.pricePerBase>0,total:line.pricePerBase>0?getPurchaseTotal(line.pricePerBase,line.priceBaseAmount,line.priceBaseUnit,line.amount,line.unit):null};
  if(line.pricePerBase>0){
   const kind=unitKind(line.unit),baseLabel="за "+line.priceBaseAmount+" "+line.priceBaseUnit,baseCanonical=canonicalAmount(line.priceBaseAmount,line.priceBaseUnit);Object.assign(row,{pricePerBase:line.pricePerBase,priceBase:baseCanonical,priceBaseAmount:line.priceBaseAmount,priceBaseUnit:line.priceBaseUnit,priceBaseLabel:baseLabel});
   if(!Array.isArray(list.priceHistory))list.priceHistory=[];
   const key=priceHistoryKey(item.name,selectedShopId,line.componentName),existing=list.priceHistory.findIndex(p=>priceHistoryKey(p.name,p.shopId,p.componentName||"")===key&&p.kind===kind);
   const history={name:item.name,componentName:line.componentName,shopId:selectedShopId,kind,pricePerBase:line.pricePerBase,priceBase:baseCanonical,priceBaseAmount:line.priceBaseAmount,priceBaseUnit:line.priceBaseUnit,priceBaseLabel:baseLabel,updatedAt:purchasedAt};
   if(existing>=0)list.priceHistory[existing]=history;else list.priceHistory.push(history);
  }
  savedLines.push(row);
 });
 const priced=savedLines.filter(x=>x.hasPrice),total=priced.reduce((sum,x)=>sum+Number(x.total||0),0);
 const purchase={hasPrice:priced.length>0,actualAmount:savedLines.reduce((sum,x)=>sum+x.amount,0),actualUnit:savedLines.length===1?savedLines[0].unit:item.unit,shopId:selectedShopId,purchasedAt,total:priced.length?total:null,lines:savedLines};
 item.shopId=selectedShopId;if(savedLines.length===1)item.unit=savedLines[0].unit;
 if(savedLines.length===1){const one=savedLines[0];Object.assign(purchase,{actualAmount:one.amount,actualUnit:one.unit,hasPrice:one.hasPrice,total:one.total,pricePerBase:one.pricePerBase,priceBase:one.priceBase,priceBaseAmount:one.priceBaseAmount,priceBaseUnit:one.priceBaseUnit,priceBaseLabel:one.priceBaseLabel})}
 if(!Array.isArray(list.currentPurchases))list.currentPurchases=[];
 list.currentPurchases.push({id:uid(),itemId:item.id,name:item.name,amount:purchase.actualAmount??item.amount,unit:purchase.actualUnit||item.unit,shopId:selectedShopId,purchase:{...purchase}});
 $("purchaseModal").style.display="none";purchaseTargetId=null;movePurchaseItem(item.id,"todo",purchase);
}
function cancelPurchase(){$("purchaseModal").style.display="none";purchaseTargetId=null;render()}
