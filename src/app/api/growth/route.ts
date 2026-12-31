import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth";
import {unauthorized,apiError} from "@/lib/api-response";
import {doGrowth,getGrowth,GrowthError} from "@/lib/growth/service";
export const dynamic="force-dynamic";
function failure(e:unknown){return e instanceof GrowthError?NextResponse.json({error:e.message},{status:e.status}):apiError(e,"Could not update rewards.");}
export async function GET(request:Request){try{const u=await getCurrentUser();if(!u)return unauthorized();return NextResponse.json(await getGrowth(u,new URL(request.url).searchParams.get("q")||""),{headers:{"Cache-Control":"private, no-store"}});}catch(e){return failure(e);}}
export async function POST(request:Request){try{const u=await getCurrentUser();if(!u)return unauthorized();await doGrowth(u,await request.json());return NextResponse.json({ok:true});}catch(e){return failure(e);}}
