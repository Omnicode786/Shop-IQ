/** Never seed a shared or hosted DB. Both name and loopback address must match. */
export function assertLocalDemoTarget(raw=process.env.DATABASE_URL, confirm=process.env.SHOPIQ_SEED_LOCAL){
  let u:URL;try { u=new URL(raw||""); }catch{throw new Error("Set DATABASE_URL to a local Shop-IQ demo database.");}
  if(confirm!=="yes" || !["postgresql:","postgres:"].includes(u.protocol) || !["127.0.0.1","localhost","[::1]"].includes(u.hostname) || !/^\/shopiq_(demo|test|ci)(_[a-z\d]+)*$/i.test(u.pathname) || u.searchParams.has("host") || u.searchParams.has("hostaddr") || (u.searchParams.has("schema") && u.searchParams.get("schema")!=="public")) throw new Error("Seed refused: use SHOPIQ_SEED_LOCAL=yes and a loopback database named shopiq_demo or shopiq_test.");
}
export async function assertUnusedLegacyTarget(client:{shop:{count:()=>Promise<number>}}){
  assertLocalDemoTarget(); if(await client.shop.count()) throw new Error("Legacy fixtures require a new empty local database. No existing data was changed.");
}
