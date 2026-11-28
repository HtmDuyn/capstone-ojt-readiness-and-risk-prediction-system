export interface PendingReadPage<T>{items:T[];pendingIds?:number[]}
function pause(ms:number,signal?:AbortSignal){
 signal?.throwIfAborted();
 return new Promise<void>((resolve,reject)=>{
  const cleanup=()=>signal?.removeEventListener('abort',abort);
  const timer=setTimeout(()=>{cleanup();resolve();},ms);
  const abort=()=>{clearTimeout(timer);cleanup();reject(signal?.reason??new DOMException('Aborted','AbortError'));};
  signal?.addEventListener('abort',abort,{once:true});
 });
}
// Poll only reads explicitly reported as pending; never retry record writes.
export async function pollPendingRead<T extends {studentId:number}>(ids:number[],load:(ids:number[])=>Promise<PendingReadPage<T>>,
 signal?:AbortSignal,{budgetMs=25_000,delayMs=1_000,now=Date.now,wait=pause}={}){
 const until=now()+budgetMs,items=new Map<number,T>();let pending=[...new Set(ids)];
 do{
  signal?.throwIfAborted();
  const page=await load(pending);
  signal?.throwIfAborted();
  const requested=new Set(pending);
  for(const item of page.items)if(requested.has(Number(item.studentId)))items.set(Number(item.studentId),item);
  pending=[...new Set(page.pendingIds??[])].filter(id=>requested.has(id)&&!items.has(id));
  if(!pending.length||now()>=until)break;
  await wait(Math.min(delayMs,until-now()),signal);
 }while(now()<until);
 return {items:[...items.values()],pendingIds:pending};
}
