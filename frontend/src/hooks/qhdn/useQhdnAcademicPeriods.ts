import { useCallback, useEffect, useMemo, useState } from "react";
import { getAcademicPeriods } from "@/services/qhdnService";
import { errorMessage } from "@/components/qhdn/QhdnUi";
import { loadAllPages } from "@/utils/shared/loadAllPages";
import { academicYears, linkedOjtSemesterId, preferredAcademicPeriod } from "@/utils/qhdn/qhdnAcademicPeriods";
import type { AcademicPeriodItem } from "@/types/qhdn/qhdnTypes";
import { useQhdnCacheRefresh } from './useQhdnCacheRefresh';

const emptyCatalog: AcademicPeriodItem[] = [];

// Danh mục học kỳ dùng chung cho Tổng quan, Đợt OJT, Đối tác và Báo cáo điểm.
export function useQhdnAcademicPeriods(initialOjtId = "", allowAll = false, semestersOnly = false) {
  const [snapshot, setCatalog] = useState<AcademicPeriodItem[] | null>(null);
  const [yearId, setYearId] = useState("");
  const [periodId, setPeriodId] = useState(allowAll ? "ALL" : "");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useQhdnCacheRefresh(['/academic-periods:'], () => setRevision(value => value + 1));

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    loadAllPages(page => getAcademicPeriods({ page, limit: 100 }, controller.signal), controller.signal)
      .then((items) => { if (!controller.signal.aborted) setCatalog(items); })
      .catch((e) => { if (!controller.signal.aborted) setError(errorMessage(e)); });
    return () => controller.abort();
  }, [revision]);

  // Giữ lựa chọn hiện tại khi danh mục tải lại ở nền để các trang con không gửi yêu cầu thừa.
  const catalog = snapshot ?? emptyCatalog;
  const loading = snapshot === null && !error;
  const periods = useMemo(() => catalog.filter(period => (period.status === 'ACTIVE' || period.status === 'CLOSED')
    && (!semestersOnly || period.kind === 'SEMESTER')), [catalog, semestersOnly]);
  const years = useMemo(() => academicYears(periods), [periods]);
  const selectedYearId = years.some(year => String(year.id) === yearId) ? yearId : "";
  const filteredPeriods = useMemo(() => periods.filter((p) =>
    !selectedYearId || String(p.academicYearId) === selectedYearId,
  ), [periods, selectedYearId]);
  const allPeriods = allowAll && periodId === "ALL";
  const selectedPeriod = allPeriods ? undefined :
    filteredPeriods.find((p) => String(p.id) === periodId)
      ?? preferredAcademicPeriod(filteredPeriods, initialOjtId);
  const ojtSemesterId = linkedOjtSemesterId(selectedPeriod);
  const selectYear = useCallback((id: string) => {
    setYearId(id);
    setPeriodId(allowAll ? "ALL" : "");
  }, [allowAll]);

  const selectPeriod = useCallback((id: string) => setPeriodId(id), []);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  return {
    periods, years, filteredPeriods, yearId: selectedYearId, selectYear,
    periodId: allPeriods ? "ALL" : selectedPeriod ? String(selectedPeriod.id) : "",
    selectPeriod, selectedPeriod, allPeriods, allowAll,
    ojtSemesterId, semesterId: ojtSemesterId === null ? "" : String(ojtSemesterId),
    loading, error, semestersOnly, reload,
    canOpenRecruitment: !loading && !error && selectedPeriod?.kind === 'SEMESTER' && selectedPeriod.status === 'ACTIVE',
  };
}
