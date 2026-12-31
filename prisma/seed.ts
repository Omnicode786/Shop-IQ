import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { assertLocalDemoTarget } from "./seed-guard";
import { BUSINESS_TYPES } from "../src/lib/business-types";
const db=new PrismaClient();
const sets={
  RESTAURANT:["Gulshan Chai House","Milk","mL",2000,0.2,0.3],
  KIRYANA:["Gulshan Kiryana","Tea pack 95 g","pack",10,180,240],
  WAREHOUSE:["Korangi Godown","Tea carton 24 packs","carton",10,4200,5200],
  WHOLESALE:["Jodia Bazaar Wholesale","Flour bag 10 kg","bag",12,950,1180],
  RETAIL:["Neighbourhood Mart","Notebook","piece",24,90,140],
  APPAREL:["Thread House","Cotton kurta Â· M","piece",8,1600,2300],
  ELECTRONICS:["City Mobile Store","USB C cable","piece",20,180,350],
} as const;
async function main(){
  assertLocalDemoTarget();
  const existing=await db.shop.findMany({select:{id:true}});
  if(existing.some(s=>!BUSINESS_TYPES.some(t=>s.id==="demo-shop-"+t.toLowerCase()))) throw new Error("Demo seed refused: this database already contains non-fixture shops.");
  const pass=process.env.SHOPIQ_DEMO_PASSWORD || randomBytes(18).toString("base64url");
  if(pass.length<12) throw new Error("Use a demo password of at least twelve characters.");
  const hash=await bcrypt.hash(pass,12);
  let n=0;
  for(const type of BUSINESS_TYPES){
    const id="demo-shop-"+type.toLowerCase(), email=type.toLowerCase()+"@demo.invalid";
    const [shopName, item,unit,qty,buy,sell]=sets[type]; 
    if(await db.shop.findUnique({where:{id},select:{id:true}})) continue;
    await db.$transaction(async tx=>{
      await tx.shop.create({data:{id,name:shopName+" (Demo)",city:"Karachi",businessType:type,currency:"PKR"}});
      const admin=await tx.user.create({data:{shopId:id,name:"Demo Owner",email,passwordHash:hash,role:"ADMIN"}});
      await tx.user.create({data:{shopId:id,name:"Demo Staff",email:"staff-"+email,passwordHash:hash,role:"STAFF"}});
      await tx.customer.create({data:{shopId:id,name:"Demo customer"}});
      const product=await tx.product.create({data:{shopId:id,sku:"DEMO-001",name:item,unit,stockQty:qty,costPrice:buy,salePrice:sell}});
      await tx.stockMovement.create({data:{shopId:id,productId:product.id,userId:admin.id,type:"OPENING",quantity:qty,beforeQty:0,afterQty:qty,reference:"DEMO-OPEN"}});
      if(type==="RESTAURANT"){
        const tea=await tx.product.create({data:{shopId:id,sku:"TEA-G",name:"Loose tea",unit:"g",stockQty:500,costPrice:1,salePrice:2}});
        await tx.stockMovement.create({data:{shopId:id,productId:tea.id,userId:admin.id,type:"OPENING",quantity:500,beforeQty:0,afterQty:500,reference:"DEMO-OPEN"}});
        const menuProduct=await tx.product.create({data:{shopId:id,sku:"DEMO-CHAI",name:"Doodh patti",unit:"cup",productType:"MENU_DISH",salePrice:150,reorderLevel:0,reorderQuantity:0}});
        await tx.restaurantDish.create({data:{shopId:id,productId:menuProduct.id,name:"Doodh patti",pricePaisa:15000,recipe:[{productId:product.id,units:100},{productId:tea.id,units:2}],modifiers:[{name:"Elaichi",extraPaisa:2000}]}});
      }
      if(type==="WHOLESALE" || type==="WAREHOUSE"){
        const rack=await tx.warehouseLocation.create({data:{shopId:id,name:"Rack A",nameKey:"rack a"}});
        await tx.warehouseLocation.create({data:{shopId:id,name:"Dispatch bay",nameKey:"dispatch bay"}});
        await tx.warehouseBalance.create({data:{shopId:id,productId:product.id,locationId:rack.id,quantity:qty}});
      }
      if(type==="KIRYANA"){
        const flour=await tx.product.create({data:{shopId:id,sku:"DEMO-ATTA",name:"Atta bag 5 kg",unit:"bag",stockQty:2,salePrice:580,costPrice:490,reorderLevel:4}});
        await tx.stockMovement.create({data:{shopId:id,productId:flour.id,userId:admin.id,type:"OPENING",quantity:2,beforeQty:0,afterQty:2,reference:"DEMO-OPEN"}});
      }
    }); n++;
  }
  console.log(n+" new local demo workspaces; existing fixtures and passwords left unchanged.");
  if(n){console.log("Local-only login: kiryana@demo.invalid or restaurant@demo.invalid. Staff: staff-<type>@demo.invalid."); if(!process.env.SHOPIQ_DEMO_PASSWORD) console.log("New local demo password (this run only): "+pass);}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.$disconnect());
