import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, BookOpen, Boxes, BarChart3, ChefHat, CircleDollarSign, ClipboardList, CookingPot, FileClock, House, ListChecks, MessagesSquare, MonitorSmartphone, Package, ReceiptText, Settings, Shirt, ShoppingBasket, ShoppingCart, SlidersHorizontal, Store, Truck, UsersRound, Utensils, Warehouse } from "lucide-react";
import type { LucideIcon } from "lucide-react";
const icons: Record<string, LucideIcon> = { growth: CircleDollarSign, receive: ArrowDownLeft, dispatch: ArrowUpRight, transfer: ArrowLeftRight, menu: BookOpen, wholesale: Boxes, chart: BarChart3, kitchen: ChefHat, payments: CircleDollarSign, reports: ClipboardList, food: CookingPot, bills: FileClock, home: House, assistant: MessagesSquare, electronics: MonitorSmartphone, stock: Package, sale: ReceiptText, settings: Settings, apparel: Shirt, kiryana: ShoppingBasket, cart: ShoppingCart, switch: SlidersHorizontal, retail: Store, truck: Truck, people: UsersRound, restaurant: Utensils, warehouse: Warehouse };
export function WorkspaceIcon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  const Icon = icons[name] || ListChecks;
  return <Icon aria-hidden="true" size={size} strokeWidth={1.7} className={className} />;
}

