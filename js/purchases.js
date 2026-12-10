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
 const total=Number.isFinite(list.counterTotal)?Math.max(0,list.counterTotal):list.todo.length+purchased.length;
 return {purchased,total};
}

function pendingReceiptItems(list){
 const currentIds=new Set(list.counterPurchasedIds||[]);
 return list.done.filter(item=>currentIds.has(item.id)&&item.purchase&&!item.purchase.receiptId&&!item.purchase.skipReceipt);
}

function confirmResetCounter(){
 const list=currentList();if(!list)return;
 const cycle=currentCycleItems(list),shown=cycle.purchased.length+" из "+cycle.total;
 if(!confirm("Начать новый список покупок?\nТекущий прогресс "+shown+" будет сброшен. Все товары останутся в «Куплено», а счётчик пересчитается по оставшимся товарам в «Нужно купить». Чек сформирован не будет."))return;
 // Новый цикл без чека: купленные товары остаются на месте, прогресс очищается,
 // а знаменатель становится равен количеству товаров, оставшихся к покупке.
 list.counterPurchasedIds=[];
 list.counterTotal=list.todo.length;
 saveData();render();
}

function renderExpenseSummary(){
 const list=currentList(),bar=$("expenseBar"),fab=$("addFab");if(!list){bar.style.display="none";return}
 const cycle=currentCycleItems(list),count=cycle.purchased.length,total=cycle.total;
 $("todoProgress").textContent=count+" из "+total;$("costToggleCurrent").checked=!!list.costEnabled;$("createReceiptButton").style.display=list.costEnabled?"inline-flex":"none";$("cancelPurchaseButton").style.display=count?"inline-flex":"none";
 if(!list.costEnabled){bar.style.display="none";fab.classList.remove("costs-enabled");return}
 const priced=pendingReceiptItems(list).filter(item=>item.purchase?.hasPrice&&Number.isFinite(Number(item.purchase.total))),amount=priced.reduce((sum,item)=>sum+Number(item.purchase.total),0);
 $("expenseTotal").textContent=formatMoney(amount);$("expenseCount").textContent=count+" "+(count===1?"товар":count>=2&&count<=4?"товара":"товаров");
 bar.style.display=(count||list.receipts.length)?"flex":"none";fab.classList.add("costs-enabled");
}
