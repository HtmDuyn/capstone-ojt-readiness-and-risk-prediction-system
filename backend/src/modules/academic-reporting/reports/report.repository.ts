import type { PoolClient,QueryResult } from 'pg';
import { resultSelect } from '../../students/course-results/course-result.repository';

export type Row=Record<string,any>;

// Shared projections keep the single-scope and batched readers identical.
const sourceSql = {
 term: () => 'SELECT * FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',
 periods: () => 'SELECT * FROM "AcademicPeriods" ORDER BY "AcademicPeriodID"',
 students: (lockSource: boolean) => `SELECT s."StudentID",s."ProgramID",s."Status",u."Status" AS "AccountStatus",s."StudentCode",s."UserID",u."FullName",u."Email",p."CohortID",p."GroupCode",t."SpecializationID" AS "MajorID" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=s."ProgramID" WHERE s."Status"='ACTIVE' AND u."Status"='ACTIVE' AND ($1::int IS NULL OR s."ProgramID"=$1) AND ($2::int IS NULL OR p."CohortID"=$2) AND ($3::int IS NULL OR t."SpecializationID"=$3) AND ($4::text IS NULL OR p."GroupCode"=$4) AND ($5::int IS NULL OR EXISTS(SELECT 1 FROM "StudentComboSelections" cs WHERE cs."StudentID"=s."StudentID" AND cs."ProgramID"=s."ProgramID" AND cs."ProgramComboID"=$5 AND cs."ConfirmedAt" IS NOT NULL)) AND ($6::int[] IS NULL OR s."StudentID"=ANY($6)) ORDER BY s."StudentID" LIMIT 20001${lockSource?' FOR SHARE OF s,u':''}`,
 programs: () => 'SELECT * FROM "TrainingPrograms" WHERE "ProgramID"=ANY($1::int[])',
 courses: () => `SELECT pc.*,co."CourseCode" FROM "ProgramCourses" pc JOIN "Courses" co ON co."CourseID"=pc."CourseID" WHERE pc."ProgramID"=ANY($1::int[]) ORDER BY pc."ProgramCourseID"`,
 attempts: () => `${resultSelect} WHERE r."StudentID"=ANY($1::int[]) ORDER BY r."ResultID"`,
 aliases: () => 'SELECT * FROM "ProgramCourseEquivalences" WHERE "ProgramID"=ANY($1::int[]) ORDER BY "SourceCourseID"',
 policies: () => 'SELECT * FROM "AcademicGradingPolicies" WHERE "ProgramID"=ANY($1::int[])',
 placements: () => 'SELECT * FROM "StudentAcademicPlacements" WHERE "StudentID"=ANY($1::int[])',
 selections: () => `SELECT sc.*,COALESCE((SELECT jsonb_agg(choice."ComboCourseID" ORDER BY choice."ComboCourseID") FROM "StudentComboCourseSelections" choice WHERE choice."SelectionID"=sc."SelectionID"),'[]'::jsonb) AS choices FROM "StudentComboSelections" sc WHERE sc."StudentID"=ANY($1::int[]) ORDER BY sc."SelectionID"`,
 options: () => `SELECT sc."StudentID",sc."ProgramID",opt."ProgramCourseID",cc."CourseID",cc."Credits" FROM "StudentComboSelections" sc JOIN "StudentComboCourseSelections" choice ON choice."SelectionID"=sc."SelectionID" JOIN "ComboCourses" cc ON cc."ComboCourseID"=choice."ComboCourseID" JOIN "ProgramSlotOptions" opt ON opt."ProgramID"=sc."ProgramID" AND opt."ProgramComboID"=sc."ProgramComboID" AND opt."ComboCourseID"=cc."ComboCourseID" WHERE sc."StudentID"=ANY($1::int[]) AND sc."ConfirmedAt" IS NOT NULL`,
 invalidGroups: () => `SELECT sc."StudentID",g."ChoiceGroupID" FROM "StudentComboSelections" sc JOIN "ComboCourseChoiceGroups" g ON g."ProgramComboID"=sc."ProgramComboID" LEFT JOIN "ComboCourseChoiceMembers" m ON m."ChoiceGroupID"=g."ChoiceGroupID" LEFT JOIN "StudentComboCourseSelections" ch ON ch."SelectionID"=sc."SelectionID" AND ch."ComboCourseID"=m."ComboCourseID" WHERE sc."StudentID"=ANY($1::int[]) AND sc."ConfirmedAt" IS NOT NULL GROUP BY sc."StudentID",g."ChoiceGroupID",g."MinCourses",g."MaxCourses" HAVING count(ch."ComboCourseID")<g."MinCourses" OR count(ch."ComboCourseID")>g."MaxCourses"`,
 weights: () => `SELECT co."ProgramID",co."ComboCode",cc."CourseID",cc."Credits" FROM "ComboCourses" cc JOIN "ProgramCombos" co ON co."ProgramComboID"=cc."ProgramComboID" WHERE co."ProgramID"=ANY($1::int[]) AND co."CoursesReviewed"=true`,
 rules: () => `SELECT r.* FROM "OJTActiveRuleSets" a JOIN "OJTRuleSets" r ON r."RuleSetID"=a."RuleSetID" WHERE a."ProgramID"=ANY($1::int[]) AND a."ScopeSemesterID" IN (0,$2) ORDER BY a."ScopeSemesterID" DESC`,
 official: () => `SELECT DISTINCT ON (e."StudentID") e.*,f."ConfirmedAt" FROM "EligibilityChecks" e JOIN "EligibilityConfirmations" f ON f."CheckID"=e."CheckID" WHERE e."StudentID"=ANY($1::int[]) AND e."OJTSemesterID"=$2 ORDER BY e."StudentID",f."ConfirmedAt" DESC,e."CheckID" DESC`,
 catalog: () => 'SELECT "CourseID","CourseCode","CourseName" FROM "Courses"',
 combos: () => 'SELECT "ProgramComboID","ComboCode","ComboName" FROM "ProgramCombos" WHERE "ProgramID"=ANY($1::int[])',
 names: () => 'SELECT "CohortID","CohortCode","Name" FROM "Cohorts"',
 majors: () => 'SELECT "SpecializationID","SpecializationCode","SpecializationName" FROM "Specializations"',
};

export type ReportSource = {term:Row;period:Row|null|undefined;periods:Row[];students:Row[];programs:Row[];courses:Row[];attempts:Row[];aliases:Row[];policies:Row[];placements:Row[];selections:Row[];options:Row[];invalidGroups:Row[];weights:Row[];rules:Row[];official:Row[];catalog:Row[];combos:Row[];names:Row[];majors:Row[]};

type ReadValue = number | null | readonly number[] | 'A' | 'B' | 'C' | 'D';

type ReadStatement = { name: string; text: string; values: ReadValue[] };

// Simple-query batches preserve pg's native type parsers and avoid a network
// round trip per SELECT. Only the fixed report templates may use this helper.
// Values have a closed grammar: int4 IDs, int4 arrays, NULL and groups A-D.
// Arbitrary text, dates, JSON and caller-supplied SQL are never accepted here.
function readLiteral(value: ReadValue): string {
 const integer = (id: number) => {
  if (!Number.isInteger(id) || id < 0 || id > 2147483647) throw new Error('Invalid report query ID.');
  return String(id);
 };
 if (value === null) return 'NULL';
 if (Array.isArray(value)) return 'ARRAY['+value.map(integer).join(',')+']::int[]';
 if (typeof value === 'number') return integer(value);
 switch (value) {
  case 'A': return "'A'";
  case 'B': return "'B'";
  case 'C': return "'C'";
  case 'D': return "'D'";
  default: throw new Error('Unsupported report query value.');
 }
}

async function readSourceBatch(client: PoolClient, statements: ReadStatement[]): Promise<Record<string,QueryResult<Row>>> {
 const sql = statements.map(statement => {
  if (!/^SELECT\b/i.test(statement.text)) throw new Error('Report batches accept SELECT only.');
  return statement.text.replace(/\$(\d+)\b/g, (_match, position: string) => {
   const index = Number(position)-1;
   if (index < 0 || index >= statement.values.length) throw new Error('Missing report query value.');
   return readLiteral(statement.values[index]);
  });
 }).join(';\n');
 const result = await client.query(sql) as unknown as QueryResult<Row> | QueryResult<Row>[];
 const results = Array.isArray(result) ? result : [result];
 if (results.length !== statements.length) throw new Error('Incomplete report batch.');
 return Object.fromEntries(statements.map((statement,index) => [statement.name,results[index]]));
}

// Every scope shares student filters and the caller's repeatable-read snapshot.
// Read context/IDs first, then dependent relations; each request reads fresh rows.
export async function findReadReportContext(client: PoolClient, scopes: Row[]) {

 const scope = scopes[0],semesterIds = [...new Set(scopes.map(item => item.ojtSemesterId))];
 const checks = [
  ['programId','TrainingPrograms','ProgramID'], ['cohortId','Cohorts','CohortID'],
  ['majorId','Specializations','SpecializationID'], ['comboId','ProgramCombos','ProgramComboID'],
 ] as const;
 const initial: ReadStatement[] = [
  {name:'terms',text:'SELECT * FROM "OJTSemesters" WHERE "OJTSemesterID"=ANY($1::int[])',values:[semesterIds]},
 ];
 for (const [key,table,column] of checks) if (scope[key]) initial.push({name:key,text:'SELECT 1 FROM "'+table+'" WHERE "'+column+'"=$1',values:[scope[key]]});
 initial.push(
  {name:'periods',text:sourceSql.periods(),values:[]},
  {name:'students',text:sourceSql.students(false),values:[scope.programId??null,scope.cohortId??null,scope.majorId??null,scope.groupCode??null,scope.comboId??null,null]},
 );
 const context = await readSourceBatch(client, initial);
 return context;
}

export async function findReadReportRelations(client:PoolClient,studentIds:number[],programIds:number[],semesterIds:number[]) {
 const dependent: ReadStatement[] = [
  {name:'programs',text:sourceSql.programs(),values:[programIds]},
  {name:'courses',text:sourceSql.courses(),values:[programIds]},
  {name:'attempts',text:sourceSql.attempts(),values:[studentIds]},
  {name:'aliases',text:sourceSql.aliases(),values:[programIds]},
  {name:'policies',text:sourceSql.policies(),values:[programIds]},
  {name:'placements',text:sourceSql.placements(),values:[studentIds]},
  {name:'selections',text:sourceSql.selections(),values:[studentIds]},
  {name:'options',text:sourceSql.options(),values:[studentIds]},
  {name:'invalidGroups',text:sourceSql.invalidGroups(),values:[studentIds]},
  {name:'weights',text:sourceSql.weights(),values:[programIds]},
  {name:'rules',text:`SELECT r.*,a."ScopeSemesterID" AS "__reportScopeSemesterId"
   FROM "OJTActiveRuleSets" a JOIN "OJTRuleSets" r ON r."RuleSetID"=a."RuleSetID"
   WHERE a."ProgramID"=ANY($1::int[]) AND a."ScopeSemesterID"=ANY($2::int[])
   ORDER BY a."ScopeSemesterID" DESC`,values:[programIds,[0,...semesterIds]]},
  {name:'official',text:`SELECT DISTINCT ON (e."StudentID",e."OJTSemesterID") e.*,f."ConfirmedAt"
   FROM "EligibilityChecks" e JOIN "EligibilityConfirmations" f ON f."CheckID"=e."CheckID"
   WHERE e."StudentID"=ANY($1::int[]) AND e."OJTSemesterID"=ANY($2::int[])
   ORDER BY e."StudentID",e."OJTSemesterID",f."ConfirmedAt" DESC,e."CheckID" DESC`,values:[studentIds,semesterIds]},
  {name:'catalog',text:sourceSql.catalog(),values:[]},
  {name:'combos',text:sourceSql.combos(),values:[programIds]},
  {name:'names',text:sourceSql.names(),values:[]},
  {name:'majors',text:sourceSql.majors(),values:[]},
 ];
 const relations = await readSourceBatch(client, dependent);
 const shared = Object.fromEntries(dependent.map(statement => [statement.name,relations[statement.name].rows]));
 return {shared,relations};
}

export function sourceQuery(c:PoolClient,name:keyof typeof sourceSql,values:unknown[]=[],lockSource=true) {return c.query<Row>(sourceSql[name](lockSource),values);}

export async function reportReferenceExists(c:PoolClient,key:string,id:number) {
 const config:Record<string,[string,string]>={programId:['TrainingPrograms','ProgramID'],cohortId:['Cohorts','CohortID'],majorId:['Specializations','SpecializationID'],comboId:['ProgramCombos','ProgramComboID']};
 const [table,column]=config[key];
 return Boolean((await c.query(`SELECT 1 FROM "${table}" WHERE "${column}"=$1`,[id])).rowCount);
}
