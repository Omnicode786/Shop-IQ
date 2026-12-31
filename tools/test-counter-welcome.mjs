/** Optional localhost browser contract. Invoke inside the QA project with Playwright on NODE_PATH. */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const origin = new URL(process.env.SHOPIQ_TEST_URL || "http://127.0.0.1:4326");
if(!["localhost","127.0.0.1"].includes(origin.hostname)) throw new Error("This check is loopback-only");
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH,headless:true} : {channel:"chrome",headless:true});
try {
 for(const width of [320,390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:840},javaScriptEnabled:false});
  const p=await ctx.newPage(); await p.goto(origin.origin,{waitUntil:"load",timeout:90000});
  for(const name of ["What do you run?","Restaurant","Shop & kiryana","Godown & wholesale"])if(await p.getByRole("heading",{name,exact:true}).count()!==1)throw new Error("missing "+name);
  if(await p.getByRole("link",{name:"Set up my business"}).getAttribute("href")!="/signup")throw new Error("Signup missing");
  if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error("Horizontal overflow "+width);
  if(process.env.SHOPIQ_CAPTURE_DIR)await p.screenshot({path:process.env.SHOPIQ_CAPTURE_DIR+"/shopiq-welcome-"+width+".png",fullPage:true});
  await ctx.close(); console.log("PASS no-JS new visitor at "+width+"px");
 }
}finally{await browser.close()}
