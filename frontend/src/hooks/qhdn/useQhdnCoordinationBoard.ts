import { useCallback, useEffect, useState } from 'react';
import { getCoordinationStudentsPage } from '@/services/qhdnService';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import { coordinationStudentKey } from '@/utils/qhdn/qhdnCoordination';
import { loadAllPages } from '@/utils/shared/loadAllPages';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import type { QhdnCoordinationHistoryEntry } from '@/types/qhdn/qhdnTypes';

export type CoordinationStudent = {
  id: number;
  studentCode: string;
  fullName: string;
  majorName: string | null;
  ojtSemesterId: number | null;
  semesterName: string | null;
  semesterStatus: string | null;
  coordinationId?: number;
  registrationId?: number | null;
  registrationStatus?: string | null;
  applicationId?: number | null;
  applicationStatus?: string | null;
  decision?: string;
  source?: string | null;
  history?: QhdnCoordinationHistoryEntry[];
  companyName?: string;
  companyId?:number;
  positionId?:number;
  positionTitle?: string;
  receivedAt?: string;
  hasAssignment: boolean;
  needsFollowUp?: boolean;
  rejectReason?: string;
  canCoordinate?: boolean;
  coordinationBlockedReason?: string | null;
  bulkCoordinationBlockedReason?: string | null;
};
type Position = { id: number; title: string;companyId?:number; companyName: string; isPriorityPartner?:boolean; capacity: number | null; actualCount: number };
type Company = { id:number;name:string;isPriorityPartner:boolean;availableSlots:number;capacity:number;actualCount:number };
type SemesterBoard = { ojtSemesterId: number; canCoordinate: boolean; context: { roundCount: number; unfinished: number }; companies:Company[];positions: Position[]; items: CoordinationStudent[] };
type Semester = { id: number; name: string; status: string };
type CoordinationBoard = { items: CoordinationStudent[]; semesters: Semester[]; semesterBoards: SemesterBoard[]; total: number; limit: number; page: number };

const coordinationPrefixes = ['/qhdn/coordination-students:'];

export async function loadCoordinationBoard(
  semesterId: number | undefined,
  signal: AbortSignal,
  onFirstPage: (page: CoordinationBoard) => void,
): Promise<CoordinationBoard> {
  let semesters: Semester[] = [];
  let total = 0;
  let limit = 100;
  const boards = new Map<number, SemesterBoard>();

  const items = await loadAllPages(async page => {
    const response = await getCoordinationStudentsPage<CoordinationBoard>({
      page, limit: 100, ...(semesterId === undefined ? {} : { ojtSemesterId: semesterId }),
    }, signal);
    signal.throwIfAborted();

    for (const board of response.semesterBoards ?? []) boards.set(board.ojtSemesterId, board);
    if (page === 1) {
      semesters = response.semesters;
      total = response.total;
      limit = response.limit;
      onFirstPage(response);
    }
    return response;
  }, signal);

  // Một sinh viên có thể xuất hiện ở nhiều kỳ. Khử trùng theo cặp kỳ OJT và mã sinh viên nội bộ.
  const unique = new Map(items.map(student => [coordinationStudentKey(student), student]));
  return { items: [...unique.values()], semesters, semesterBoards: [...boards.values()], total, limit, page: 1 };
}

// Hiện trang đầu sớm. Chỉ dùng danh sách đầy đủ để đếm, phân trang và điều phối hàng loạt.
export function useQhdnCoordinationBoard(semesterId: number | undefined, writing: boolean) {
  const [snapshot, setSnapshot] = useState<{ semesterId?: number; board: CoordinationBoard; complete: boolean } | null>(null);
  const [failure, setFailure] = useState<{ semesterId?: number; message: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useQhdnCacheRefresh(coordinationPrefixes, () => {
    if (!writing) reload();
  }, 300);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setFailure(null);

    queueMicrotask(() => {
      if (signal.aborted) return;
      void loadCoordinationBoard(semesterId, signal, board => {
        // Khi làm mới cùng kỳ, giữ bảng đang xem để tránh mất vị trí và các ô đã chọn.
        setSnapshot(previous => {
          if (previous?.complete && previous.semesterId === semesterId) return previous;
          return { semesterId, board, complete: board.total <= board.items.length };
        });
      }).then(board => {
        if (!signal.aborted) setSnapshot({ semesterId, board, complete: true });
      }).catch(error => {
        if (!signal.aborted) setFailure({
          semesterId,
          message: friendlyErrorMessage(error, 'Không thể tải đầy đủ danh sách điều phối.'),
        });
      });
    });

    return () => controller.abort();
  }, [semesterId, revision]);

  const current = snapshot?.semesterId === semesterId ? snapshot : null;
  const error = failure?.semesterId === semesterId ? failure?.message ?? '' : '';
  return {
    data: current?.board ?? null,
    // Danh mục kỳ có cùng phạm vi ở mọi phản hồi, nên giữ lại để người dùng đổi bộ lọc ngay.
    semesters: snapshot?.board.semesters,
    complete: current?.complete ?? false,
    loading: !current && !error,
    error,
    reload,
  };
}
