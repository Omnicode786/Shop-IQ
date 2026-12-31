"use client";
import { useDisplayLanguage } from "@/components/workspace/display-language";
const copy: Record<string, string> = {
  "Restaurant counter": "Restaurant ka counter",
  "New order": "Naya order",
  Kitchen: "Kitchen",
  Menu: "Menu",
  "Choose dishes, then send to kitchen.": "Khana chunein aur kitchen ko bhejein.",
  "Send to kitchen": "Kitchen ko bhejein",
  "Order type": "Order kis tarah ka hai",
  Takeaway: "Parcel",
  "Dine in": "Yahin khana hai",
  Table: "Mez number",
  "Find a dish": "Khana dhoondein",
  "Your order": "Aap ka order",
  Total: "Kul raqam",
  "Tap a dish to add it here.": "Khana chun kar order mein daalein.",
  "Customer & loyalty": "Gahak aur stamps",
  "Kitchen board": "Kitchen ke order",
  Waiting: "Intezar mein",
  Cooking: "Tayyar ho raha hai",
  Ready: "Tayyar",
  Paid: "Ada ho gaya",
  "Online request": "Online darkhwast",
  "Accept order": "Order qabool karein",
  "Start cooking": "Pakana shuru karein",
  "Mark ready": "Tayyar hai",
  "Cash received": "Naqad mil gaya",
  Decline: "Mana karein",
  "No open tickets": "Koi order baqi nahi",
  "Take an order": "Naya order lein",
  "Add a dish": "Khana shamil karein",
  "Edit dish": "Khana badlein",
  "Save dish": "Khana save karein",
  "Dish name": "Khanay ka naam",
  "Ingredients per serving": "Har plate ka samaan",
  "Optional add-ons": "Izafi cheezein",
  "Table bookings": "Mez ki booking",
  "Book table": "Mez book karein",
  "Kitchen slip": "Kitchen ki parchi",
  "Print receipt": "Raseed print karein",
  "Request pickup": "Parcel ki darkhwast",
  "Request table order": "Mez ka order bhejein",
  "Check my request": "Mera order dekhein"
};
export function useDiningWords() {
  const { language, toggle } = useDisplayLanguage();
  return { word: (s: string) => (language === "ur-Latn" ? (copy[s] ?? s) : s), language, toggle };
}
