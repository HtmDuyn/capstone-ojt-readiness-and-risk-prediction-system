import type { PoolClient } from 'pg';
import { writeTransaction } from '../../database/write-transaction';
import { inputError as academicError } from '../../shared/errors';

export async function academicTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
  existingClient?: PoolClient,
  calendarLock: 'wait' | 'try' = 'wait',
): Promise<T> {
  try {
    return await writeTransaction(work, existingClient, {
      advisoryLock: 'academic-calendar',
      lockMode: calendarLock,
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '55P03') throw Object.assign(academicError('Dữ liệu học vụ đang được cập nhật. Vui lòng đợi thao tác nhập dữ liệu hoàn tất rồi thử lại.', 409, 'ACADEMIC_CALENDAR_BUSY'), { code });
    if (code === '23505') throw academicError('Academic code or group already exists.', 409, 'ACADEMIC_DUPLICATE');
    if (code === '23503') throw academicError('Referenced data is missing or the change conflicts with existing academic history.', 409, 'ACADEMIC_REFERENCE_CONFLICT');
    if (code === '23514') throw academicError('Academic data violates a database constraint.');
    throw error;
  }
}
