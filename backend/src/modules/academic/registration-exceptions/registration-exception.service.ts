import { inputError as invalid } from '../../../shared/errors';
import { inputObject,requiredText } from '../../../shared/validation/primitives';
import { audit } from '../../system/audit.repository';
import { academicTransaction } from '../academic-transaction.service';
import * as registrationExceptionRepo from './registration-exception.repository';

export async function saveRegistrationExceptions(_windowId:number,_body:unknown,_actor:number) {
 throw invalid('OJT registration is allowed from relative semester 6 onward; delayed students do not need a semester exception.',409,'OJT_MINIMUM_SEMESTER_REQUIRED');
}

export async function revokeRegistrationException(windowId:number,id:number,body:unknown,actor:number) {
 const b=inputObject(body,['reason']),reason=requiredText(b.reason,'reason',2000);return academicTransaction(async c=>{
 const before=await registrationExceptionRepo.registrationExceptionForUpdate(c,id,windowId);if(!before)throw invalid('Exception not found.',404);
 if(before.RevokedAt)return before;
 const after=await registrationExceptionRepo.revokeRegistrationException(c,id,actor,reason);await audit(c,actor,'OJTRegistrationExceptions',id,'REVOKE',before,after,reason);return after;
 });
}
