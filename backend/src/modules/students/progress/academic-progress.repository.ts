import type { PoolClient } from 'pg';

type Row = Record<string, any>;

export async function findAcademicProgressCurriculum(client: PoolClient, studentId: number, prospective?: {comboId:number;courseIds:number[]}, studyCutoff?: string) {
 const {rows:[curriculum]} = await client.query<{
      program: Row | null; policy: Row | null; courses: Row[]; aliases: Row[];
      options: Row[]; invalidGroups: number[]; gradeWeights: Row[];
    }>(`WITH curriculum AS (
      SELECT "ProgramID" FROM "Students" WHERE "StudentID"=$1
    ), courses AS (
      SELECT pc.*, c."CourseCode",c."CourseName" AS "CourseCatalogName" FROM "ProgramCourses" pc JOIN curriculum USING ("ProgramID")
      JOIN "Courses" c USING ("CourseID")
    ), selections AS (
      SELECT "SelectionID","SelectionPurpose","ProgramID","ProgramComboID"
      FROM "StudentComboSelections" WHERE "StudentID"=$1 AND "ConfirmedAt" IS NOT NULL
        AND ($2::int IS NULL OR "SelectionPurpose"<>'SPECIALIZATION')
        AND ($4::timestamp IS NULL OR "ConfirmedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh'<=$4::timestamp)
    ), options AS (
      SELECT sc."SelectionPurpose", opt."ProgramCourseID", cc."CourseID", cc."Credits"::text AS "Credits",course."CourseCode",course."CourseName" AS "CourseCatalogName",cc."CourseName" AS "ChosenCourseName"
      FROM selections sc JOIN "StudentComboCourseSelections" choice USING ("SelectionID")
      JOIN "ComboCourses" cc USING ("ComboCourseID")
      JOIN "Courses" course USING ("CourseID")
      JOIN "ProgramSlotOptions" opt ON opt."ProgramID"=sc."ProgramID"
        AND opt."ProgramComboID"=sc."ProgramComboID" AND opt."ComboCourseID"=cc."ComboCourseID"
      WHERE sc."ProgramID"=(SELECT "ProgramID" FROM curriculum)
      UNION ALL
      SELECT 'SPECIALIZATION', opt."ProgramCourseID",cc."CourseID",cc."Credits"::text,course."CourseCode",course."CourseName",cc."CourseName"
      FROM "ProgramSlotOptions" opt JOIN "ComboCourses" cc USING ("ComboCourseID")
      JOIN "Courses" course USING ("CourseID")
      WHERE opt."ProgramID"=(SELECT "ProgramID" FROM curriculum) AND opt."ProgramComboID"=$2 AND cc."CourseID"=ANY($3::int[])
    ), invalid_groups AS (
      SELECT g."ChoiceGroupID" FROM selections sc
      JOIN "ComboCourseChoiceGroups" g USING ("ProgramComboID")
      LEFT JOIN "ComboCourseChoiceMembers" m USING ("ChoiceGroupID")
      LEFT JOIN "StudentComboCourseSelections" choice ON choice."SelectionID"=sc."SelectionID" AND choice."ComboCourseID"=m."ComboCourseID"
      GROUP BY g."ChoiceGroupID",g."MinCourses",g."MaxCourses"
      HAVING count(choice."ComboCourseID") NOT BETWEEN g."MinCourses" AND g."MaxCourses"
    ), slot_families AS (
      SELECT pc."ProgramID",pc."RecommendedSemester",pc."Credits",
        CASE WHEN left(upper(c."CourseCode"),11)='SE-2026_COM' THEN 'SE_COM'
             ELSE regexp_replace(upper(c."CourseCode"),'\\*.*$','') END AS "Family"
      FROM "ProgramCourses" pc JOIN "Courses" c USING ("CourseID")
      WHERE pc."EntryKind"='COMBO_SLOT'
    ), slot_weights AS (
      SELECT "ProgramID","RecommendedSemester","Family",min("Credits") AS "Credits",
        count(DISTINCT "Credits") AS "CreditVariants"
      FROM slot_families GROUP BY "ProgramID","RecommendedSemester","Family"
    ), weights AS (
      SELECT cc."CourseID",coalesce(cc."Credits",CASE WHEN sw."CreditVariants"=1 THEN sw."Credits" END)::text AS "Credits",pcmb."ComboCode"
      FROM "ComboCourses" cc JOIN "ProgramCombos" pcmb USING ("ProgramComboID")
      LEFT JOIN slot_weights sw ON sw."ProgramID"=pcmb."ProgramID" AND sw."RecommendedSemester"=cc."Semester"
        AND sw."Family"=CASE WHEN left(upper(pcmb."ComboCode"),11)='SE-2026_COM' THEN 'SE_COM'
          ELSE split_part(upper(pcmb."ComboCode"),'_COM',1)||'_COM' END
      WHERE pcmb."ProgramID"=(SELECT "ProgramID" FROM curriculum) AND pcmb."CoursesReviewed"=true
    )
    SELECT (SELECT row_to_json(p) FROM "TrainingPrograms" p WHERE p."ProgramID"=curriculum."ProgramID") AS program,
      (SELECT row_to_json(p) FROM "AcademicGradingPolicies" p WHERE p."ProgramID"=curriculum."ProgramID") AS policy,
      coalesce((SELECT json_agg(courses ORDER BY "ProgramCourseID") FROM courses),'[]') AS courses,
      coalesce((SELECT json_agg(eq ORDER BY eq."SourceCourseID") FROM "ProgramCourseEquivalences" eq
        WHERE eq."ProgramID"=curriculum."ProgramID"),'[]') AS aliases,
      coalesce((SELECT json_agg(options) FROM options),'[]') AS options,
      ARRAY(SELECT "ChoiceGroupID" FROM invalid_groups ORDER BY "ChoiceGroupID") AS "invalidGroups",
      coalesce((SELECT json_agg(weights) FROM weights),'[]') AS "gradeWeights" FROM curriculum`,
      [studentId,prospective?.comboId??null,prospective?.courseIds??[],studyCutoff??null]);
 return curriculum;
}
