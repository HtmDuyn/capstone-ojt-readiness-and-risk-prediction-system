import type { PoolClient } from 'pg';

export const curriculumCodeExists = (client:PoolClient, params:any[]) => client.query('SELECT 1 FROM "TrainingPrograms" WHERE upper("ProgramCode")=upper($1) LIMIT 1', params);

export const curriculumSpecializationExists = (client:PoolClient, params:any[]) => client.query('SELECT 1 FROM "Specializations" WHERE "SpecializationID"=$1', params);

export const findCurriculumImportBatch = (client:PoolClient, params:any[]) => client.query(`SELECT * FROM "AcademicImportBatches" WHERE "Kind"='CURRICULUM' AND "Status"='COMPLETED' AND "IdempotencyKey"=$1`, params);

export const saveCurriculumEligibilityCredits = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "ProgramEligibilityCredits" ("ProgramID","Credits") VALUES ($1,$2) ON CONFLICT ("ProgramID") DO UPDATE SET "Credits"=EXCLUDED."Credits"`, params);

export const deleteCurriculumSlotOptions = (client:PoolClient, params:any[]) => client.query('DELETE FROM "ProgramSlotOptions" WHERE "ProgramID"=$1', params);

export const publishImportedCurriculum = (client:PoolClient, params:any[]) => client.query(`UPDATE "TrainingPrograms" SET "Status"='PUBLISHED',"PublishedBy"=$2,"PublishedAt"=now(),"UpdatedAt"=now() WHERE "ProgramID"=$1`, params);
