import type { MoveKind } from "./rules";
export type DeskProduct = { id:string; name:string; sku:string; barcode:string|null; unit:string; stockQty:number; salePrice:number;taxRate:number;discountRate:number; packSize:number|null; packUnit:string|null; balances:Record<string,number> };
export type Location = { id:string; name:string };
export type Slip = { id:string; kind:MoveKind; quantity:number; fromName:string|null; toName:string|null; beforeTotal:number; afterTotal:number; createdAt:string; product:{name:string;unit:string;sku:string}};
export type DeskSnapshot = {products:DeskProduct[];locations:Location[];moves:Slip[]};
export type CounterLine = {productId:string;quantity:number;expectedPaisa:number};
