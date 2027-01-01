import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ChefHat, Package, ReceiptText } from "lucide-react";
import { CounterArt } from "@/components/workspace/counter-art";
import { Logo } from "@/components/logo";
import s from "./storefront-intro.module.css";

export const metadata:Metadata={ title:"ShopIQ | Your daily business counter", description:"Take orders, make bills and track stock. Choose a simple restaurant, shop or warehouse workspace for your business in Pakistan." };
const counters=[
  {kind:"RESTAURANT",tag:"01 / Food service",title:"Restaurant",lines:"Take an order, send it to the kitchen and settle the table.",tail:"Tables  ·  Kitchen  ·  Menu",tint:"saffron"},
  {kind:"KIRYANA",tag:"02 / Retail",title:"Shop & kiryana",lines:"Scan a product, make a bill and see what needs restocking.",tail:"Till  ·  Stock  ·  Customer dues",tint:"mint"},
  {kind:"WAREHOUSE",tag:"03 / Stock operations",title:"Godown & wholesale",lines:"Receive goods, move them between bins and count what is really there.",tail:"Receive  ·  Dispatch  ·  Count",tint:"blue"}
] as const;
export default function Page(){return <main className={s.page}>
  <header className={s.top}><Logo compact /><nav aria-label="Main"><a href="#workspaces" className={s.navLink}>Workspaces</a><Link className={s.signIn} href="/login">Sign in <ArrowRight size={16} aria-hidden="true"/></Link></nav></header>
  <section className={s.hero} aria-labelledby="hero-title"><div className={s.intro}><p className={s.kicker}><i/> Point of sale for Pakistan</p><h1 id="hero-title">One counter<br/>for your <em>business.</em></h1><p className={s.lede}>Take an order, make a bill or receive stock. Your workspace shows the jobs you do every day, with the rest one tap away.</p><Link className={s.cta} href="/signup">Set up my business <ArrowRight size={18} aria-hidden="true"/></Link><div className={s.note}>PKR billing <i/> English &amp; Roman Urdu workspace</div></div>
  <figure className={s.board}><figcaption><span className={s.badge}>Counter example</span><span className={s.serial}>01 / 03</span></figcaption><div className={s.boardHead}><div><span className={s.subhead}>Restaurant</span><h2>The chai counter</h2></div><span className={s.cup}><ChefHat size={32}/></span></div><ol className={s.tape}><li><span className={s.stamp}><ReceiptText size={19}/></span><span><b>Take the order</b><small>2 doodh patti × Rs 150</small></span><strong>Rs 300</strong></li><li><span className={s.stamp}><ChefHat size={19}/></span><span><b>Send to kitchen</b><small>One ticket for the cook</small></span></li><li><span className={s.stamp}><Check size={19}/></span><span><b>Settle the bill</b><small>Record payment and print</small></span></li></ol><div className={s.boardFoot}><Package size={15}/> Recipe ingredients update on checkout</div></figure></section>
  <section className={s.examples} id="workspaces" aria-labelledby="workspace-title"><div className={s.sectionHead}><p className={s.kicker}>At your counter</p><h2 id="workspace-title">What do you run?</h2><p>Choose your business type after signing up. Your team gets the same workspace.</p></div><div className={s.cards}>{counters.map(c=><article key={c.kind} className={s[c.tint]}><small>{c.tag}</small><CounterArt kind={c.kind}/><h3>{c.title}</h3><p>{c.lines}</p><div>{c.tail}</div></article>)}</div><p className={s.more}>Also includes dedicated setups for general retail, clothing and electronics.</p></section>
  <footer className={s.footer}><span>ShopIQ</span><Link href="/login">Already have a workspace? Sign in <ArrowRight size={15}/></Link></footer></main>}
