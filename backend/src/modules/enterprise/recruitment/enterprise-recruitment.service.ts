import {requirementGroups} from '../../recruitment/requirement-groups';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { writeTransaction } from '../../../database/write-transaction';
import { type Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,inputObject,optionalText,positiveId,requiredText } from '../../../shared/validation/primitives';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { type Row } from '../../ojt-registration/windows/window.types';
import { windowRecord } from '../../recruitment/recruitment-record.service';
import { postApi } from '../../recruitment/recruitment.mapper';
import { closeUnusedPositions } from '../../recruitment/recruitment.repository';
import { assertOpen,assertRoundPhase } from '../../recruitment/windows/round-policy';
import { audit } from '../../system/audit.repository';
import { assertNoStudentRegistration,canCreateEnterprisePost,enterprisePostActions,enterpriseWindowApi,isUnpublishedEnterpriseDraft,recruitmentDeadline } from './enterprise-recruitment.policy';
import * as postRepo from './enterprise-recruitment.repository';

// The expiry worker keeps PublishedAt when it closes a published post. Legacy
// manual closures must not appear in the enterprise list as expired vacancies.
async function company(c: PoolClient, actor: Actor) {
  if (actor.roleCode !== 'ENTERPRISE') throw invalid('Enterprise access required.', 403, 'FORBIDDEN');
  return (await enterpriseScope(c, actor))!;
}

async function ownPost(c: PoolClient, id: number, companyId: number, lock = false) {
  const p = await postRepo.ownPostRow(c,id,companyId,lock);
  if (!p) throw invalid('Recruitment post not found.', 404, 'RECRUITMENT_POST_NOT_FOUND');
  return p;
}

async function postResponses(c: PoolClient, posts: Row[]) {
  const ids = [...new Set(posts.map(p => p.WindowID).filter(id => id != null))];
  const rows = await postRepo.windowsForPosts(c,ids);
  const windows = new Map(rows.map(w => [w.WindowID,enterpriseWindowApi(w)]));
  return posts.map(p => {
    const window = windows.get(p.WindowID);
    return {...postApi(p),...enterprisePostActions(p,window),
      deleted:!!p.ArchivedAt,deletedAt:p.ArchivedAt ?? null,
      postingDeadlineAt:window?.postingDeadlineAt ?? null,deadlineManagedBy:'QHDN',requiresReview:false,
      editLockCode:p.Status === 'DRAFT' ? null : window?.editLockCode ?? null,studentRegistrationWindow:window?.studentRegistrationWindow ?? null};
  });
}

export async function enterpriseWindows(params: Row, actor: Actor) {
  const p = pagination(params, ['academicPeriodId']);
  return readTransaction(async c => {
    await company(c, actor);
    const periodId=params.academicPeriodId === undefined ? null : positiveId(params.academicPeriodId, 'academicPeriodId');
    const {rows,total}=await postRepo.enterpriseWindowPage(c,periodId,p.limit,p.offset);
    return {items:rows.map(enterpriseWindowApi),total,page:p.page,limit:p.limit};
  });
}

export async function enterprisePosts(params: Row, actor: Actor) {
  const p = pagination(params, ['windowId','status','postId','positionId']);
  if (p.offset > 2147483647) throw invalid('Pagination exceeds allowed range.');
  return readTransaction(async c => {
    const own = await company(c, actor);
    const filters:Record<string,unknown>={};
    for(const key of ['windowId','postId','positionId'])if(params[key]!==undefined)filters[key]=positiveId(params[key],key);
    if(params.status!==undefined)filters.status=enumValue(params.status,['DRAFT','PENDING_REVIEW','REJECTED','PUBLISHED','CLOSED'],'status');
    const {rows,total,summary}=await postRepo.enterprisePostPage(c,own,filters,p.limit,p.offset);
    return {items:await postResponses(c,rows),total,page:p.page,limit:p.limit,
      summary:{totalPosts:total,totalPositions:summary.totalPositions,totalCapacity:Number(summary.totalCapacity),acceptedStudents:Number(summary.acceptedStudents),remainingSlots:Number(summary.remainingSlots)}};
  });
}

function positionsInput(value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) throw invalid('positions must contain 1 to 50 positions.');
  const seen = new Set<number>();
  return value.map(item => {
    const b = inputObject(item,['id','title','description','requiredSkills','preferredSkills','suitableMajors','otherRequirements','capacity','location','workMode']);
    const id = b.id === undefined ? null : positiveId(b.id,'positions.id');
    if (id && seen.has(id)) throw invalid('Duplicate position ID.');
    if (id) seen.add(id);
    if (typeof b.capacity !== 'number' || !Number.isInteger(b.capacity) || b.capacity < 0 || b.capacity > 2147483647) throw invalid('capacity must be a nonnegative 32-bit integer.');
    return {id,title:requiredText(b.title,'position.title',150),description:requiredText(b.description,'position.description',20000),
      ...requirementGroups(b),capacity:b.capacity,
      location:optionalText(b.location,'position.location',1000),workMode:b.workMode == null ? null : enumValue(b.workMode,['ONSITE','REMOTE','HYBRID'],'workMode')};
  });
}

export async function saveEnterprisePost(body: unknown, actor: Actor, id?: number) {
  const b = inputObject(body, id ? ['title','content','benefits','applicationInstructions','deadlineAt','positions','status'] : ['windowId','title','content','benefits','applicationInstructions','deadlineAt','positions','idempotencyKey','status']);
  const status = b.status === undefined ? 'DRAFT' : enumValue(b.status,['DRAFT','PUBLISHED'],'status');
  const positions = b.positions === undefined ? undefined : positionsInput(b.positions);
  if (!id && !positions) throw invalid('positions is required.');
  const key = b.idempotencyKey === undefined ? null : requiredText(b.idempotencyKey,'idempotencyKey',100);
  const hash = key ? createHash('sha256').update(JSON.stringify({windowId:b.windowId,title:b.title,content:b.content,
    benefits:b.benefits ?? null,applicationInstructions:b.applicationInstructions ?? null,positions,status})).digest('hex') : null;
  return writeTransaction(async c => {
    const own = await company(c,actor);
    // Keep the shared globally unique SubmissionKey constraint unchanged.
    const submissionKey = key ? `enterprise:${own}:${createHash('sha256').update(key).digest('hex')}` : null;
    // The academic transaction lock serializes retries, including concurrent requests.
    if (key) {
      // A late retry should not recreate a post that has since been deleted.
      const prior = await postRepo.priorSubmission(c,own,submissionKey!);
      if (prior) {
        if (prior.RequestHash !== hash || prior.CreatedBy !== actor.userId) throw invalid('Idempotency key belongs to a different request.',409,'IDEMPOTENCY_CONFLICT');
        return {...(await postResponses(c,[await ownPost(c,prior.PostID,own)]))[0],replayed:true};
      }
    }
    const before = id ? await ownPost(c,id,own,true) : null;
    if (positions && positions.length > Math.max(1, before?.positions.length ?? 0)) {
      throw invalid('Mỗi tin tuyển dụng mới chỉ có một vị trí. Hãy tạo tin riêng cho vị trí khác.', 400, 'RECRUITMENT_POST_SINGLE_POSITION');
    }
    const w = await windowRecord(c,positiveId(before?.WindowID ?? b.windowId,'windowId'));
    if (before && !isUnpublishedEnterpriseDraft(before)) throw invalid('Chỉ được chỉnh sửa hoặc công bố tin nháp chưa từng công bố.',409,'RECRUITMENT_POST_LOCKED');
    if ((!before || status === 'PUBLISHED') && !canCreateEnterprisePost(w)) {
      throw invalid('Chỉ tạo hoặc công bố tin tuyển dụng trong học kỳ đang diễn ra.',409,'RECRUITMENT_PERIOD_NOT_ACTIVE');
    }
    if (status === 'PUBLISHED') {
      assertOpen(w);
      assertRoundPhase(w,'POSTING');
      if (!w.CampaignID) await assertNoStudentRegistration(c,w.OJTSemesterID);
    }
    if(before&&await postRepo.postHasApplications(c,before.PostID))
      throw invalid('Tin đã có sinh viên ứng tuyển, không thể chỉnh sửa nội dung hoặc chỉ tiêu.',409,'RECRUITMENT_POST_HAS_APPLICATIONS');
    const title = requiredText(b.title ?? before?.Title,'title',500), content = requiredText(b.content ?? before?.Content,'content',30000);
    const benefits = b.benefits === undefined ? before?.Benefits ?? null : optionalText(b.benefits,'benefits',10000);
    const instructions = b.applicationInstructions === undefined ? before?.ApplicationInstructions ?? null : optionalText(b.applicationInstructions,'applicationInstructions',10000);
    // deadlineAt remains accepted for old clients, but never controls a stored deadline.
    const deadline = await recruitmentDeadline(c,w,before,status === 'PUBLISHED');
    if (positions && !positions.some(pos => pos.capacity > 0)) throw invalid('At least one position with positive capacity is required.');
    const row = await postRepo.savePost(c,id,id ? [title,content,benefits,instructions,deadline,id,status] : [title,content,benefits,instructions,deadline,own,w.OJTSemesterID,w.WindowID,actor.userId,submissionKey,hash,status]);
    const postId = row.PostID;
    if (positions) {
      const existing = await postRepo.lockedPositionsForPost(c,postId);
      const existingById = new Map(existing.map(pos => [pos.PositionID,pos]));
      // Preserve IDs, applications and placement history. Remove a position by setting capacity=0 when unused.
      if (existing.some(pos => !positions.some(p => p.id === pos.PositionID))) throw invalid('Keep existing position IDs; set capacity to zero to stop recruiting.');
      for (const pos of positions) {
        const saved = pos.id ? existingById.get(pos.id) : null;
        if (pos.id && !saved) throw invalid('Position does not belong to this post.',403,'POSITION_SCOPE_DENIED');
        if (pos.id) {
          if (saved!.shared) {
            if(pos.title!==saved!.Title||pos.description!==saved!.Description||pos.requiredSkills!==saved!.RequiredSkills||pos.preferredSkills!==saved!.PreferredSkills||pos.suitableMajors!==saved!.SuitableMajors||pos.otherRequirements!==saved!.OtherRequirements||pos.capacity!==saved!.Capacity||pos.location!==saved!.Location||pos.workMode!==saved!.WorkMode)
              throw invalid('Vị trí tiếp tục tuyển dùng chung chỉ tiêu và điều kiện trong kỳ; không đặt lại qua đợt bổ sung.',409,'POSITION_SHARED');
            continue;
          }
          // Recount confirmed placements after locking the position. Acceptance uses the
          // same academic transaction lock, so a concurrent acceptance cannot bypass this floor.
          const used = saved!.accepted;
          if (pos.capacity < used) throw invalid('Capacity cannot be lower than the number of accepted students.',409,'CAPACITY_BELOW_ACCEPTED');
          await postRepo.updatePosition(c,[pos.id,pos.title,pos.description,pos.requiredSkills,pos.preferredSkills,pos.suitableMajors,pos.otherRequirements,pos.capacity,pos.location,pos.workMode,pos.capacity-used]);
        } else {
          const inserted = await postRepo.createPosition(c,[own,w.OJTSemesterID,pos.title,pos.description,pos.requiredSkills,pos.preferredSkills,pos.suitableMajors,pos.otherRequirements,pos.capacity,pos.location,pos.workMode,status === 'PUBLISHED' ? 'OPEN' : 'CLOSED']);
          await postRepo.linkPosition(c,postId,inserted.PositionID,own,w.OJTSemesterID);
        }
      }
    }
    if (!positions && !before?.positions.some((pos:Row) => pos.capacity > 0)) throw invalid('At least one position with positive capacity is required.');
    if (await postRepo.hasArchivedPositions(c,postId))
      throw invalid('Archived or deleted recruitment positions cannot be published.',409,'POSITION_ARCHIVED');
    if (status === 'PUBLISHED') await postRepo.publishPositions(c,postId);
    const after = (await postResponses(c,[await ownPost(c,postId,own)]))[0];
    await audit(c,actor.userId,'RecruitmentPosts',postId,status === 'PUBLISHED' ? 'ENTERPRISE_PUBLISH' : id ? 'ENTERPRISE_UPDATE_DRAFT' : 'ENTERPRISE_CREATE_DRAFT',before ? postApi(before) : null,after);
    return after;
  },undefined,{advisoryLock:'academic-calendar'});
}

export async function deleteEnterprisePost(id: number, actor: Actor) {
  return writeTransaction(async c => {
    const own = await company(c,actor);
    const before = await ownPost(c,id,own,true);
    if (before.Status !== 'DRAFT') {
      throw invalid('Chỉ được xóa tin đang ở trạng thái nháp.',409,'RECRUITMENT_POST_DELETE_DENIED');
    }
    // A draft should not have applicants in the normal workflow. If stale data
    // exists, remove only records owned by this draft before deleting its links.
    await postRepo.deleteAssignmentsForPost(c,id);
    await postRepo.deleteCoordinationsForPost(c,id);
    await postRepo.deleteEventsForPost(c,id);
    await postRepo.deleteApplicationsForPost(c,id);
    const links = await postRepo.unlinkPositions(c,id);
    try {
      // The foreign key also removes any extraction of this post.
      await postRepo.deletePost(c,id);
    } catch (error) {
      if ((error as { code?: string }).code === '23503') {
        throw invalid('Tin đang được tham chiếu bởi đợt tuyển dụng khác.', 409, 'RECRUITMENT_POST_IN_USE');
      }
      throw error;
    }
    const positionIds = links.map(link => link.PositionID);
    if (positionIds.length) {
      // A position can be shared across rounds or have its own placement history.
      await postRepo.deleteUnreferencedPositions(c,positionIds);
      await closeUnusedPositions(c,positionIds);
    }
    await audit(c,actor.userId,'RecruitmentPosts',id,'ENTERPRISE_DELETE',null,{
      id, deleted:true, submissionKey:before.SubmissionKey, requestHash:before.RequestHash, createdBy:before.CreatedBy,
    });
    return {id,deleted:true};
  },undefined,{advisoryLock:'academic-calendar'});
}
