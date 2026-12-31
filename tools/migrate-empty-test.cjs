/**
 * One-time installation into an independently identified EMPTY Neon test database.
 * Never runs during normal build/deploy. Does NOT seed or reset anything.
 */
const {PrismaClient}=require("@prisma/client"), {spawnSync}=require("node:child_process");
const {resolve}=require("node:path");
async function main(){
 const [project,host,flag]=process.argv.slice(2); const raw=process.env.DATABASE_URL_UNPOOLED;
 if(!project||!host||flag!=="--apply-to-empty-test"||!raw) throw Error("Supply verified Neon project ID, direct endpoint hostname, and --apply-to-empty-test explicitly.");
 const u=new URL(raw);
 if(process.env.NEON_PROJECT_ID!==project||!/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/i.test(host)||host!==u.hostname||host.includes("-pooler.")||!["postgresql:","postgres:"].includes(u.protocol)||u.pathname!=="/neondb"||u.searchParams.has("host")||u.searchParams.has("hostaddr")||u.searchParams.has("options")||(u.searchParams.has("schema")&&u.searchParams.get("schema")!=="public")) throw Error("Provider project, direct endpoint, database name or connection options do not match the approved target.");
 u.searchParams.set("sslmode","require");u.searchParams.set("schema","public");
 const db=new PrismaClient({datasources:{db:{url:u.toString()}}});
 let empty=false;
 try {
   const rows=await db.$queryRawUnsafe("SELECT current_database() AS name,(SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public') AS objects");
   if(rows.length!==1||rows[0].name!=="neondb"||rows[0].objects!==0) throw Error("This is not an empty public schema; no migrations executed.");
   empty=true;
 }finally{await db.$disconnect();}
 if(!empty)throw Error("Preflight incomplete; nothing changed.");
 const proc=spawnSync(process.execPath,[require.resolve("prisma/build/index.js"),"migrate","deploy","--schema",resolve("prisma/schema.prisma")],{stdio:"inherit",env:{...process.env,DATABASE_URL:u.toString()}});
 if(proc.error||proc.status!==0)throw Error("Migration did not finish. Inspect migration status; never reset a nonempty target.");
 console.log("Migrations applied to the verified empty test target. No seed or data reset executed.");
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
