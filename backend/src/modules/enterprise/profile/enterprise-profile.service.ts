import { writeTransaction } from '../../../database/write-transaction';
import type { Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import type { Row } from '../../ojt-registration/windows/window.types';
import { audit } from '../../system/audit.repository';
import { lockEnterpriseProfile,saveEnterprisePositionTitle,saveEnterpriseProfile } from './enterprise-profile.repository';
import { readTransaction } from '../../../database/read-transaction';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { api } from '../../ojt-catalog/catalog.mapper';
import * as enterpriseRepo from './enterprise-profile.repository';

export async function updateEnterpriseProfile(body:unknown,actor:Actor){
 if(actor.roleCode!=='ENTERPRISE')throw invalid('Enterprise role required.',403,'FORBIDDEN');
 const fields:Record<string,[string,number]>={name:['Name',200],address:['Address',300],industry:['Industry',100],contactPersonName:['ContactPersonName',100],contactPhone:['ContactPhone',20],contactEmail:['ContactEmail',100]};
 const b=inputObject(body,['companyId','positionTitle',...Object.keys(fields)]),companyId=positiveId(b.companyId,'companyId');
 if(Object.keys(b).every(key=>key==='companyId'))throw invalid('Provide a profile field to update.');
 const text=(value:unknown,key:string,max:number,nullable=true)=>{
  if(nullable&&(value===null||value===''))return null;
  return requiredText(value,key,max);
 };
 const changes:Row={};
 for(const [key,[column,max]]of Object.entries(fields))if(b[key]!==undefined){
  changes[column]=text(b[key],key,max,key!=='name');
  if(key==='contactEmail'&&changes[column]!==null){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes[column]))throw invalid('Invalid contactEmail.');changes[column]=changes[column].toLowerCase();}
 }
 const title=b.positionTitle===undefined?undefined:text(b.positionTitle,'positionTitle',100);
 return writeTransaction(async c=>{
  const before=await lockEnterpriseProfile(c,companyId,actor.userId);
  if(!before)throw invalid('companyId does not belong to this active enterprise account.',403,'FORBIDDEN');
  await saveEnterpriseProfile(c,companyId,changes);
  if(title!==undefined)await saveEnterprisePositionTitle(c,companyId,actor.userId,title);
  const view=(row:Row)=>({id:row.EnterpriseID,code:row.EnterpriseCode,name:row.Name,address:row.Address,industry:row.Industry,contactPersonName:row.ContactPersonName,contactPhone:row.ContactPhone,contactEmail:row.ContactEmail,status:row.Status,createdAt:row.CreatedAt,representative:{id:row.EnterpriseUserID,userId:row.UserID,username:row.Username,fullName:row.FullName,email:row.Email,phone:row.Phone,positionTitle:row.PositionTitle}});
  const after=view({...before,...changes,PositionTitle:title===undefined?before.PositionTitle:title});
  await audit(c,actor.userId,'Enterprises',companyId,'UPDATE_OWN_PROFILE',view(before),after,'Enterprise self-service profile update');
  return after;
 });
}

export async function enterpriseProfile(actor: Actor) {
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c, actor);
    const company = await enterpriseRepo.companyRecord(c,companyId);
    const summary=await enterpriseRepo.companySummary(c,companyId);
    return {...api('companies', company),summary:{scope:'ALL_SEMESTERS',...summary}};
  });
}