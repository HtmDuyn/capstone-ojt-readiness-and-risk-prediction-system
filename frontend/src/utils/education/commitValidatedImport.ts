export interface CommittedImport {
  status: string;
  result?: Record<string, unknown>;
}

// A lost response does not mean a transaction failed. Reconcile the same
// validated request; never submit a second import to recover a timeout.
export async function commitValidatedImport<T extends CommittedImport>(
  commit: () => Promise<T>,
  read: () => Promise<T>,
  pause: () => Promise<void> = () => new Promise(resolve => setTimeout(resolve, 1500)),
): Promise<T> {
  let resource: T | undefined;
  try {
    resource = await commit();
  } catch (error) {
    const failure = error as { code?: string; response?: { status?: number } };
    const status = failure?.response?.status;
    if (failure?.code === 'ERR_CANCELED' || (status !== undefined && status < 500 && status !== 408)) throw error;
  }
  if (resource?.status === 'COMMITTED' && resource.result) return resource;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await pause();
    try {
      resource = await read();
      if (resource.status === 'COMMITTED' && resource.result) return resource;
    } catch { /* A busy server may briefly fail reads while committing. */ }
  }
  throw new Error('Chưa xác nhận được trạng thái nhập dữ liệu. Yêu cầu có thể vẫn đang xử lý. Hãy tải lại danh sách để đối chiếu trước khi nhập lại file.');
}
