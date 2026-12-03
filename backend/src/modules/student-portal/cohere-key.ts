import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { query } from '../../config/database';
import { emailKey } from '../imports/email.crypto';
import { invalid } from '../students/student.validation';

function encryptionKey() {
  try {
    return createHmac('sha256', emailKey()).update('ojt/cohere-rerank/api-key/v1').digest();
  } catch {
    throw invalid('Máy chủ chưa có khóa mã hóa hợp lệ để lưu Cohere API key.', 503, 'RERANK_KEY_ENCRYPTION_REQUIRED');
  }
}

export async function readCohereKeyRecord() {
  try {
    const { rows } = await query<{ encryptedKey: string }>(`SELECT "EncryptedApiKey" AS "encryptedKey"
      FROM public."CohereRerankCredentials" WHERE "Singleton" = true`);
    return { storageReady: true, encryptedKey: rows[0]?.encryptedKey ?? null };
  } catch (error) {
    if ((error as { code?: string }).code === '42P01') return { storageReady: false, encryptedKey: null };
    throw error;
  }
}

export function readCohereApiKey(encryptedKey: string | null) {
  if (!encryptedKey) return process.env.COHERE_API_KEY?.trim();
  const key = encryptionKey();
  try {
    const [iv, tag, data] = encryptedKey.split('.').map(value => Buffer.from(value, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    throw invalid('Chưa đọc được Cohere API key đã lưu. Hãy nhập lại key.', 503, 'RERANK_KEY_UNREADABLE');
  }
}

export async function saveCohereApiKey(apiKey: string, actorId: number) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
  const encrypted = [iv, cipher.getAuthTag(), data].map(value => value.toString('base64')).join('.');
  try {
    await query(`INSERT INTO public."CohereRerankCredentials" ("Singleton", "EncryptedApiKey", "UpdatedBy")
      VALUES (true, $1, $2) ON CONFLICT ("Singleton") DO UPDATE
      SET "EncryptedApiKey" = EXCLUDED."EncryptedApiKey", "UpdatedBy" = EXCLUDED."UpdatedBy", "UpdatedAt" = now()`, [encrypted, actorId]);
  } catch (error) {
    if ((error as { code?: string }).code === '42P01')
      throw invalid('Cơ sở dữ liệu chưa có bảng lưu Cohere API key.', 503, 'RERANK_KEY_STORAGE_REQUIRED');
    throw error;
  }
}
