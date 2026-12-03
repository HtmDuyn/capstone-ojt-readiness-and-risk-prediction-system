import { query } from '../../../config/database';

export const retryFailedAccountEmail = async (email: string) => {
  const result = await query<{ EmailID: number }>(`UPDATE "EmailOutbox" e SET "Status"='PENDING',"Attempts"=0,"NextAttemptAt"=now(),"LastError"=NULL
    WHERE e."EmailID"=(SELECT latest."EmailID" FROM "EmailOutbox" latest WHERE lower(latest."Recipient")=$1 AND latest."Kind"='ACCOUNT' ORDER BY latest."EmailID" DESC LIMIT 1)
    AND e."Status"='FAILED' AND e."ExpiresAt">now() AND e."EncryptedPayload" IS NOT NULL
    AND EXISTS (SELECT 1 FROM "Users" u WHERE u."UserID"=e."UserID" AND u."MustChangePassword" AND u."TemporaryPasswordExpiresAt">now() AND u."Status"='ACTIVE' AND lower(u."Email")=lower(e."Recipient")) RETURNING "EmailID"`, [email]);
  return result.rows[0]?.EmailID ?? null;
};
