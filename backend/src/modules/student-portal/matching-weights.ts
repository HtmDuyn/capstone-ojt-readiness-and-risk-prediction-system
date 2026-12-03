import { query } from '../../config/database';
import { inputObject, invalid } from '../students/student.validation';

export type MatchingWeights = { cohere: number; required: number; preferred: number; major: number; description: number };
const defaults: MatchingWeights = { cohere: 100, required: 0, preferred: 0, major: 0, description: 0 };
const storedWeights = `SELECT "Cohere" AS cohere, "Required" AS required, "Preferred" AS preferred`;

export async function readMatchingWeights() {
  try {
    const { rows } = await query<MatchingWeights>(`${storedWeights}, "Major" AS major, "Description" AS description
      FROM public."CohereMatchingWeights" WHERE "Singleton"`);
    return { weights: rows[0] ?? defaults, canSaveWeights: true };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '42P01') return { weights: defaults, canSaveWeights: false };
    if (code === '42703') {
      const { rows } = await query<Pick<MatchingWeights, 'cohere' | 'required' | 'preferred'>>(`${storedWeights}
        FROM public."CohereMatchingWeights" WHERE "Singleton"`);
      return { weights: { ...defaults, ...rows[0] }, canSaveWeights: false };
    }
    throw error;
  }
}

export async function saveMatchingWeights(body: unknown, actorId: number): Promise<MatchingWeights> {
  const input = inputObject(body, ['cohere', 'required', 'preferred', 'major', 'description']);
  const values = [input.cohere, input.required, input.preferred,
    input.major === undefined ? 0 : input.major, input.description === undefined ? 0 : input.description];
  if (!values.every((value): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100)
    || values.reduce((sum, value) => sum + value, 0) !== 100)
    throw invalid('Trọng số phải là số nguyên từ 0 đến 100, tổng bằng 100%.', 400, 'RERANK_WEIGHTS_INVALID');
  const [cohere, required, preferred, major, description] = values;
  try {
    await query(`INSERT INTO public."CohereMatchingWeights" ("Singleton","Cohere","Required","Preferred","Major","Description","UpdatedBy") VALUES (true,$1,$2,$3,$4,$5,$6)
      ON CONFLICT ("Singleton") DO UPDATE SET "Cohere"=$1,"Required"=$2,"Preferred"=$3,"Major"=$4,"Description"=$5,"UpdatedBy"=$6,"UpdatedAt"=now()`, [...values,actorId]);
  } catch (error) {
    if (['42P01', '42703'].includes((error as { code?: string }).code ?? '')) throw invalid('Cần cập nhật bảng trọng số matching trong cơ sở dữ liệu.', 503, 'RERANK_WEIGHTS_STORAGE_REQUIRED');
    throw error;
  }
  return {cohere,required,preferred,major,description};
}
