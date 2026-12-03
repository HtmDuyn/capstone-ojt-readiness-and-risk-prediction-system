import { isAxiosError } from 'axios';
import API, { apiRequest } from './apiService';

export interface AiMatchingStatus {
  enabled: boolean;
  hasApiKey: boolean;
  keySource: 'saved' | 'environment' | null;
  canSaveKey: boolean;
  model: string | null;
  topLimit: number;
}

export interface AiMatchingTest {
  profile: string;
  model: string;
  candidateCount: number;
  durationMs: number;
  checkedAt: string;
  matches: { title: string; requirements: string; score: number }[];
}

export const getAiMatchingStatus = async (signal: AbortSignal) =>
  (await apiRequest<{ data: AiMatchingStatus }>('/admin/ai-matching', { signal })).data;

const aiErrors: Record<string, string> = {
  RERANK_DISABLED: 'Gợi ý bằng AI đang tắt trên máy chủ.',
  RERANK_NOT_CONFIGURED: 'Máy chủ cần API key và model Cohere hợp lệ.',
  RERANK_TEST_BUSY: 'Đang có lượt kiểm tra hoặc chưa hết thời gian chờ. Thử lại sau 15 giây.',
  RERANK_AUTH_FAILED: 'Cohere từ chối xác thực. Hãy kiểm tra API key trên máy chủ.',
  RERANK_RATE_LIMITED: 'Cohere đang giới hạn số lượt yêu cầu. Vui lòng thử lại sau.',
  RERANK_MODEL_NOT_FOUND: 'Cohere chưa nhận diện được model đã cấu hình.',
  RERANK_REQUEST_REJECTED: 'Cohere từ chối yêu cầu. Hãy kiểm tra tên model trên máy chủ.',
  RERANK_TIMEOUT: 'Cohere phản hồi quá thời gian chờ.',
  RERANK_PROVIDER_UNAVAILABLE: 'Dịch vụ Cohere tạm thời chưa sẵn sàng.',
  RERANK_KEY_INVALID: 'Dán Cohere API key hợp lệ từ trang quản lý API keys của Cohere.',
  RERANK_KEY_STORAGE_REQUIRED: 'Cơ sở dữ liệu chưa có bảng lưu Cohere API key.',
  RERANK_KEY_ENCRYPTION_REQUIRED: 'Máy chủ chưa có khóa mã hóa phù hợp để lưu Cohere API key.',
  RERANK_KEY_UNREADABLE: 'Chưa đọc được API key đã lưu. Hãy nhập lại key.',
};

function aiError(error: unknown) {
  const code = isAxiosError<{ errorCode?: string }>(error) ? error.response?.data?.errorCode : undefined;
  return code && Object.prototype.hasOwnProperty.call(aiErrors, code) ? new Error(aiErrors[code]) : error;
}

export async function saveAiMatchingKey(apiKey: string) {
  try {
    const { data } = await API.patch<{ data: AiMatchingStatus }>('/admin/ai-matching/key', { apiKey });
    return data.data;
  } catch (error) {
    throw aiError(error);
  }
}

export async function runAiMatchingTest() {
  try {
    const { data } = await API.post<{ data: AiMatchingTest }>('/admin/ai-matching/test', null, { timeout: 65_000 });
    return data.data;
  } catch (error) {
    throw aiError(error);
  }
}
