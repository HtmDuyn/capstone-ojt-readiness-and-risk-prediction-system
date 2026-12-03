import type { PoolClient } from 'pg';

export async function audit(client:PoolClient,actorId:number,resource:string,id:number,action:string,before:unknown,after:unknown,reason?:string) {
  await client.query('INSERT INTO "AuditLogs" ("UserID","Action","EntityType","EntityID","Detail") VALUES ($1,$2,$3,$4,$5)',[actorId,action,resource,id,JSON.stringify({before,after,reason})]);
}
