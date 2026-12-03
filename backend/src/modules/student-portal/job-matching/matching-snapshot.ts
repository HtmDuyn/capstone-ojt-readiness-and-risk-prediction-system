type Candidate={id:number;postId:number;sourceHash:string;extractionId:string;remainingSlots:number};
/** Keep scores attached to their original index, never a newly sorted candidate list. */
export function currentAssessedCandidates<T extends Candidate>(before:Candidate[],after:T[]):Map<number,T>{
 const latest=new Map(after.map(c=>[c.id+':'+c.postId,c]));
 const valid=new Map<number,T>();
 before.forEach((old,index)=>{const current=latest.get(old.id+':'+old.postId);
 if(current&&current.remainingSlots>0&&current.sourceHash===old.sourceHash&&current.extractionId===old.extractionId)valid.set(index,current);
 });return valid;
}
