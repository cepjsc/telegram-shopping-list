/* NEXA Shopping List — purchase and progress logic
 * Classic script loaded before the main application script.
 * Uses shared application state/functions at call time.
 */

function skipPurchase(){
 const list=currentList(),item=list?.todo.find(x=>x.id===purchaseTargetId);if(!list||!item)return;
 // Ошибочно добавленный товар возвращается в «Куплено», но не считается покупкой.
 list.todo=list.todo.filter(x=>x.id!==item.id);
 item.purchase={hasPrice:false,total:null,skipReceipt:true,skipped:true,shopId:item.shopId||null,skippedAt:new Date().toISOString(),actualAmount:item.amount,actualUnit:item.unit};
 list.done.unshift(item);
 list.counterPurchasedIds=(list.counterPurchasedIds||[]).filter(id=>id!==item.id);
 list.counterTotal=Math.max(0,(Number.isFinite(list.counterTotal)?list.counterTotal:list.todo.length+list.counterPurchasedIds.length)-1);
 $("purchaseModal").style.display="none";purchaseTargetId=null;
 saveData();render();
}

function currentCycleItems(list){
 const completedIds=new Set(list.counterPurchasedIds||[]);
 const purchased=list.done.filter(item=>completedIds.has(item.id));
 return {purchased,remaining:list.todo.length};
}

function pendingReceiptItems(list){
 const currentIds=new Set(list.counterPurchasedIds||[]);
 return list.done.filter(item=>currentIds.has(item.id)&&item.purchase&&!item.purchase.receiptId&&!item.purchase.skipReceipt);
}

function confirmResetCounter(){
 const list=currentList();if(!list)return;
 const count=pendingReceiptItems(list).length;
 if(!confirm("Сбросить текущий чек?\nПокупки текущего чека ("+count+") будут удалены из учёта. Все товары останутся в «Куплено», а количество оставшихся товаров будет рассчитано по разделу «Нужно купить». История сформированных чеков не изменится."))return;
 // Новый цикл без чека: купленные товары остаются на месте, прогресс очищается,
 // а знаменатель становится равен количеству товаров, оставшихся к покупке.
 list.counterPurchasedIds=[];
 list.counterTotal=list.todo.length;
 saveData();render();
}

function renderExpenseSummary(){
 const list=currentList(),bar=$("expenseBar"),fab=$("addFab");
 if(!list){bar.style.display="none";return}
 const remaining=list.todo.length,purchases=pendingReceiptItems(list),count=purchases.length;
 $("todoProgress").textContent=remaining+" осталось";
 $("todoProgress").title="Сбросить текущий чек";
 $("costToggleCurrent").checked=!!list.costEnabled;
 $("createReceiptButton").style.display=list.costEnabled?"inline-flex":"none";
 $("cancelPurchaseButton").style.display=count?"inline-flex":"none";
 if(!list.costEnabled){bar.style.display="none";fab.classList.remove("costs-enabled");return}
 const amount=purchases.reduce((sum,item)=>{const p=item.purchase||{};return sum+(p.hasPrice&&Number.isFinite(Number(p.total))?Number(p.total):0)},0);
 $("expenseTotal").textContent=formatMoney(amount);
 $("expenseCount").textContent=count+" "+(count===1?"товар":count>=2&&count<=4?"товара":"товаров")+" в чеке";
 bar.style.display=(count||(list.receipts||[]).length)?"flex":"none";
 fab.classList.add("costs-enabled");
}
