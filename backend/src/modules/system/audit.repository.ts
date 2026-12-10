type AuditWriter = { query(sql: string, values: unknown[]): Promise<unknown> };

export async function audit(client: AuditWriter,actorId:number,resource:string,id:number,action:string,before:unknown,after:unknown,reason?:string,ipAddress?:string) {
  await client.query('INSERT INTO "AuditLogs" ("UserID","Action","EntityType","EntityID","Detail","IPAddress") VALUES ($1,$2,$3,$4,$5,$6)',[actorId,action,resource,id,JSON.stringify({before,after,reason}),ipAddress ?? null]);
}
