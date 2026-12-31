import {Prisma} from "@prisma/client";
import {prisma} from "@/lib/prisma";
import {z} from "zod";
type Actor={id:string;shopId:string;role:string};
const id=z.string().min(1).max(128), short=z.string().trim().min(2).max(80);
const command=z.discriminatedUnion("action",[
 z.object({action:z.literal("program"),reward:short,stamps:z.number().int().min(2).max(50),enabled:z.boolean()}).strict(),
 z.object({action:z.literal("join"),customerId:id,asked:z.literal(true),marketing:z.boolean()}).strict(),
 z.object({action:z.literal("consent"),customerId:id,allow:z.boolean(),asked:z.literal(true)}).strict(),
 z.object({action:z.literal("redeem"),customerId:id,requestId:z.string().uuid()}).strict(),
 z.object({action:z.literal("offer"),title:short,body:z.string().trim().min(3).max(350),days:z.number().int().min(1).max(90)}).strict(),
 z.object({action:z.literal("archive"),offerId:id}).strict()
]);
export class GrowthError extends Error {constructor(public status:number, message:string){super(message);}}
function authorize(a:Actor){if(a.role!=="ADMIN" && a.role!=="MANAGER") throw new GrowthError(403,"Owner or manager access required.");}
export async function getGrowth(actor:Actor,query=""){
 authorize(actor); const shopId=actor.shopId;
 const [program,customers,offers]=await Promise.all([
  prisma.shopRewards.findUnique({where:{shopId}}),
  prisma.customer.findMany({where:{shopId,status:"ACTIVE",...(query?{name:{contains:query.slice(0,80),mode:"insensitive" as const}}:{})},orderBy:[{name:"asc"},{id:"asc"}],take:30,select:{id:true,name:true}}),
  prisma.shopOffer.findMany({where:{shopId,endsAt:{gt:new Date()}},orderBy:{createdAt:"desc"},take:16,select:{id:true,title:true,body:true,endsAt:true}})
 ]);
 const ids=customers.map(c=>c.id);
 const members=await prisma.rewardsMember.findMany({where:{shopId,customerId:{in:ids}},select:{id:true,customerId:true,joinedAt:true,marketingAt:true}});
 const counts=members.length ? await prisma.$queryRaw<{memberId:string,earned:number,spent:number}[]>(Prisma.sql`SELECT m.id AS "memberId", (SELECT count(*)::integer FROM "Invoice" i WHERE i."shopId"=m."shopId" AND i."customerId"=m."customerId" AND i.status='PAID' AND i.total>0 AND i."paidAmount">=i.total AND i."dueAmount"=0 AND i."createdAt">=m."joinedAt") AS earned, (SELECT COALESCE(sum(r.stamps),0)::integer FROM "RewardVisitRedemption" r WHERE r."shopId"=m."shopId" AND r."memberId"=m.id) AS spent FROM "RewardsMember" m WHERE m."shopId"=${shopId} AND m.id IN (${Prisma.join(members.map(m=>m.id))})`):[];
 const map=new Map(members.map(m=>[m.customerId,m])), ledger=new Map(counts.map(c=>[c.memberId,c]));
 return {program,offers,customers:customers.map(c=>{const m=map.get(c.id),v=m?ledger.get(m.id):null;return {...c,enrolled:!!m,marketing:!!m?.marketingAt,balance:v?Math.max(0,v.earned-v.spent):0};})};
}
export async function doGrowth(actor:Actor,raw:unknown){
 authorize(actor);const data=command.parse(raw),shopId=actor.shopId;
 if(data.action==="program") return prisma.shopRewards.upsert({where:{shopId},create:{shopId,reward:data.reward,stamps:data.stamps,enabled:data.enabled},update:{reward:data.reward,stamps:data.stamps,enabled:data.enabled}});
 if(data.action==="offer") return prisma.shopOffer.create({data:{shopId,title:data.title,body:data.body,endsAt:new Date(Date.now()+data.days*86400000)}});
 if(data.action==="archive"){const n=await prisma.shopOffer.updateMany({where:{shopId,id:data.offerId},data:{endsAt:new Date()}});if(!n.count)throw new GrowthError(404,"Offer not found.");return {};}
 const customer=await prisma.customer.findFirst({where:{id:data.customerId,shopId,status:"ACTIVE"},select:{id:true}});
 if(!customer) throw new GrowthError(404,"Customer not found.");
 if(data.action==="join"){
   const program=await prisma.shopRewards.findUnique({where:{shopId}});if(!program?.enabled)throw new GrowthError(409,"Turn on a reward first.");
   return prisma.rewardsMember.upsert({where:{shopId_customerId:{shopId,customerId:customer.id}},create:{shopId,customerId:customer.id,consentBy:actor.id,marketingAt:data.marketing?new Date():null},update:{}});
 }
 if(data.action==="consent"){
 const result=await prisma.rewardsMember.updateMany({where:{shopId,customerId:customer.id},data:{marketingAt:data.allow?new Date():null,consentBy:actor.id}});
 if(!result.count)throw new GrowthError(404,"Customer not enrolled.");return {};
 }
 return prisma.$transaction(async tx=>{
 const member=await tx.rewardsMember.findUnique({where:{shopId_customerId:{shopId,customerId:customer.id}}});if(!member)throw new GrowthError(404,"Customer not enrolled.");
 await tx.$queryRaw`SELECT id FROM "RewardsMember" WHERE id=${member.id} AND "shopId"=${shopId} FOR UPDATE`;
 const prior=await tx.rewardVisitRedemption.findUnique({where:{shopId_requestId:{shopId,requestId:data.requestId}}});if(prior){if(prior.memberId!==member.id)throw new GrowthError(409,"Request already used.");return prior;}
 const p=await tx.shopRewards.findUnique({where:{shopId}});if(!p?.enabled)throw new GrowthError(409,"Rewards are off.");
 const earned=await tx.invoice.count({where:{shopId,customerId:customer.id,status:"PAID",total:{gt:0},dueAmount:0,paidAmount:{gte:tx.invoice.fields.total},createdAt:{gte:member.joinedAt}}});
 const used=await tx.rewardVisitRedemption.aggregate({where:{shopId,memberId:member.id},_sum:{stamps:true}});
 if(earned-(used._sum.stamps||0)<p.stamps)throw new GrowthError(409,"Not enough visits yet.");
 return tx.rewardVisitRedemption.create({data:{shopId,memberId:member.id,requestId:data.requestId,stamps:p.stamps,reward:p.reward,issuedBy:actor.id}});
 });
}
