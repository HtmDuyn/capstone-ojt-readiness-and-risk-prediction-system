import { useMemo, useState } from 'react';
import { EnterpriseDonutChart } from "@/components/enterprise/EnterpriseDonutChart";
import { BriefcaseBusiness } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RecruitmentPost } from '@/services/enterpriseService';

const palette = [
  'var(--ojt-chart-strong)', 'var(--ojt-chart-mid)', 'var(--ojt-chart-light)',
  'var(--ojt-chart-cool)', 'var(--ojt-chart-slate)', 'var(--ojt-chart-soft)',
];

export function RecruitmentSlotsChart({ posts, loading, error }: {
  posts: RecruitmentPost[];
  loading: boolean;
  error: string | null;
}) {
  const [tooltipPortal, setTooltipPortal] = useState<HTMLDivElement | null>(null);
  const slots = useMemo(() => {
    const seen = new Set<number>();
    return [...posts].sort((a, b) => a.id - b.id).map(post => ({
      id: post.id, title: post.title,
      remaining: (post.positions ?? []).reduce((sum, position) => {
        if (seen.has(position.id)) return sum;
        seen.add(position.id);
        return sum + Math.max(0, position.remainingSlots);
      }, 0),
    })).filter(post => post.remaining > 0).sort((a, b) => b.remaining - a.remaining || a.id - b.id);
  }, [posts]);
  const total = slots.reduce((sum, post) => sum + post.remaining, 0);
  const segments = useMemo(() => slots.length > 6 ? [
    ...slots.slice(0, 5),
    { id: -1, title: `${slots.length - 5} tin khác`, remaining: slots.slice(5).reduce((sum, post) => sum + post.remaining, 0) },
  ] : slots, [slots]);

  return (
    <article className="ojt-dashboard-panel">
      <div className="ojt-dashboard-heading">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <BriefcaseBusiness aria-hidden="true" className="h-4 w-4 text-[var(--ojt-accent)]" /> Chỗ còn tuyển theo tin
          </h3>
        </div>
        <Link to="/enterprise/jobs" aria-label="Xem tin tuyển dụng" className="ojt-dashboard-link">Xem tin</Link>
      </div>
      <div className="p-4 sm:p-5">
        {loading ? (
          <p role="status" className="ojt-dashboard-message">Đang tải số liệu tuyển dụng…</p>
        ) : error ? (
          <p role="alert" className="ojt-dashboard-message">Không tải được dữ liệu tuyển dụng.</p>
        ) : (
          <>
            <div className="grid grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
              <div className="aspect-square w-full">
                <EnterpriseDonutChart segments={segments.map((segment, index) => ({ label: segment.title, value: segment.remaining, color: palette[index] }))}
                  tooltipPortal={tooltipPortal} tooltipClassName="ojt-dashboard-chart-tooltip"
                  innerRadius="66%" appearance="continuous"
                  label={total > 0 ? `Số chỗ còn tuyển theo tin tuyển dụng: ${segments.map(segment => `${segment.title}: ${segment.remaining}`).join(', ')}` : 'Chưa có chỗ còn tuyển'} unit="chỗ">
                  <span className="text-xl font-extrabold tracking-tight tabular-nums text-[var(--ojt-accent)] sm:text-2xl">{total.toLocaleString('vi-VN')}</span>
                  <span className="text-xs font-medium text-[var(--ojt-muted)]">chỗ còn</span>
                </EnterpriseDonutChart>
              </div>
              {total > 0 ? (
                <ul className="min-w-0 divide-y divide-[var(--ojt-line)]">
                  {segments.map((segment, index) => (
                    <li key={segment.id} className="flex min-w-0 items-center gap-2 py-2" title={`${segment.title}: ${segment.remaining} chỗ`}>
                      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: palette[index] }} />
                      <span className="min-w-0 flex-1 break-words text-xs font-medium text-[var(--ojt-muted)]">{segment.title}</span>
                      <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--ojt-muted)]">{segment.remaining} chỗ</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-xs leading-relaxed text-[var(--ojt-muted)]">Hiện chưa có chỗ còn tuyển.</p>}
            </div>
            {total > 0 && <div ref={setTooltipPortal} data-chart-details="recruitment" className="ojt-dashboard-chart-details" />}
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[var(--ojt-line)] pt-4 text-center">
              <div><p className="text-xl font-extrabold tabular-nums text-[var(--ojt-accent)]">{posts.length}</p><p className="mt-0.5 text-xs text-[var(--ojt-muted)]">Tin đang tuyển</p></div>
              <div className="border-l border-[var(--ojt-line)]"><p className="text-xl font-extrabold tabular-nums text-[var(--ojt-accent)]">{slots.length}</p><p className="mt-0.5 text-xs text-[var(--ojt-muted)]">Tin còn chỗ</p></div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
