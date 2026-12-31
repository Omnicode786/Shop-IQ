"use client";
import { useCallback,useEffect,useState } from "react";
export function useDesk<T>(path:string,query:string){
  const [data,setData]=useState<T|null>(null),[error,setError]=useState(""),[version,setVersion]=useState(0),[loading,setLoading]=useState(true);
  const refresh=useCallback(()=>setVersion(n=>n+1),[]);
  useEffect(()=>{
    const ctl=new AbortController();setLoading(true);setError("");
    const timer=window.setTimeout(async()=>{
      try{const res=await fetch(path+"?q="+encodeURIComponent(query),{signal:ctl.signal,cache:"no-store"});const d=await res.json();if(!res.ok)throw new Error(d.error||"Could not load stock.");
        if(!ctl.signal.aborted)setData(d);
      }catch(e){if(!ctl.signal.aborted)setError(e instanceof Error?e.message:"Could not reach Shop-IQ.");}
      finally{if(!ctl.signal.aborted)setLoading(false);}
    },query?140:0);
    return()=>{ctl.abort();clearTimeout(timer);};
  },[path,query,version]);
  return {data,error,loading,refresh};
}
export class ApiFailure extends Error{constructor(msg:string,readonly status:number){super(msg);}}
export async function sendDesk(path:string,body:unknown){
  const res=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  let data;try{data=await res.json();}catch{throw new ApiFailure("No confirmation received. Retry the same request.",res.status>=500?res.status:503);}
  if(!res.ok)throw new ApiFailure(data.error||"Could not save.",res.status);return data;
}
export function readPending<T>(key:string):T|null{
  try{const raw=window.sessionStorage.getItem(key);return raw?JSON.parse(raw):null;}catch{return null;}
}
export function keepPending(key:string,value:unknown){try{if(value)window.sessionStorage.setItem(key,JSON.stringify(value));else window.sessionStorage.removeItem(key);}catch{/* In-memory state still protects the current tab. */}}
