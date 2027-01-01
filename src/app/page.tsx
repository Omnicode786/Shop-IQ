import { LanguageSwitch } from "@/components/workspace/display-language";
import {getServerCopy} from "@/lib/i18n/server";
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
export default async function Page(){
  const ui = await getServerCopy();return <main className={s.page}>
  <header className={s.top}><Logo compact /><nav aria-label={ui("Main")}><LanguageSwitch/><a href="#workspaces" className={s.navLink}>{ui("Workspaces")}</a><Link className={s.signIn} href="/login">{ui("Sign in")} <ArrowRight size={16} aria-hidden="true"/></Link></nav></header>
  <section className={s.hero} aria-labelledby="hero-title"><div className={s.intro}><p className={s.kicker}><i/> {ui("Point of sale for Pakistan")}</p><h1 id="hero-title">{ui("One counter")}<br/>{ui("for your")} <em>{ui("business.")}</em></h1><p className={s.lede}>{ui("Take an order, make a bill or receive stock. Your workspace shows the jobs you do every day, with the rest one tap away.")}</p><Link className={s.cta} href="/signup">{ui("Set up my business")} <ArrowRight size={18} aria-hidden="true"/></Link><div className={s.note}>{ui("PKR billing")} <i/> {ui("English & Roman Urdu workspace")}</div></div>
  <figure className={s.board}><figcaption><span className={s.badge}>{ui("Counter example")}</span><span className={s.serial}>01 / 03</span></figcaption><div className={s.boardHead}><div><span className={s.subhead}>{ui("Restaurant")}</span><h2>{ui("The chai counter")}</h2></div><span className={s.cup}><ChefHat size={32}/></span></div><ol className={s.tape}><li><span className={s.stamp}><ReceiptText size={19}/></span><span><b>{ui("Take the order")}</b><small>2 doodh patti × Rs 150</small></span><strong>Rs 300</strong></li><li><span className={s.stamp}><ChefHat size={19}/></span><span><b>{ui("Send to kitchen")}</b><small>{ui("One ticket for the cook")}</small></span></li><li><span className={s.stamp}><Check size={19}/></span><span><b>{ui("Settle the bill")}</b><small>{ui("Record payment and print")}</small></span></li></ol><div className={s.boardFoot}><Package size={15}/> {ui("Recipe ingredients update on checkout")}</div></figure></section>
  <section className={s.examples} id="workspaces" aria-labelledby="workspace-title"><div className={s.sectionHead}><p className={s.kicker}>{ui("At your counter")}</p><h2 id="workspace-title">{ui("What do you run?")}</h2><p>{ui("Choose your business type after signing up. Your team gets the same workspace.")}</p></div><div className={s.cards}>{counters.map(c=><article key={c.kind} className={s[c.tint]}><small>{ui(c.tag)}</small><CounterArt kind={c.kind}/><h3>{ui(c.title)}</h3><p>{ui(c.lines)}</p><div>{ui(c.tail)}</div></article>)}</div><p className={s.more}>{ui("Also includes dedicated setups for general retail, clothing and electronics.")}</p></section>
  <footer className={s.footer}><span>ShopIQ</span><Link href="/login">{ui("Already have a workspace? Sign in")} <ArrowRight size={15}/></Link></footer></main>}
