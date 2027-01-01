import type { BusinessType } from "./business-types";

export type Destination = { module: string; label: string; urdu: string; icon: string };
type BusinessCard = { label: string; urdu: string; example: string; icon: string; tone: string };
export const BUSINESS_CARDS: Record<BusinessType, BusinessCard> = {
  RESTAURANT: { label: "Restaurant or café", urdu: "Restaurant ya dhaba", example: "Tables, takeaway and kitchen tickets", icon: "restaurant", tone: "mango" },
  KIRYANA: { label: "Kiryana store", urdu: "Kiryana ki dukaan", example: "Counter sales, stock and udhaar", icon: "kiryana", tone: "leaf" },
  RETAIL: { label: "Retail shop", urdu: "Aam dukaan", example: "Products, bills and customers", icon: "retail", tone: "sky" },
  WAREHOUSE: { label: "Warehouse", urdu: "Godown", example: "Receive, move and dispatch stock", icon: "warehouse", tone: "clay" },
  WHOLESALE: { label: "Wholesaler", urdu: "Wholesale", example: "Bulk sales and stock transfers", icon: "wholesale", tone: "clay" },
  APPAREL: { label: "Clothing shop", urdu: "Kapron ki dukaan", example: "Items, stock and counter sales", icon: "apparel", tone: "plum" },
  ELECTRONICS: { label: "Electronics shop", urdu: "Electronics ki dukaan", example: "Products, suppliers and bills", icon: "electronics", tone: "sky" },
};

const d = (module: string, label: string, urdu: string, icon: string): Destination => ({ module, label, urdu, icon });
const home = d("dashboard", "Home", "Home", "home");
const sale = d("counter", "Make a sale", "Bill banayein", "sale");
const stock = d("products", "Stock", "Stock", "stock");
const customers = d("customers", "Customers", "Customers", "people");
const dues = d("payments", "Payments", "Payments", "payments");
const receive = d("warehouse?view=receive", "Receive stock", "Maal lein", "receive");
const dispatch = d("warehouse?view=dispatch", "Dispatch stock", "Maal bhejein", "dispatch");
const transfer = d("warehouse?view=transfer", "Move stock", "Maal badlein", "transfer");
const order = d("restaurant?view=orders", "Take an order", "Order lein", "restaurant");
const kitchen = d("restaurant?view=kitchen", "Kitchen tickets", "Kitchen ke order", "kitchen");
const menu = d("restaurant?view=menu", "Menu", "Menu dekhein", "menu");
const bills = d("billing", "Bill history", "Pichlay bills", "bills");
const purchase = d("purchases", "Purchases", "Purchases", "cart");
const suppliers = d("suppliers", "Suppliers", "Suppliers", "truck");
const charts = d("overview", "Detailed overview", "Business ki details", "chart");
const reports = d("reports", "Reports", "Reports", "reports");
const assistant = d("assistant", "Ask ShopIQ", "Sawal karein", "assistant");
const users = d("staff", "Team", "Team", "people");
const settings = d("settings", "Settings", "Settings", "settings");
const setup = d("setup", "Business type", "Business type", "switch");

export function navigationFor(kind: BusinessType | null, role: string) {
  const owner = role === "ADMIN";
  const teamLead = owner || role === "MANAGER";
  const root = teamLead ? "/admin/" : "/staff/";
  let actions: Destination[];
  switch (kind) {
    case null: actions = [d("billing", "Make a bill", "Bill banayein", "sale"), stock, customers]; break;
    case "RESTAURANT": actions = [order, kitchen, menu]; break;
    case "WAREHOUSE": actions = teamLead ? [receive, dispatch, transfer] : [d("warehouse", "View warehouse", "Godown dekhein", "warehouse"), stock, bills]; break;
    case "WHOLESALE": actions = teamLead ? [sale, receive, dispatch] : [sale, d("warehouse", "View warehouse", "Godown dekhein", "warehouse"), stock]; break;
    case "KIRYANA": actions = [sale, stock, dues]; break;
    case "APPAREL": actions = [sale, stock, customers]; break;
    case "ELECTRONICS": actions = [sale, stock, ...(teamLead ? [suppliers] : [customers])]; break;
    default: actions = [sale, stock, customers];
  }
  const all = [home, ...actions, ...(kind === "WHOLESALE" && teamLead ? [transfer] : []), stock, bills, customers, dues,
    ...(teamLead ? [purchase, d("restock", "What to buy", "Kya mangwayein", "cart"), suppliers, reports, d("growth", "Growth & loyalty", "Customer rewards", "growth"), users] : []), charts, assistant, d("shifts", teamLead ? "Team shifts" : "My shifts", teamLead ? "Team ki shifts" : "Meri shifts", "bills"), settings, ...(owner && !kind ? [setup] : [])];
  // Counting stock is a separately discoverable stock workflow for authorized teams.
  if(teamLead && (kind==="WAREHOUSE" || kind==="WHOLESALE")) all.push(d("warehouse?view=count","Count stock","Stock count","stock"));
  const used = new Set<string>();
  return { root, actions, items: all.filter(link => !used.has(link.module) && !!used.add(link.module)) };
}


/** Exact workspace view wins over a generic route for the same path. */
export function activeDestination(items:Destination[],root:string,path:string,view:string) {
  const candidates=items.filter(item=>(root+item.module).split("?")[0]===path);
  return candidates.find(item=>item.module.includes("?") && new URLSearchParams(item.module.split("?")[1]).get("view")===view)
    ?? candidates.find(item=>!item.module.includes("?"));
}
