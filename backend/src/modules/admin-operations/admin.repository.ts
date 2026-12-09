import { enrichListRows } from '../list-context/list-context.repository';
import type { PoolClient } from 'pg';
import { query } from '../../config/database';

import { readTransaction } from '../../database/read-transaction';

export type Row = Record<string, any>;
export interface Catalog { table: string; id: string; fields: Record<string,string>; search: string[]; filters: Record<string,string>; softDelete?: boolean }
export const catalogs = {
 companies: {table:'Enterprises',id:'EnterpriseID',fields:{id:'EnterpriseID',code:'EnterpriseCode',name:'Name',address:'Address',industry:'Industry',contactPersonName:'ContactPersonName',contactPhone:'ContactPhone',contactEmail:'ContactEmail',status:'Status',createdAt:'CreatedAt'},search:['EnterpriseCode','Name'],filters:{status:'Status'},softDelete:true},
 positions: {table:'InternshipPositions',id:'PositionID',fields:{id:'PositionID',companyId:'EnterpriseID',ojtSemesterId:'OJTSemesterID',recruitmentCode:'RecruitmentCode',title:'Title',description:'Description',requiredSkills:'RequiredSkills',preferredSkills:'PreferredSkills',suitableMajors:'SuitableMajors',otherRequirements:'OtherRequirements',capacity:'Capacity',remainingSlots:'RemainingSlots',status:'Status',location:'Location',workMode:'WorkMode'},search:['Title','RecruitmentCode'],filters:{companyId:'EnterpriseID',ojtSemesterId:'OJTSemesterID',status:'Status'},softDelete:true},
} satisfies Record<string,Catalog>;
export function selectColumns(config:Catalog, alias='t') {return Object.entries(config.fields).map(([key,col])=>`${alias}."${col}" AS "${key}"`).join(',');}
export function apiRow(config:Catalog,row:Row) {return Object.fromEntries(Object.entries(config.fields).map(([key,col])=>[key,row[col]]));}
export async function findRecord(c:PoolClient, config:Catalog,id:number, includeDeleted=false) {
 const row=(await c.query(`SELECT * FROM "${config.table}" WHERE "${config.id}"=$1${config.softDelete&&!includeDeleted?' AND "DeletedAt" IS NULL':''} FOR UPDATE`,[id])).rows[0];
 return row;
}
export async function findDetail(config:Catalog,id:number) {
 const row=(await query(`SELECT ${selectColumns(config)} FROM "${config.table}" t WHERE t."${config.id}"=$1${config.softDelete?' AND t."DeletedAt" IS NULL':''}`,[id])).rows[0];
 return row;
}
export async function pageSql(sql:string,args:unknown[],p:{page:number;limit:number;offset:number},run:typeof query=query):Promise<{total:number;items:Row[];page:number;limit:number}> {
 const row=(await run(`WITH filtered AS (${sql}), paged AS (SELECT * FROM filtered ORDER BY id DESC LIMIT $${args.length+1} OFFSET $${args.length+2}) SELECT (SELECT count(*)::int FROM filtered) AS total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id DESC) FILTER(WHERE id IS NOT NULL),'[]'::jsonb) AS items FROM paged`,[...args,p.limit,p.offset])).rows[0];
 return {total:row.total,items:await enrichListRows({query:run},row.items),page:p.page,limit:p.limit};
}
export async function findCatalogPage(config:Catalog,params:Row,p:{page:number;limit:number;offset:number}) {
 const args:unknown[]=[],where=config.softDelete?['t."DeletedAt" IS NULL']:[];
 if(params.search!==undefined){args.push('%'+params.search+'%');where.push('('+config.search.map(col=>`t."${col}" ILIKE $${args.length}`).join(' OR ')+')');}
 for(const [key,col]of Object.entries(config.filters))if(params[key]!==undefined){args.push(params[key]);where.push(`t."${col}"=$${args.length}`);}
 return pageSql(`SELECT ${selectColumns(config)} FROM "${config.table}" t${where.length?' WHERE '+where.join(' AND '):''}`,args,p);
}
export async function write(c:PoolClient,config:Catalog,values:Row,id?:number) {
 const entries=Object.entries(values),columns=entries.map(([key])=>`"${key}"`),args=entries.map(([,value])=>value);
 const sql=id?`UPDATE "${config.table}" SET ${columns.map((col,i)=>`${col}=$${i+1}`).join(',')} WHERE "${config.id}"=$${args.length+1}`:`INSERT INTO "${config.table}" (${columns.join(',')}) VALUES (${args.map((_,i)=>'$'+(i+1)).join(',')})`;
 return (await c.query(sql+' RETURNING *',id?[...args,id]:args)).rows[0];
}

const accountAuditScope = `a."EntityType" IN ('Users','Accounts') AND a."Action" IN ('CREATE','UPDATE','UPDATE_ACCOUNT','SOFT_DELETE','REQUEST_PASSWORD_RESET')`;
// ActionAt defaults to CURRENT_TIMESTAMP stored as a timestamp without time zone.
const auditTimestamp = `(a."ActionAt" AT TIME ZONE current_setting('TimeZone'))`;

export async function findAuditLogPage(params: Row, p: {page:number;limit:number;offset:number}) {
 const args: unknown[] = [];
 const where: string[] = [];
 if (params.scope === 'ACCOUNT') where.push(accountAuditScope);
 for (const [key,col] of Object.entries({logId:'a."LogID"',userId:'a."UserID"',entityType:'a."EntityType"',entityId:'a."EntityID"',action:'a."Action"',roleCode:'r."RoleCode"'})) {
  if (params[key] !== undefined) {
   args.push(params[key]);
   where.push(`${col}=$${args.length}`);
  }
 }
 if (params.fromDate !== undefined) {
  args.push(params.fromDate);
  where.push(`${auditTimestamp} >= ($${args.length}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`);
 }
 if (params.toDate !== undefined) {
  args.push(params.toDate);
  where.push(`${auditTimestamp} < (($${args.length}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`);
 }
 return pageSql(`SELECT a."LogID" AS id,a."UserID" AS "userId",a."EntityType" AS "entityType",a."EntityID" AS "entityId",a."Action" AS action,a."Detail" AS detail,${auditTimestamp} AS "createdAt",a."IPAddress" AS "ipAddress",to_jsonb(a) AS "rawLog",
 CASE WHEN u."UserID" IS NULL THEN NULL ELSE jsonb_build_object('id',u."UserID",'username',u."Username",'fullName',u."FullName",'email',u."Email",'status',u."Status",'roleId',u."RoleID",'roleCode',r."RoleCode",'roleName',r."RoleName") END AS "user"
 FROM "AuditLogs" a LEFT JOIN "Users" u ON u."UserID"=a."UserID" LEFT JOIN "Roles" r ON r."RoleID"=u."RoleID"${where.length?' WHERE '+where.join(' AND '):''}`,args,p);
}

export async function findAuditFilterOptions(scope?: 'ACCOUNT') {
 const { rows: [options] } = await query<{ actions: string[]; entityTypes: string[] }>(`
  SELECT COALESCE(array_agg(DISTINCT a."Action" ORDER BY a."Action") FILTER (WHERE a."Action" IS NOT NULL), '{}') AS actions,
         COALESCE(array_agg(DISTINCT a."EntityType" ORDER BY a."EntityType") FILTER (WHERE a."EntityType" IS NOT NULL), '{}') AS "entityTypes"
  FROM "AuditLogs" a ${scope === 'ACCOUNT' ? 'WHERE ' + accountAuditScope : ''}
 `);
 return options;
}

export async function findDashboardSummary(): Promise<Row> {
 return readTransaction(async c => (await c.query(`
    WITH account_counts AS (
      SELECT r."RoleCode" AS "roleCode", u."Status" AS status, count(*)::int AS count
      FROM "Users" u LEFT JOIN "Roles" r ON r."RoleID" = u."RoleID"
      GROUP BY r."RoleCode", u."Status"
    )
    SELECT COALESCE(sum(count), 0)::int AS accounts,
           COALESCE(sum(count) FILTER (WHERE status = 'ACTIVE'), 0)::int AS "activeAccounts",
           COALESCE(jsonb_agg(to_jsonb(account_counts)), '[]'::jsonb) AS "accountBreakdown",
           (SELECT count(*)::int FROM "Users" WHERE "CreatedAt">=clock_timestamp()-interval '30 days') AS "newAccounts30",
           (SELECT count(*)::int FROM "Students" WHERE "DeletedAt" IS NULL) AS students,
           (SELECT count(*)::int FROM "Enterprises" WHERE "DeletedAt" IS NULL) AS companies,
           (SELECT count(*)::int FROM "OJTSemesters") AS "ojtSemesters"
    FROM account_counts
  `)).rows[0]);
}
export function csv(rows:Row[],keys:string[]) {
 const cell=(v:unknown)=>{let s=v==null?'':typeof v==='object'?JSON.stringify(v):String(v);if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 return '\uFEFF'+[keys.map(cell).join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\r\n')+'\r\n';
}
