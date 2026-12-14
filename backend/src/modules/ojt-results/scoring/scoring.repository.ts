export const ojtFailureConditionsSql = (evaluation = 'ev', program = 'curriculum', template = 'template') => ({
  belowThreshold: `${evaluation}."OverallScore" < ${program}."OjtPassScore"`,
  zeroCriterion: `EXISTS (
   SELECT 1
   FROM jsonb_each(CASE
     WHEN jsonb_typeof(${evaluation}."ScoreDetails") = 'object' THEN ${evaluation}."ScoreDetails"
     ELSE jsonb_build_object(
       'completionScore', ${evaluation}."CompletionScore",
       'skillScore', ${evaluation}."SkillScore",
       'attitudeScore', ${evaluation}."AttitudeScore")
   END) AS score(key, value)
   WHERE score.value = '0'::jsonb
     AND (${template}."TemplateID" IS NULL OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(${template}."Criteria") AS criterion(field)
       WHERE criterion.field->>'key' = score.key
         AND jsonb_typeof(criterion.field->'weight') = 'number'
         AND criterion.field->'weight' > '0'::jsonb
     ))
 )`,
});

// Shared by the QHDN "Kết quả" column, its filters, and transcript publication.
export const ojtOutcomeSql = (evaluation = 'ev', program = 'curriculum') => {
  const { belowThreshold, zeroCriterion } = ojtFailureConditionsSql(evaluation, program);
  return `CASE
 WHEN ${program}."OjtPassScore" IS NULL OR ${evaluation}."OverallScore" IS NULL THEN NULL
 WHEN ${belowThreshold} THEN 'FAILED'
 WHEN ${zeroCriterion} THEN 'FAILED'
 ELSE 'PASSED' END`;
};
