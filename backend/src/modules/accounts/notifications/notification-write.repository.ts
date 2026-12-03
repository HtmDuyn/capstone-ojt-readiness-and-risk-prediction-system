import type { PoolClient } from 'pg';

export const insertNoticeEmails = (client: PoolClient, values: [number[], string[], string, Date]) => client.query<{ UserID: number; emailId: string }>(`INSERT INTO "EmailOutbox" ("UserID","Recipient","EncryptedPayload","ExpiresAt","Kind")
      SELECT delivery.id,delivery.email,$3,$4,'SYSTEM_NOTIFICATION'
      FROM unnest($1::int[], $2::text[]) AS delivery(id,email)
      RETURNING "UserID","EmailID"::text AS "emailId"`, values);

export const insertInAppNotices = (client: PoolClient, values: [number[], string, string, string, number, string[]]) => client.query<{ UserID: number; NotificationID: number }>(`INSERT INTO "Notifications"
    ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt","EventKey")
    SELECT recipient.id,$2,$3,'IN_APP',$4,$5,now(),recipient.key
    FROM unnest($1::int[], $6::text[]) AS recipient(id,key)
    ON CONFLICT ("EventKey") DO NOTHING RETURNING "UserID","NotificationID"`, values);
