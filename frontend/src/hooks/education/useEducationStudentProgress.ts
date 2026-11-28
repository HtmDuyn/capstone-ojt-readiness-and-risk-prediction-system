import { studentProgressService, type StudentGpaSummary } from '@/services/educationService';
import type { StudentProgress } from '@/types/education/studentProgress.types';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import React from 'react';
import { useEducationCacheRefresh } from './useEducationCacheRefresh';

export function useEducationStudentProgress() {
  const [revision, setRevision] = React.useState(0);
  const reload = React.useCallback(() => setRevision(value => value + 1), []);
  useEducationCacheRefresh(['/students/progress:'],reload,350);
  const [students, setStudents] = React.useState<StudentProgress[]>([]);

  const [loading, setLoading] = React.useState(true);

  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [loadWarning, setLoadWarning] = React.useState<string | null>(null);
  const gpaController = React.useRef<AbortController | null>(null);
  const requestedGpa = React.useRef(new Set<string>());

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();
    gpaController.current = controller;
    requestedGpa.current.clear();

    const loadStudents = async () => {
      setLoading(true);
      setLoadError(null);
      setLoadWarning(null);
      setStudents([]);

      try {
        const result = await studentProgressService.loadAll(controller.signal);
        if (active) {
          setStudents(result);
          const partialCount = result.filter(
            (student) => student.dataWarning,
          ).length;
          setLoadWarning([
            partialCount > 0 ? `${partialCount} hồ sơ chưa tải đủ thông tin chi tiết. Các trường chưa có dữ liệu sẽ hiển thị “—”.` : '',
          ].filter(Boolean).join(' ') || null);
        }
      } catch (error) {
        if (active) {
          setStudents([]);
          setLoadError(
            error instanceof Error
              ? friendlyErrorMessage(error, 'Không tải được tiến độ học tập. Vui lòng thử lại.')
              : "Không thể tải danh sách sinh viên.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadStudents();

    return () => {
      active = false;
      controller.abort();
    };
  }, [revision]);

  const loadDetails = React.useCallback(async (studentId: number) => {
    const signal = gpaController.current?.signal;
    const detail = await studentProgressService.loadDetails(studentId);
    signal?.throwIfAborted();
    setStudents(current => current.map(student => student.id === detail.id ? detail : student));
    return detail;
  }, []);

  const loadGpa = React.useCallback(async (studentIds: string[]) => {
    const signal = gpaController.current?.signal;
    if (!signal || signal.aborted) return;
    const pending = new Set(studentIds.filter(id => !requestedGpa.current.has(id)));
    if (!pending.size) return;
    pending.forEach(id => requestedGpa.current.add(id));
    setStudents(current => current.map(student => pending.has(student.id)
      ? { ...student, gpaLoading: true }
      : student));
    const remaining = new Set(pending);
    const publish = (ids: number[], values: Map<number, StudentGpaSummary>) => {
      const batch = new Set(ids.map(String));
      batch.forEach(id => remaining.delete(id));
      setStudents(current => current.map(student => {
        if (!batch.has(student.id) || student.detailsLoaded) return student;
        const value = values.get(Number(student.id));
        return { ...student, ...value, gpaLoaded: Boolean(value), gpaLoading: false, gpaLoadFailed: !value };
      }));
    };
    try {
      await studentProgressService.loadGpa([...pending].map(Number), signal, publish);
    } catch {
      if (!signal.aborted) publish([...remaining].map(Number), new Map());
    }
  }, []);

  return { students, loading, loadError, loadWarning, reload, loadDetails, loadGpa };
}
