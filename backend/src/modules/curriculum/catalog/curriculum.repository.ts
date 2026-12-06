import { refreshProgramStudentSemesters } from '../../students/profiles/student-semester.repository';
import type { PoolClient } from 'pg';
import { query } from '../../../config/database';
import { enrichListRows } from '../../list-context/list-context.repository';
import type { CurriculumListFilters } from './curriculum-list.validation';

export const lookupCourses = async (c:PoolClient,ids:number[],codes:string[]) => (await c.query('SELECT "CourseID","CourseCode","CourseName" FROM "Courses" WHERE "CourseID"=ANY($1::int[]) OR upper("CourseCode")=ANY($2::text[])',[ids,codes])).rows;

export const lookupCourse = async (c:PoolClient,byId:boolean,value:number|string) => (await c.query(`SELECT "CourseID","CourseCode","CourseName" FROM "Courses" WHERE ${byId?'"CourseID"':'upper("CourseCode")'}=$1`,[value])).rows[0];

const metadataColumns = new Set(['ProgramCode', 'ProgramName', 'SpecializationID', 'TotalCredits', 'EffectiveYear', 'Version', 'Description', 'OjtPassScore']);

const metadataEntries = (fields: Record<string, unknown>) => {
  const entries = Object.entries(fields);
  if (entries.some(([key]) => !metadataColumns.has(key))) throw new Error('Unknown curriculum metadata field.');
  return entries;
};

export const specializationExists = async (client: PoolClient, id: unknown) =>
  Boolean((await client.query('SELECT 1 FROM "Specializations" WHERE "SpecializationID"=$1', [id])).rowCount);

export async function saveCurriculumMetadata(client: PoolClient, id: number, fields: Record<string, unknown>) {
  const entries = metadataEntries(fields);
  if (!entries.length) return;
  const values = entries.map(([, value]) => value);
  await client.query(`UPDATE "TrainingPrograms" SET ${entries.map(([key], index) => `"${key}"=$${index + 1}`).join(',')},"UpdatedAt"=now() WHERE "ProgramID"=$${values.length + 1}`, [...values, id]);
}

export async function createCurriculumMetadata(client: PoolClient, fields: Record<string, unknown>, actorId: number): Promise<number> {
  const entries = metadataEntries(fields);
  const values = entries.map(([, value]) => value);
  return (await client.query(`INSERT INTO "TrainingPrograms" (${entries.map(([key]) => `"${key}"`).join(',')},"CreatedBy","Status") VALUES (${entries.map((_, index) => `$${index + 1}`).join(',')},$${values.length + 1},'DRAFT') RETURNING "ProgramID"`, [...values, actorId])).rows[0].ProgramID;
}

export const saveCurriculumGradingPolicy = (client: PoolClient, id: number, scale: unknown, actorId: number) =>
  client.query(`INSERT INTO "AcademicGradingPolicies" ("ProgramID","GpaScale","RetakePolicy","ConfirmedBy") VALUES ($1,$2,'LATEST',$3) ON CONFLICT ("ProgramID") DO UPDATE SET "GpaScale"=EXCLUDED."GpaScale","RetakePolicy"='LATEST',"ConfirmedBy"=EXCLUDED."ConfirmedBy","ConfirmedAt"=now()`, [id, scale, actorId]);

export const createCurriculumCombo = async (client: PoolClient, id: number, combo: { code: string; name: string; selectionGroup: string | null; note: string | null }): Promise<number> =>
  (await client.query(`INSERT INTO "ProgramCombos" ("ProgramID","ComboCode","ComboName","SelectionGroup","Note") VALUES ($1,$2,$3,$4,$5) RETURNING "ProgramComboID"`, [id, combo.code, combo.name, combo.selectionGroup, combo.note])).rows[0].ProgramComboID;

export const curriculumSelect=`SELECT p."ProgramID" AS id,p."ProgramCode" AS code,p."ProgramName" AS name,(to_jsonb(p)->>'Version') AS version,p."SpecializationID" AS "majorId",s."SpecializationName" AS "majorName",s."SpecializationCode" AS "majorCode",p."TotalCredits"::float8 AS "totalCredits",(to_jsonb(p)->>'EffectiveYear')::int AS "effectiveYear",(to_jsonb(p)->>'Status') AS status,(to_jsonb(p)->>'PrerequisitesReviewed')::boolean AS "prerequisitesReviewed",(to_jsonb(p)->>'EquivalencesReviewed')::boolean AS "equivalencesReviewed",(to_jsonb(p)->>'CreatedBy')::int AS "createdBy",(to_jsonb(p)->>'CreatedAt') AS "createdAt",(to_jsonb(p)->>'UpdatedAt') AS "updatedAt",(to_jsonb(p)->>'PublishedBy')::int AS "publishedBy",(to_jsonb(p)->>'PublishedAt') AS "publishedAt",gp."GpaScale" AS "gpaScale",gp."RetakePolicy" AS "retakePolicy",eligibility."Credits"::float8 AS "eligibilityCredits",p."OjtPassScore"::float8 AS "ojtPassScore",ARRAY(SELECT linked."CohortCode" FROM "TrainingProgramCohorts" linked WHERE linked."ProgramID"=p."ProgramID" ORDER BY linked."CohortCode") AS "cohortCodes" FROM "TrainingPrograms" p LEFT JOIN "Specializations" s ON s."SpecializationID"=p."SpecializationID" LEFT JOIN "AcademicGradingPolicies" gp ON gp."ProgramID"=p."ProgramID" LEFT JOIN "ProgramEligibilityCredits" eligibility ON eligibility."ProgramID"=p."ProgramID"`;

export async function listCatalog(kind:'majors'|'courses'|'curricula',params:CurriculumListFilters) {
  const p=params.pagination,args:unknown[]=[],filters:string[]=[];
  const select=kind==='curricula'?curriculumSelect:kind==='majors'?`SELECT s."SpecializationID" AS id,s."SpecializationCode" AS code,s."SpecializationName" AS name,s."MajorID" AS "parentMajorId",m."MajorCode" AS "parentMajorCode",m."MajorName" AS "parentMajorName" FROM "Specializations" s JOIN "AcademicMajors" m ON m."MajorID"=s."MajorID"`:`SELECT "CourseID" AS id,"CourseCode" AS code,"CourseName" AS name,"Credits"::float8 AS "defaultCredits","IsOJTPrerequisite" AS "isOjtPrerequisite" FROM "Courses"`;
  if(params.search!==undefined){args.push(`%${params.search}%`);filters.push(`(code ILIKE $${args.length} OR name ILIKE $${args.length})`);}
  for(const key of ['status','majorId','parentMajorId'] as const)if(params[key]!==undefined){args.push(params[key]);filters.push(`"${key}"=$${args.length}`);}
  const row=(await query(`WITH catalog AS (${select}), filtered AS (SELECT * FROM catalog ${filters.length?'WHERE '+filters.join(' AND '):''}),paged AS (SELECT * FROM filtered ORDER BY id DESC LIMIT $${args.length+1} OFFSET $${args.length+2}) SELECT (SELECT count(*)::int FROM filtered) AS total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id DESC) FILTER (WHERE id IS NOT NULL),'[]'::jsonb) AS items FROM paged`,[...args,p.limit,p.offset])).rows[0];
  if(kind==='curricula'&&row.items.length){
    const details=(await query(`SELECT p."ProgramID" AS id,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',pc."ProgramCourseID",'courseId',pc."CourseID",'courseCode',c."CourseCode",
        'name',pc."CourseName",'credits',pc."Credits",'semester',pc."RecommendedSemester",'isRequired',pc."IsRequired",'entryKind',pc."EntryKind",'prerequisiteText',pc."PrerequisiteText")
        ORDER BY pc."RecommendedSemester",pc."ProgramCourseID") FROM "ProgramCourses" pc JOIN "Courses" c ON c."CourseID"=pc."CourseID" WHERE pc."ProgramID"=p."ProgramID"),'[]'::jsonb) AS courses,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',b."ProgramComboID",'code',b."ComboCode",'name',b."ComboName",'selectionGroup',b."SelectionGroup",'note',b."Note",'coursesReviewed',b."CoursesReviewed",
        'courses',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',cc."ComboCourseID",'courseId',cc."CourseID",'courseCode',c."CourseCode",'name',cc."CourseName",'credits',cc."Credits",'semester',cc."Semester",'prerequisiteText',cc."PrerequisiteText",'note',cc."Note") ORDER BY cc."ComboCourseID")
          FROM "ComboCourses" cc JOIN "Courses" c ON c."CourseID"=cc."CourseID" WHERE cc."ProgramComboID"=b."ProgramComboID"),'[]'::jsonb)) ORDER BY b."ProgramComboID")
        FROM "ProgramCombos" b WHERE b."ProgramID"=p."ProgramID"),'[]'::jsonb) AS combos,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('courseId',pc."CourseID",'groupCode',g."GroupCode",'minimumPassed',g."MinimumPassed",
        'prerequisiteCourseIds',COALESCE((SELECT jsonb_agg(m."CourseID" ORDER BY m."CourseID") FROM "ProgramPrerequisiteMembers" m WHERE m."GroupID"=g."GroupID"),'[]'::jsonb))
        ORDER BY g."GroupID") FROM "ProgramPrerequisiteGroups" g JOIN "ProgramCourses" pc ON pc."ProgramCourseID"=g."ProgramCourseID" WHERE g."ProgramID"=p."ProgramID"),'[]'::jsonb) AS prerequisites,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('sourceCourseId',e."SourceCourseID",'targetCourseId',e."TargetCourseID",'reason',e."Reason",'confirmedBy',e."ConfirmedBy",'confirmedAt',e."ConfirmedAt")
        ORDER BY e."SourceCourseID") FROM "ProgramCourseEquivalences" e WHERE e."ProgramID"=p."ProgramID"),'[]'::jsonb) AS equivalences
      FROM "TrainingPrograms" p WHERE p."ProgramID"=ANY($1::int[])`,[row.items.map((item:Record<string,any>)=>item.id)])).rows;
    const byId=new Map(details.map(item=>[item.id,item]));
    row.items=row.items.map((item:Record<string,any>)=>({...item,...byId.get(item.id)}));
  }
  return {...row,items:await enrichListRows({query},row.items),page:p.page,limit:p.limit};
}

export async function findCurriculumRecord(client:PoolClient,id:number) {
  const row=(await client.query(`${curriculumSelect} WHERE p."ProgramID"=$1`,[id])).rows[0];

  return row;
}

export async function combos(client:PoolClient,id:number) {
  return (await client.query(`SELECT b."ProgramComboID" AS id,b."ComboCode" AS code,b."ComboName" AS name,b."SelectionGroup" AS "selectionGroup",b."Note" AS note,b."CoursesReviewed" AS "coursesReviewed",COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c."ComboCourseID",'courseId',c."CourseID",'courseCode',catalog."CourseCode",'name',c."CourseName",'credits',c."Credits",'semester',c."Semester",'prerequisiteText',c."PrerequisiteText",'note',c."Note",'slotCourseIds',COALESCE((SELECT jsonb_agg(pc."CourseID" ORDER BY pc."CourseID") FROM "ProgramSlotOptions" opt JOIN "ProgramCourses" pc ON pc."ProgramCourseID"=opt."ProgramCourseID" WHERE opt."ComboCourseID"=c."ComboCourseID"),'[]'::jsonb)) ORDER BY c."ComboCourseID") FROM "ComboCourses" c JOIN "Courses" catalog ON catalog."CourseID"=c."CourseID" WHERE c."ProgramComboID"=b."ProgramComboID"),'[]'::jsonb) AS courses,COALESCE((SELECT jsonb_agg(jsonb_build_object('code',g."GroupCode",'minCourses',g."MinCourses",'maxCourses',g."MaxCourses",'courseIds',COALESCE((SELECT jsonb_agg(cc."CourseID" ORDER BY cc."CourseID") FROM "ComboCourseChoiceMembers" m JOIN "ComboCourses" cc ON cc."ComboCourseID"=m."ComboCourseID" WHERE m."ChoiceGroupID"=g."ChoiceGroupID"),'[]'::jsonb)) ORDER BY g."ChoiceGroupID") FROM "ComboCourseChoiceGroups" g WHERE g."ProgramComboID"=b."ProgramComboID"),'[]'::jsonb) AS "choiceGroups" FROM "ProgramCombos" b WHERE b."ProgramID"=$1 ORDER BY b."ProgramComboID"`,[id])).rows;
}

export async function loadCurriculumRelations(client:PoolClient,id:number) {

  const courses=(await client.query(`SELECT pc."ProgramCourseID" AS id,pc."CourseID" AS "courseId",c."CourseCode" AS "courseCode",pc."CourseName" AS name,pc."Credits"::float8 AS credits,pc."RecommendedSemester" AS semester,pc."IsRequired" AS "isRequired",pc."EntryKind" AS "entryKind",pc."PrerequisiteText" AS "prerequisiteText" FROM "ProgramCourses" pc JOIN "Courses" c ON c."CourseID"=pc."CourseID" WHERE pc."ProgramID"=$1 ORDER BY pc."RecommendedSemester",pc."ProgramCourseID"`,[id])).rows;
  const prerequisites=(await client.query(`SELECT pc."CourseID" AS "courseId",g."GroupCode" AS "groupCode",g."MinimumPassed" AS "minimumPassed",COALESCE(jsonb_agg(m."CourseID" ORDER BY m."CourseID") FILTER (WHERE m."CourseID" IS NOT NULL),'[]'::jsonb) AS "prerequisiteCourseIds" FROM "ProgramPrerequisiteGroups" g JOIN "ProgramCourses" pc ON pc."ProgramCourseID"=g."ProgramCourseID" LEFT JOIN "ProgramPrerequisiteMembers" m ON m."GroupID"=g."GroupID" WHERE g."ProgramID"=$1 GROUP BY pc."CourseID",g."GroupID" ORDER BY pc."CourseID",g."GroupCode"`,[id])).rows;
  const equivalences=(await client.query(`SELECT "SourceCourseID" AS "sourceCourseId","TargetCourseID" AS "targetCourseId","Reason" AS reason,"ConfirmedBy" AS "confirmedBy","ConfirmedAt" AS "confirmedAt" FROM "ProgramCourseEquivalences" WHERE "ProgramID"=$1 ORDER BY "SourceCourseID"`,[id])).rows;
  return {courses,prerequisites,combos:await combos(client,id),equivalences};
}

// Curriculum persistence operations share the caller transaction.
type Row=Record<string,any>;

export async function scopeCourses(client:PoolClient,id:number) {
  const program=(await client.query(`SELECT "ProgramCourseID" AS id,"CourseID" AS "courseId","Credits"::float8 AS credits,"RecommendedSemester" AS semester,"IsRequired" AS "isRequired","EntryKind" AS "entryKind" FROM "ProgramCourses" WHERE "ProgramID"=$1`,[id])).rows;
  const combo=(await client.query(`SELECT c."CourseID" AS "courseId",c."Semester" AS semester FROM "ComboCourses" c JOIN "ProgramCombos" b ON b."ProgramComboID"=c."ProgramComboID" WHERE b."ProgramID"=$1`,[id])).rows;
  return {program,combo};
}

export async function writeCourses(client:PoolClient,id:number,rows:Row[]) {
  const ids=rows.map(r=>r.courseId);
  // Keep stable ProgramCourseIDs for prerequisite/slot references on retained courses.
  await client.query('DELETE FROM "ProgramCourses" WHERE "ProgramID"=$1 AND NOT ("CourseID"=ANY($2::int[]))',[id,ids]);
  for(const r of rows)await client.query(`INSERT INTO "ProgramCourses" ("ProgramID","CourseID","CourseName","Credits","RecommendedSemester","IsRequired","EntryKind","PrerequisiteText") VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT ("ProgramID","CourseID") DO UPDATE SET "CourseName"=EXCLUDED."CourseName","Credits"=EXCLUDED."Credits","RecommendedSemester"=EXCLUDED."RecommendedSemester","IsRequired"=EXCLUDED."IsRequired","EntryKind"=EXCLUDED."EntryKind","PrerequisiteText"=EXCLUDED."PrerequisiteText"`,[id,r.courseId,r.name,r.credits,r.semester,r.isRequired,r.entryKind,r.prerequisiteText]);
  await refreshProgramStudentSemesters(client,id);
}

export async function writePrerequisites(client:PoolClient,id:number,rows:Row[]) {
  await client.query('DELETE FROM "ProgramPrerequisiteMembers" WHERE "ProgramID"=$1',[id]);await client.query('DELETE FROM "ProgramPrerequisiteGroups" WHERE "ProgramID"=$1',[id]);
  for(const r of rows) {
    const group=(await client.query(`INSERT INTO "ProgramPrerequisiteGroups" ("ProgramID","ProgramCourseID","GroupCode","MinimumPassed") SELECT $1,"ProgramCourseID",$3,$4 FROM "ProgramCourses" WHERE "ProgramID"=$1 AND "CourseID"=$2 RETURNING "GroupID"`,[id,r.courseId,r.groupCode,r.minimumPassed])).rows[0];
    for(const m of r.prerequisiteCourseIds)await client.query('INSERT INTO "ProgramPrerequisiteMembers" ("ProgramID","GroupID","CourseID") VALUES ($1,$2,$3)',[id,group.GroupID,m]);
  }
  await client.query('UPDATE "TrainingPrograms" SET "PrerequisitesReviewed"=true WHERE "ProgramID"=$1',[id]);
}

export async function writeEquivalences(client:PoolClient,id:number,rows:Row[],actorId:number) {
  await client.query('DELETE FROM "ProgramCourseEquivalences" WHERE "ProgramID"=$1',[id]);
  for(const r of rows)await client.query(`INSERT INTO "ProgramCourseEquivalences" ("ProgramID","SourceCourseID","TargetCourseID","ConfirmedBy","Reason") VALUES ($1,$2,$3,$4,$5)`,[id,r.sourceCourseId,r.targetCourseId,actorId,r.reason]);
  await client.query('UPDATE "TrainingPrograms" SET "EquivalencesReviewed"=true WHERE "ProgramID"=$1',[id]);
}

export async function writeComboCourses(client:PoolClient,id:number,comboId:number,value:Row) {
  await client.query('DELETE FROM "ProgramSlotOptions" WHERE "ProgramComboID"=$1',[comboId]);await client.query('DELETE FROM "ComboCourseChoiceMembers" WHERE "ProgramComboID"=$1',[comboId]);await client.query('DELETE FROM "ComboCourseChoiceGroups" WHERE "ProgramComboID"=$1',[comboId]);
  await client.query('DELETE FROM "ComboCourses" WHERE "ProgramComboID"=$1 AND NOT ("CourseID"=ANY($2::int[]))',[comboId,value.courses.map((c:Row)=>c.courseId)]);
  const courseMap=new Map<number,number>();
  for(const c of value.courses) {
    const row=(await client.query(`INSERT INTO "ComboCourses" ("ProgramComboID","CourseID","CourseName","Credits","Semester","PrerequisiteText","Note") VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT ("ProgramComboID","CourseID") DO UPDATE SET "CourseName"=EXCLUDED."CourseName","Credits"=EXCLUDED."Credits","Semester"=EXCLUDED."Semester","PrerequisiteText"=EXCLUDED."PrerequisiteText","Note"=EXCLUDED."Note" RETURNING "ComboCourseID"`,[comboId,c.courseId,c.name,c.credits,c.semester,c.prerequisiteText,c.note])).rows[0];
    courseMap.set(c.courseId,row.ComboCourseID);
    for(const slot of c.slotCourseIds)await client.query(`INSERT INTO "ProgramSlotOptions" ("ProgramID","ProgramCourseID","ProgramComboID","ComboCourseID") SELECT $1,"ProgramCourseID",$3,$4 FROM "ProgramCourses" WHERE "ProgramID"=$1 AND "CourseID"=$2`,[id,slot,comboId,row.ComboCourseID]);
  }
  for(const g of value.choiceGroups) {
    const group=(await client.query(`INSERT INTO "ComboCourseChoiceGroups" ("ProgramComboID","GroupCode","MinCourses","MaxCourses") VALUES ($1,$2,$3,$4) RETURNING "ChoiceGroupID"`,[comboId,g.code,g.minCourses,g.maxCourses])).rows[0];
    for(const course of g.courseIds)await client.query(`INSERT INTO "ComboCourseChoiceMembers" ("ProgramComboID","ChoiceGroupID","ComboCourseID") VALUES ($1,$2,$3)`,[comboId,group.ChoiceGroupID,courseMap.get(course)]);
  }
  await client.query('UPDATE "ProgramCombos" SET "CoursesReviewed"=true WHERE "ProgramComboID"=$1',[comboId]);
  await refreshProgramStudentSemesters(client,id);
}
