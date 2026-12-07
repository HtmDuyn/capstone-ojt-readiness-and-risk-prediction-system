type StudentState={decision?:string|null;source?:string|null;receivedAt?:unknown;hasAssignment?:boolean;hasConfirmedPlace?:boolean;isActive?:boolean;isFreshEligible?:boolean;hasPendingJobApplication?:boolean;applicationStatus?:string|null;rejectionFromDeadline?:boolean};

type RecruitmentState={roundCount:number;unfinished:number;applicationDeadlinePassed?:boolean;hasOpenRecruitmentRound?:boolean};
export const isPendingCoordination = (decision?: string | null) =>
  ['PENDING', 'WAITING', 'WAITING_RESPONSE'].includes(decision?.trim().toUpperCase() ?? '');

export function openRoundCoordinationBlockedReason(student: StudentState, context: Pick<RecruitmentState, 'hasOpenRecruitmentRound'>) {
  if (!context.hasOpenRecruitmentRound) return null;
  if (student.hasPendingJobApplication) return 'Hồ sơ ứng tuyển vẫn đang trong hạn doanh nghiệp phản hồi.';
  if (student.rejectionFromDeadline) return 'Hồ sơ quá hạn phản hồi có thể điều phối sau khi đợt tuyển kết thúc.';
  const decision = student.decision?.trim().toUpperCase() || student.applicationStatus;
  const rejected = decision === 'REJECTED' || decision === 'REJECT';
  return rejected ? null : 'Khi đợt tuyển còn hạn, chỉ điều phối hồ sơ đã bị doanh nghiệp từ chối.';
}

export function bulkCoordinationBlockedReason(
  student: StudentState & { semesterStatus?: string; linkedApplicationId?: number | null },
  context: Pick<RecruitmentState, 'hasOpenRecruitmentRound'> & { firstRoundOpen: boolean; firstRoundEnded: boolean },
): string | null {
  if (student.semesterStatus === 'CLOSED' || student.semesterStatus === 'ARCHIVED')
    return 'Kỳ OJT đã đóng, chỉ có thể xem hồ sơ.';
  if (student.isActive === false) return 'Sinh viên hoặc tài khoản không còn hoạt động.';
  const decision = student.decision?.trim().toUpperCase() ?? '';
  if (student.receivedAt || student.hasAssignment || student.hasConfirmedPlace ||
      ['ACCEPTED', 'ACCEPT', 'APPROVED'].includes(decision))
    return 'Sinh viên đã có nơi thực tập trong kỳ.';
  if (student.isFreshEligible !== true)
    return 'Cần kết quả đủ điều kiện OJT còn hiệu lực để điều phối.';
  if (!context.firstRoundOpen && !context.firstRoundEnded)
    return 'Có thể điều phối hàng loạt từ khi đợt 1 bắt đầu.';
  if (isPendingCoordination(decision) && (student.source?.startsWith('QHDN_') || !student.linkedApplicationId))
    return 'Sinh viên đang chờ phản hồi cho hồ sơ điều phối trước.';
  if (student.hasPendingJobApplication)
    return 'Hồ sơ ứng tuyển vẫn đang trong hạn doanh nghiệp phản hồi.';
  return openRoundCoordinationBlockedReason(student, context);
}

export function coordinationAvailability(student:StudentState,context:RecruitmentState){
 let coordinationBlockedReason:string|null=null;
 const decision=String(student.decision??'').trim().toUpperCase();
 const rejected=['REJECTED','REJECT'].includes(decision);
 const accepted=['ACCEPTED','ACCEPT','APPROVED'].includes(decision);
 const openRoundBlockedReason=openRoundCoordinationBlockedReason(student,context);
 if(student.isActive===false)coordinationBlockedReason='Sinh viên hoặc tài khoản không còn hoạt động.';
 else if(student.receivedAt||student.hasAssignment||student.hasConfirmedPlace||accepted)coordinationBlockedReason='Sinh viên đã có nơi thực tập trong kỳ.';
 else if(decision==='PENDING'&&student.source?.startsWith('QHDN_'))coordinationBlockedReason='Đang chờ doanh nghiệp phản hồi điều phối trước.';
 else if(openRoundBlockedReason)coordinationBlockedReason=openRoundBlockedReason;
 else if(student.isFreshEligible&&!decision)return {canCoordinate:true,coordinationBlockedReason:null};
 else if(!decision&&context.applicationDeadlinePassed)return {canCoordinate:true,coordinationBlockedReason:null};
 else if(!rejected&&(!context.roundCount||context.unfinished))coordinationBlockedReason='Điều phối được khi doanh nghiệp từ chối hoặc sinh viên chưa ứng tuyển đã hết hạn đăng ký. Hồ sơ đang được xử lý phải chờ kết quả tuyển dụng.';
 return {canCoordinate:coordinationBlockedReason===null,coordinationBlockedReason};
}
