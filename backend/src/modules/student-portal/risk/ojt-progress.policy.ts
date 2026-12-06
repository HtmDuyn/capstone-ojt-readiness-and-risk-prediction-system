import type { AcademicProgressData } from '../../students/progress/academic-progress';

const progressStates = {
  PASSED: { label: 'Đã hoàn thành OJT', message: 'Lần học OJT202 mới nhất đã đạt.', actions: [] },
  FAILED: {
    label: 'Chưa đạt OJT',
    message: 'Lần học OJT202 mới nhất chưa đạt.',
    actions: ['Liên hệ Phòng Đào tạo để xác nhận kế hoạch học lại OJT.'],
  },
  IN_PROGRESS: { label: 'Đang học OJT', message: 'Bạn đã có bản ghi OJT202 đang học.', actions: [] },
  RETAKING: {
    label: 'Đang học lại OJT',
    message: 'Bạn đã bắt đầu lần học OJT202 mới sau lần chưa đạt.',
    actions: ['Theo dõi kết quả của lần học lại.'],
  },
};

const periodTime = (date: unknown) => {
  const time = date ? Date.parse(String(date)) : NaN;
  return Number.isFinite(time) ? time : -Infinity;
};

export function resolveOjtProgress(attempts: AcademicProgressData['attempts']) {
  const ojtAttempts = attempts.filter(attempt => attempt.courseCode?.trim().toUpperCase() === 'OJT202')
    .sort((a,b) => b.attemptNumber-a.attemptNumber
      || periodTime(b.periodStartDate)-periodTime(a.periodStartDate) || b.id-a.id);
  const latest=ojtAttempts[0];
  const status:unknown=latest?.status==='IN_PROGRESS'&&ojtAttempts.slice(1).some(attempt=>attempt.status==='FAILED')
    ?'RETAKING':latest?.status;
  if(status!=='PASSED'&&status!=='FAILED'&&status!=='IN_PROGRESS'&&status!=='RETAKING')return null;
  return {status,...progressStates[status],score:latest.score??null,periodName:latest.periodName??null,periodEndDate:latest.periodEndDate??null};
}

export type OjtProgress = NonNullable<ReturnType<typeof resolveOjtProgress>>;
