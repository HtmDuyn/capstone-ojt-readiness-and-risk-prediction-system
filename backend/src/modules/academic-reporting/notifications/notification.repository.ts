import type { PoolClient } from 'pg';

export const findAlertNotificationReplay = (client:PoolClient, params:any[]) => client.query('SELECT * FROM "AcademicAlertNotificationBatches" WHERE "IdempotencyKey"=$1', params);

export const databaseNotificationTime = (client:PoolClient) => client.query('SELECT clock_timestamp() AS now');

export const createAlertNotificationBatch = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "AcademicAlertNotificationBatches" ("OJTSemesterID","IdempotencyKey","RequestHash","Request","Channel","CreatedBy","Summary") VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "BatchID"`, params);

export const createAlertNotification = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt") VALUES ($1,$2,$3,'IN_APP','ACADEMIC_ALERT_BATCH',$4,now()) RETURNING "NotificationID"`, params);

export const queueAlertNotificationEmail = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "EmailOutbox" ("UserID","Recipient","EncryptedPayload","ExpiresAt","Kind") VALUES ($1,$2,$3,$4,'ACADEMIC_ALERT') RETURNING "EmailID"`, params);

export const recordAlertNotificationDelivery = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "AcademicAlertNotificationDeliveries" ("BatchID","StudentID","NotificationID","EmailID","SourceHash","Snapshot") VALUES ($1,$2,$3,$4,$5,$6)`, params);

export const findAlertEmailDelivery = (client:PoolClient, params:any[]) => client.query(`SELECT d."StudentID",d."SourceHash",b."Request" FROM "AcademicAlertNotificationDeliveries" d JOIN "AcademicAlertNotificationBatches" b ON b."BatchID"=d."BatchID" WHERE d."EmailID"=$1`, params);

export const databaseDeliveryTime = (client:PoolClient) => client.query('SELECT clock_timestamp() AS now');
