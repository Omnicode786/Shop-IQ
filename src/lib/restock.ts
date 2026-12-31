/** Suggestions are in each product's stock unit. No purchase order or payment is created. */
export function restockSuggestion(onHand:number,min:number,usual:number,onOrder:number,packSize?:number|null){
 const available=onHand+onOrder, pack=Number.isSafeInteger(packSize)&&packSize!>1?packSize!:1;
 if(available>min)return 0;
 const needed=Math.max(1,min+Math.max(1,usual)-available);
 return Math.ceil(needed/pack)*pack;
}
