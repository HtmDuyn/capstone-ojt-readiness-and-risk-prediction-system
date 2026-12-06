import bcrypt from 'bcryptjs';
import { createHash,randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import { frontendLoginUrl } from '../../../config/frontend';
import { transaction } from '../../../database/transaction';
import { accountEmail } from '../../../shared/account-email';
import { markImportedPassedOjt202 } from '../../eligibility/official-results/frontend-results.service';
import { recordRejected,safeRow,saveHistory } from '../../students/imports/academic-import.service';
import { importAcademicProfile } from '../../students/imports/complete-import.service';
import { deliverAccountEmailsNow } from '../email-delivery/account-email-delivery.service';
import { emailKey,encryptEmail } from '../email-delivery/email.crypto';
import { assignEnterpriseCodes } from './enterprise-code';
import { createAccountImportBatch,createImportedEnterprise,createImportedStudent,createImportedUser,findAcademicImportBatchId,findAccountImportBatch,findActiveImportActorRole,findEnterpriseIdentities,findStudentIdentities,findUserIdByEmail,linkImportedEnterpriseUser,lockImportResources,notifyImportedAccount,queueImportedAccountEmail,recordAccountImportRow,updateImportedUserName,usernameExists } from './import.repository';
import { fail,validateImport } from './import.validation';
import { existingImportCourseCodes } from './import.repository';

export type ImportCommitHook=(client:PoolClient,result:Record<string,any>)=>Promise<void>;

export async function importAccounts(body: unknown, actorId: number, preview = false,onCommit?:ImportCommitHook) {
  let result;
  try {
    result = await performAccountImport(body,actorId,preview,onCommit);
  }
  catch(error:any) {
    if (!preview && (body as any)?.kind==='STUDENT') {
      try { error.importBatchId=await recordRejected(body,actorId,'STUDENT',error); }
      catch { console.error('Could not persist rejected student import history.'); }
    }
    throw error;
  }
  if (!preview && result.created > 0 && (body as any)?.kind !== 'STUDENT') {
    const emailDelivery = await deliverAccountEmailsNow({ batchId: result.batchId });
    return { ...result, emailDelivery };
  }
  return result;
}

async function performAccountImport(body: unknown, actorId: number, preview = false,onCommit?:ImportCommitHook) {
  const input = validateImport(body);
  const payloadHash = createHash('sha256').update(JSON.stringify({ kind: input.kind, windowId: input.windowId, rows: input.rows })).digest('hex');
  let commit = !preview;
  try {
    return await transaction(async client => {
      const actorRole=await findActiveImportActorRole(client,actorId);
      if(!actorRole || !(input.kind==='ENTERPRISE'?actorRole==='OJT_COORD':['ADMIN','ACADEMIC'].includes(actorRole)))throw fail('This role cannot import the requested account type.',403,'FORBIDDEN');
      // Serialize identity checks and recruitment writes, including repeated batches in one intake.
      await lockImportResources(client);
      const old = await findAccountImportBatch(client,input.idempotencyKey);
      if (old) {
        if (old.PayloadHash !== payloadHash || old.ImportedBy !== actorId) throw fail('Idempotency key already used for a different import.', 409);
        const academicImportId=input.kind==='STUDENT' ? await findAcademicImportBatchId(client,old.BatchID) : undefined;
        const result={ ...old.Summary, batchId: old.BatchID, academicImportId, replayed: true };
        if(onCommit&&!preview)await onCommit(client,result);else commit=false;
        return result;
      }
      if (input.kind === 'ENTERPRISE') await assignEnterpriseCodes(client, input.rows);
      if (input.kind === 'STUDENT') {
        const rows = input.rows.map((row, index) => ({
          rowNumber: index + 1,
          studentCode: row.code,
          courseCodes: Array.isArray(row.academic?.courseResults)
            ? [...new Set<string>(row.academic.courseResults.flatMap((result: any) =>
              typeof result?.courseCode === 'string' && result.courseCode.trim()
                ? [result.courseCode.trim().toUpperCase()] : []))]
            : [],
        }));
        const codes = [...new Set(rows.flatMap(row => row.courseCodes))];
        const existing = new Set(codes.length ? await existingImportCourseCodes(client, codes) : []);
        const issues = rows.map(row => ({ ...row, courseCodes: row.courseCodes.filter(code => !existing.has(code)) }))
          .filter(row => row.courseCodes.length);
        if (issues.length) {
          throw Object.assign(fail(issues.map(issue =>
            `Dòng ${issue.rowNumber}: Sinh viên ${issue.studentCode}, mã môn không tồn tại: ${issue.courseCodes.join(', ')}.`
          ).join('\n'), 422, 'COURSE_CODE_NOT_FOUND'), { issues });
        }
      }
      const plans: { row: typeof input.rows[number]; userId?: number; entityId?: number; action: string; academicSummary?: Awaited<ReturnType<typeof importAcademicProfile>> }[] = [];
      for (let i = 0; i < input.rows.length; i++) {
        const row = input.rows[i];
        if (input.kind === 'STUDENT') {
          // Email identifies the account; imports must preserve its student code.
          const identities = await findStudentIdentities(client,row.code,row.email);
          const emailMatch = identities.find(identity => identity.Email.toLowerCase() === row.email);
          if (emailMatch?.RoleCode === 'STUDENT' && emailMatch.entity_id && !emailMatch.DeletedAt
            && String(emailMatch.StudentCode).trim().toUpperCase() !== row.code)
            throw fail(`Dòng ${i+1}: Sai MSSV. Email ${row.email} đã tồn tại trên hệ thống nhưng MSSV ${row.code} không khớp với MSSV đã đăng ký.`,409,'STUDENT_CODE_MISMATCH');
          if (new Set(identities.map(identity=>identity.UserID)).size > 1)
            throw fail(`Dòng ${i+1}: MSSV và email thuộc các tài khoản khác nhau.`,409,'IDENTITY_CONFLICT');
          const match=identities[0];
          if (match && (match.RoleCode!=='STUDENT' || !match.entity_id || match.Email.toLowerCase()!==row.email || match.DeletedAt))
            throw fail(`Dòng ${i+1}: Email hoặc MSSV đã được sử dụng bởi tài khoản không phù hợp để cập nhật sinh viên.`,409,'IDENTITY_CONFLICT');
          if (!match && await usernameExists(client,`student_${row.code}`))
            throw fail(`Row ${i+1}: username already exists.`,409,'IDENTITY_CONFLICT');
          plans.push({row,userId:match?.UserID,entityId:match?.entity_id,action:match?'UPDATED':'CREATED'});
          continue;
        }
        const existing = await findEnterpriseIdentities(client,row.code,row.email);
        if (input.kind === 'ENTERPRISE' && new Set(existing.map(r=>r.entity_id)).size>1) throw fail(`Row ${i+1}: enterprise code and email identify different enterprises.`,409,'IDENTITY_CONFLICT');
        const match = existing.find(r => r.Email?.toLowerCase() === row.email) ?? existing[0];
        if (input.kind === 'ENTERPRISE' && match) {
          if (!match.UserID || match.RoleCode !== 'ENTERPRISE' || match.DeletedAt || match.EnterpriseStatus!=='ACTIVE' || match.UserStatus!=='ACTIVE') throw fail(`Row ${i + 1}: existing enterprise has no active enterprise account.`,409,'IDENTITY_CONFLICT');
          if (match.Email.toLowerCase()!==row.email) throw fail(`Row ${i+1}: enterprise code is already linked to another email.`,409,'IDENTITY_CONFLICT');
          throw fail(`Row ${i+1}: enterprise account already exists; existing profiles and credentials are preserved.`,409,'ENTERPRISE_ACCOUNT_EXISTS');
        }
        if (match?.UserID && (match.RoleCode !== input.kind || match.Email.toLowerCase() !== row.email)) throw fail(`Row ${i + 1}: account email/role does not match existing identity.`, 409, 'IDENTITY_CONFLICT');
        const emailUserId = await findUserIdByEmail(client,row.email);
        if (emailUserId && emailUserId !== match?.UserID) throw fail(`Row ${i + 1}: email belongs to another account.`, 409, 'IDENTITY_CONFLICT');
        const username = `${input.kind.toLowerCase()}_${row.code}`;
        if (!match?.UserID && await usernameExists(client,username)) throw fail(`Row ${i + 1}: username already exists.`, 409);
        plans.push({ row, userId: match?.UserID, entityId: match?.entity_id, action: match?.UserID ? 'UPDATED' : 'CREATED' });
      }
      if(input.kind==='ENTERPRISE' && new Set(plans.map(p=>p.entityId??p.row.email)).size!==plans.length)throw fail('Each enterprise may appear only once per batch; combine its positions.',409,'IDENTITY_CONFLICT');
      const summary = { created: plans.filter(p => p.action === 'CREATED').length, updated: plans.filter(p => p.action === 'UPDATED').length, total: plans.length };
      if (preview && input.kind === 'ENTERPRISE') {
        commit=false;
        return { ...summary, preview: true, rows: plans.map((p, i) => ({ rowNumber: i + 1, code: p.row.code, action: p.action })) };
      }
      if (summary.created && !preview) {
        emailKey();
        frontendLoginUrl();
      }
      const batchId = await createAccountImportBatch(client,input,payloadHash,actorId,summary);
      // Preview writes are rolled back. Reuse one valid hash instead of running
      // the expensive password KDF for every account that will not be kept.
      const previewPasswordHash = preview && plans.some(p => !p.userId) ? await bcrypt.hash(randomBytes(18).toString('base64url'), 12) : undefined;
      for (let i = 0; i < plans.length; i++) {
        const p = plans[i], row = p.row;
        if (!p.userId) {
          const password = preview ? '' : randomBytes(18).toString('base64url');
          const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
          const hash = previewPasswordHash ?? await bcrypt.hash(password, 12);
          const userId = await createImportedUser(client,input.kind,row,hash,expiresAt);
          if (!userId) throw fail('Required role is missing.', 503);
          p.userId = userId;
          if (!preview) {
          const payload = encryptEmail(accountEmail({ fullName: row.fullName, email: row.email,
            username: `${input.kind.toLowerCase()}_${row.code}`, roleCode: input.kind, code: row.code,
            companyName: row.name, temporary: { password, expiresAt } }));
          await queueImportedAccountEmail(client,p.userId,row.email,payload,expiresAt);
          await notifyImportedAccount(client,p.userId);
          }
        }
        if (input.kind === 'STUDENT') {
          if (!p.entityId) p.entityId = await createImportedStudent(client,p.userId,row.code);
          await updateImportedUserName(client,p.userId,row.fullName);
          p.academicSummary=await importAcademicProfile(client,p.entityId!,row.academic,actorId);
        } else {
          if (!p.entityId) {
            const contactPersonName = row.contactPersonName ?? (row.fullName.length <= 100 ? row.fullName : null);
            p.entityId = await createImportedEnterprise(client,row,contactPersonName);
          }
          // Provision only the enterprise identity; recruitment is managed by the enterprise.
          await linkImportedEnterpriseUser(client,p.userId,p.entityId);
        }
        await recordAccountImportRow(client,batchId,i+1,row,p.userId,p.action);
      }
      let academicImportId:string|undefined;
      if (preview) {
        commit=false;
        return {...summary,preview:true,rows:plans.map((p,i)=>({rowNumber:i+1,code:p.row.code,action:p.action,...p.academicSummary}))};
      }
      if (input.kind==='STUDENT') academicImportId=await saveHistory(client,{kind:'STUDENT',key:input.idempotencyKey,hash:payloadHash,status:'COMPLETED',summary,sourceAccountBatchId:batchId},actorId,plans.map(p=>({raw:safeRow(p.row,'STUDENT'),normalized:{userId:p.userId,action:p.action,...p.academicSummary},status:'IMPORTED'})));
      const completedOjt202Count = input.kind === 'STUDENT'
        ? await markImportedPassedOjt202(client, actorId, batchId, plans.map(plan => plan.entityId!)) : 0;
      const result={ ...summary, batchId, academicImportId, completedOjt202Count, replayed: false };
      if(onCommit)await onCommit(client,result);
      return result;
    }, undefined, { commit: () => commit, unavailableError: () => fail('Database is not configured.',503) });
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw fail('Duplicate account, import or recruitment code.', 409, 'IMPORT_CONFLICT');
    if ((error as { code?: string }).code === '23514') {
      if ((body as any)?.kind === 'ENTERPRISE') {
        if ((error as { constraint?: string }).constraint === 'AccountImportBatches_check')
          throw fail('Database chưa đồng bộ schema import tài khoản doanh nghiệp. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'ENTERPRISE_ACCOUNT_MIGRATION_REQUIRED');
        throw fail('Thông tin tài khoản doanh nghiệp không đáp ứng ràng buộc dữ liệu.',422,'INVALID_ENTERPRISE_ACCOUNT');
      }
      throw fail((error as Error).message, 422, 'INVALID_STUDY_HISTORY');
    }
    throw error;
  }
}
