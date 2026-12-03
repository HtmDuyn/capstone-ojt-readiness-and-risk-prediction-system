import type { PoolClient } from 'pg';

export const comboSchedule = async (c:PoolClient,periodId:number,phase:string) => (await c.query('SELECT * FROM "ComboPhaseSchedules" WHERE "AcademicPeriodID"=$1 AND "Phase"=$2',[periodId,phase])).rows[0];

export const excludedComboWindows = async (c:PoolClient,periodId:number,phase:string,start:string,end:string):Promise<boolean> => Boolean((await c.query(`SELECT 1 FROM "ComboRegistrationWindows" WHERE "AcademicPeriodID"=$1 AND "Phase"=$2 AND ("StartsAt"<$3 OR "EndsAt">$4) LIMIT 1`,[periodId,phase,start,end])).rowCount);

export const saveComboSchedule = async (c:PoolClient,periodId:number,phase:string,start:string,end:string,reason:string,actor:number) => (await c.query(`INSERT INTO "ComboPhaseSchedules" ("AcademicPeriodID","Phase","StartsAt","EndsAt","Reason","ConfirmedBy") VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT ("AcademicPeriodID","Phase") DO UPDATE SET "StartsAt"=EXCLUDED."StartsAt","EndsAt"=EXCLUDED."EndsAt","Reason"=EXCLUDED."Reason","ConfirmedBy"=EXCLUDED."ConfirmedBy","ConfirmedAt"=now() RETURNING *`,[periodId,phase,start,end,reason,actor])).rows[0];
