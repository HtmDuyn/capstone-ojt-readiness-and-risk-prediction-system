import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { academicTransaction, audit } from '../academic/academic.repository';
import { recordRejected, saveHistory } from '../students/academic-import.service';
import { array, inputObject, requiredText, optionalText, metadata, unique, invalid, loadCourseLookup } from './curriculum.validation';
import { normalizeCourses, normalizeCombo, normalizePrerequisites, normalizeEquivalences, writeCourses, writeComboCourses, writePrerequisites, writeEquivalences, type Row } from './curriculum.structure';
import { comboMetadata, insertCombo, writeMetadata, publicationIssues, publicationIssuesForData } from './curriculum.service';
import { detail } from './curriculum.repository';
import type { ImportCommitHook } from '../imports/import.service';

async function prepare(client:PoolClient,body:unknown) {
  const b=inputObject(body,['idempotencyKey','sourceName','courseRefs','curriculum','courses','prerequisites','combos','equivalences']);
  const key=requiredText(b.idempotencyKey,'idempotencyKey',100),sourceName=optionalText(b.sourceName,'sourceName',150),meta=metadata(b.curriculum,false,true);
  const existing=(await client.query('SELECT 1 FROM "TrainingPrograms" WHERE upper("ProgramCode")=upper($1) LIMIT 1',[meta.fields.ProgramCode])).rowCount;
  if(existing)throw invalid('Mã khung chương trình đã tồn tại.',409,'CURRICULUM_CODE_EXISTS');
  if(meta.eligibilityCredits===undefined)throw invalid('eligibilityCredits is required for curriculum import.');
  if(!(await client.query('SELECT 1 FROM "Specializations" WHERE "SpecializationID"=$1',[meta.fields.SpecializationID])).rowCount)throw invalid('Unknown curriculum majorId.');
  const rawCourses=array(b.courses,'courses'),rawCombos=array(b.combos,'combos',100),rawEquivalences=array(b.equivalences,'equivalences');
  const refs=b.courseRefs;
  if(refs!==undefined && (!refs || typeof refs!=='object' || Array.isArray(refs)))throw invalid('Danh sách mã môn trong file không hợp lệ.');
  const refEntries=Object.entries((refs??{}) as Record<string,unknown>);
  if(refEntries.length>500 || refEntries.some(([id,code])=>!Number.isSafeInteger(Number(id)) || Number(id)<1 || String(Number(id))!==id || typeof code!=='string' || !code.trim() || code.trim().length>20))throw invalid('Danh sách mã môn trong file không hợp lệ.');
  const lookup=await loadCourseLookup(client,[...rawCourses,...rawCombos.flatMap(value=>value && typeof value==='object' && !Array.isArray(value) && Array.isArray((value as Row).courses)?(value as Row).courses:[]),...rawEquivalences.map(value=>value && typeof value==='object' && !Array.isArray(value)?{courseId:(value as Row).sourceCourseId}:null),...refEntries.map(([,code])=>({courseCode:code}))]);
  const resolveRef=(id:unknown):number=>{
    if(refs===undefined)return Number(id);
    const code=(refs as Record<string,string>)[String(id)];
    const course=code && lookup.get(`code:${code.trim().toUpperCase()}`);
    if(!course)throw invalid(`Không tìm thấy môn ${code??id} trong danh mục môn học.`,400,'COURSE_NOT_FOUND');
    return course.CourseID;
  };
  const mappedCombos=refs===undefined?rawCombos:rawCombos.map(value=>{
    if(!value || typeof value!=='object' || Array.isArray(value))return value;
    const combo=value as Row;
    return {...combo,courses:Array.isArray(combo.courses)?combo.courses.map((course:unknown)=>course && typeof course==='object' && !Array.isArray(course) && Array.isArray((course as Row).slotCourseIds)?{...course,slotCourseIds:(course as Row).slotCourseIds.map(resolveRef)}:course):combo.courses,choiceGroups:Array.isArray(combo.choiceGroups)?combo.choiceGroups.map((group:unknown)=>group && typeof group==='object' && !Array.isArray(group) && Array.isArray((group as Row).courseIds)?{...group,courseIds:(group as Row).courseIds.map(resolveRef)}:group):combo.choiceGroups};
  });
  const mappedPrerequisites=refs===undefined?b.prerequisites:array(b.prerequisites,'prerequisites',1000).map(value=>value && typeof value==='object' && !Array.isArray(value)?{...value,courseId:resolveRef((value as Row).courseId),prerequisiteCourseIds:Array.isArray((value as Row).prerequisiteCourseIds)?(value as Row).prerequisiteCourseIds.map(resolveRef):(value as Row).prerequisiteCourseIds}:value);
  const mappedEquivalences=refs===undefined?rawEquivalences:rawEquivalences.map(value=>value && typeof value==='object' && !Array.isArray(value)?{...value,sourceCourseId:resolveRef((value as Row).sourceCourseId),targetCourseId:resolveRef((value as Row).targetCourseId)}:value);
  const courses=await normalizeCourses(client,rawCourses,lookup),combos:Row[]=[];
  for(const raw of mappedCombos) {
    const c=inputObject(raw,['code','name','selectionGroup','note','courses','choiceGroups']);
    const m=comboMetadata({code:c.code,name:c.name,selectionGroup:c.selectionGroup,note:c.note});
    combos.push({...m,...await normalizeCombo(client,{courses:c.courses,choiceGroups:c.choiceGroups},courses,lookup)});
  }
  unique(combos.map(c=>c.code),'combo code');
  const comboCourses=combos.flatMap(c=>c.courses),prerequisites=normalizePrerequisites(mappedPrerequisites,courses,comboCourses),equivalences=await normalizeEquivalences(client,mappedEquivalences,courses,comboCourses,lookup);
  const publication=await publicationIssuesForData(client,{
    majorId:meta.fields.SpecializationID,effectiveYear:meta.fields.EffectiveYear,
    totalCredits:meta.fields.TotalCredits,gpaScale:meta.gpaScale,retakePolicy:'LATEST',
    prerequisitesReviewed:true,equivalencesReviewed:true,courses,prerequisites,equivalences,
    combos:combos.map(combo=>({...combo,coursesReviewed:true})),
  },lookup,true);
  if(publication.issues.length)throw Object.assign(invalid('Khung chương trình chưa đủ điều kiện công bố: '+publication.issues.join('; '),422,'CURRICULUM_PUBLICATION_INVALID'),{issues:publication.issues});
  return {key,sourceName,curriculum:b.curriculum,eligibilityCredits:meta.eligibilityCredits,courses,combos,prerequisites,equivalences};
}
export async function importCurriculum(body:unknown,actorId:number,preview:boolean,onCommit?:ImportCommitHook) {
  try {
    const b=inputObject(body,['idempotencyKey','sourceName','courseRefs','curriculum','courses','prerequisites','combos','equivalences']);
    const key=requiredText(b.idempotencyKey,'idempotencyKey',100),hash=createHash('sha256').update(JSON.stringify({sourceName:b.sourceName??null,courseRefs:b.courseRefs??null,curriculum:b.curriculum,courses:b.courses,prerequisites:b.prerequisites,combos:b.combos,equivalences:b.equivalences})).digest('hex');
    return await academicTransaction(async client=>{
      if(!preview){const old=(await client.query(`SELECT * FROM "AcademicImportBatches" WHERE "Kind"='CURRICULUM' AND "Status"='COMPLETED' AND "IdempotencyKey"=$1`,[key])).rows[0];if(old){if(old.PayloadHash!==hash||old.ImportedBy!==actorId)throw invalid('Idempotency key belongs to another payload or actor.',409,'IMPORT_CONFLICT');const result={...old.Summary,batchId:old.BatchID,replayed:true};if(onCommit)await onCommit(client,result);return result;}}
      const p=await prepare(client,body);
      const summary={courseCount:p.courses.length,comboCount:p.combos.length,prerequisiteGroupCount:p.prerequisites.length,equivalenceCount:p.equivalences.length,canCommit:true,action:'CREATE',curriculumId:null,status:'PUBLISHED'};
      if(preview)return {...summary,preview:true,normalized:p};
      const id=await writeMetadata(client,p.curriculum,actorId,undefined,true);
      await client.query(`INSERT INTO "ProgramEligibilityCredits" ("ProgramID","Credits") VALUES ($1,$2) ON CONFLICT ("ProgramID") DO UPDATE SET "Credits"=EXCLUDED."Credits"`,[id,p.eligibilityCredits]);
      await client.query('DELETE FROM "ProgramSlotOptions" WHERE "ProgramID"=$1',[id]);
      await writePrerequisites(client,id,[]);
      await writeCourses(client,id,p.courses);
      for(const c of p.combos){
        const comboId=await insertCombo(client,id,c);
        await writeComboCourses(client,id,comboId,c);
      }
      await writePrerequisites(client,id,p.prerequisites);await writeEquivalences(client,id,p.equivalences,actorId);
      const publication=await publicationIssues(client,id,true);
      if(publication.issues.length)throw Object.assign(invalid('Khung chương trình chưa đủ điều kiện công bố: '+publication.issues.join('; '),422,'CURRICULUM_PUBLICATION_INVALID'),{issues:publication.issues});
      await client.query(`UPDATE "TrainingPrograms" SET "Status"='PUBLISHED',"PublishedBy"=$2,"PublishedAt"=now(),"UpdatedAt"=now() WHERE "ProgramID"=$1`,[id,actorId]);
      const after=await detail(client,id);await audit(client,actorId,'TrainingPrograms',id,'IMPORT_CURRICULUM',null,after);
      const result={...summary,curriculumId:id,status:'PUBLISHED'};
      const batchId=await saveHistory(client,{kind:'CURRICULUM',key,hash,sourceName:p.sourceName,status:'COMPLETED',summary:result,curriculumId:id},actorId,[{raw:p,normalized:{curriculumId:id},status:'IMPORTED'}]);
      const committed={...result,batchId,replayed:false};
      if(onCommit)await onCommit(client,committed);
      return committed;
    });
  }catch(error:any){
    if(error.code==='23505' && (error.constraint==='UQ_Curriculum_ProgramCode_CI' || error.constraint==='TrainingPrograms_ProgramCode_key'))error=invalid('Mã khung chương trình đã tồn tại.',409,'CURRICULUM_CODE_EXISTS');
    if(preview && error.statusCode && error.statusCode<500)return {preview:true,canCommit:false,errors:[{code:error.errorCode??'INVALID_CURRICULUM_IMPORT',message:error.message}]};
    if(!preview){try{error.importBatchId=await recordRejected(body,actorId,'CURRICULUM',error);}catch{console.error('Could not persist rejected curriculum import history.');}}
    throw error;
  }
}
