import { inputError as invalid } from '../../../shared/errors';
import { enumValue,inputObject,optionalText,positiveId,requiredText,score } from '../../../shared/validation/primitives';
import { audit } from '../../system/audit.repository';
import { academicTransaction } from '../academic-transaction.service';
import * as pathwayRepo from '../calendar/pathway.repository';
import { actualPeriod,dayString,periodBounds } from '../calendar/pathway.service';
import * as gradeMappingRepo from './grade-mapping.repository';

function gradeBands(value:unknown,scale:number) {
 if(!Array.isArray(value)||!value.length||value.length>30)throw invalid('gradeBands must contain 1–30 explicitly configured bands.');
 const bands=value.map(v=>{const b=inputObject(v,['minimumScore','outcome','gradePoints','grade']),minimum=score(b.minimumScore,10,'minimumScore');if(minimum===null)throw invalid('minimumScore is required.');const gp=score(b.gradePoints,4,'gradePoints');if(scale===4&&gp===null)throw invalid('Every band requires gradePoints for GPA scale 4.');return {minimumScore:minimum,outcome:enumValue(b.outcome,['PASSED','FAILED'],'outcome'),gradePoints:gp,grade:optionalText(b.grade,'grade',2)};}).sort((a,b)=>a.minimumScore-b.minimumScore);
 if(bands[0].minimumScore!==0||new Set(bands.map(b=>b.minimumScore)).size!==bands.length)throw invalid('Bands must start at 0 and have distinct minimum scores.');return bands;
}

export async function saveGradeMapping(programId:number,semesterId:number,body:unknown,actor:number) {
 const b=inputObject(body,['courseId','academicPeriodId','gradeBands','reason']),courseId=positiveId(b.courseId,'courseId'),periodId=positiveId(b.academicPeriodId,'academicPeriodId'),reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
 const program=await gradeMappingRepo.mappingProgram(c,programId);if(!program)throw invalid('Curriculum not found.',404);
 if((program.Status!=null&&program.Status!=='PUBLISHED')||!program.GpaScale)throw invalid('A published curriculum with an explicit GPA scale is required.',409);
 const term=await pathwayRepo.ojtSemester(c,semesterId);if(!term)throw invalid('OJT semester not found.',404);
 if(!await gradeMappingRepo.mappedOjt202Course(c,programId,courseId))throw invalid('The grade mapping must use curriculum course OJT202 in semester 6.');
 const period=await actualPeriod(c,periodId);if(period.AcademicYearID!==term.AcademicYearID||(term.StartDate&&periodBounds(period).end<=new Date(dayString(term.StartDate)+'T00:00:00+07:00')))throw invalid('Grade period must belong to the OJT academic year and must not end before OJT starts.');
 const bands=gradeBands(b.gradeBands,program.GpaScale),before=await gradeMappingRepo.gradeMappingForUpdate(c,programId,semesterId);
 if(before&&await gradeMappingRepo.mappingUsed(c,before.MappingID))throw invalid('A mapping used by an official OJT result is immutable.',409,'OJT_GRADE_MAPPING_IN_USE');
 const after=await gradeMappingRepo.saveGradeMapping(c,programId,semesterId,courseId,periodId,bands,reason,actor);
 await audit(c,actor,'ProgramOJTGradeMappings',after.MappingID,'SET_OJT_GRADE_MAPPING',before,after,reason);return after;
 });
}
