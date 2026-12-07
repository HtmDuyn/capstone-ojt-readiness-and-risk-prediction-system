import type { PoolClient } from 'pg';

export const hasPublishedEvaluationResult = (c:PoolClient, params:any[]) => c.query('SELECT 1 FROM "OJTResults" WHERE "AssignmentID"=$1', params);

export const lockExistingEvaluation = (c:PoolClient, params:any[]) => c.query('SELECT * FROM "InternshipEvaluations" WHERE "AssignmentID"=$1 FOR UPDATE', params);

export async function notifySubmittedEvaluations(c: PoolClient, evaluationIds: number[]) {
  if (!evaluationIds.length) return;

  // Gom các điểm mới thành một thông báo của doanh nghiệp trong cùng lượt gửi.
  await c.query(`WITH submission AS (
    SELECT min(ev."EvaluationID") AS first_evaluation_id, count(*) AS total,
      e."Name" AS enterprise_name, min(student_account."FullName") AS student_name, min(s."StudentCode") AS student_code
    FROM "InternshipEvaluations" ev
    JOIN "InternshipAssignments" a ON a."AssignmentID"=ev."AssignmentID"
    JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID"
    JOIN "Students" s ON s."StudentID"=a."StudentID"
    JOIN "Users" student_account ON student_account."UserID"=s."UserID"
    WHERE ev."EvaluationID"=ANY($1::int[]) AND ev."Status"='SUBMITTED'
    GROUP BY e."EnterpriseID", e."Name"
  )
  INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt","EventKey")
  SELECT staff."UserID",'Doanh nghiệp đã gửi điểm OJT',
    CASE WHEN submission.total=1
      THEN format('%s đã gửi điểm OJT của sinh viên %s (%s).', submission.enterprise_name, submission.student_name, submission.student_code)
      ELSE format('%s đã gửi điểm OJT của %s sinh viên.', submission.enterprise_name, submission.total)
    END || ' Xem các kết quả chờ công bố trong mục Báo cáo OJT.',
    'IN_APP','OJT_EVALUATION_SUBMITTED',submission.first_evaluation_id,now(),
    format('ojt-evaluation-submitted:%s:%s',submission.first_evaluation_id,staff."UserID")
  FROM submission CROSS JOIN "Users" staff JOIN "Roles" role ON role."RoleID"=staff."RoleID"
  WHERE staff."Status"='ACTIVE' AND role."RoleCode"='OJT_COORD'
  ON CONFLICT ("EventKey") DO NOTHING`, [evaluationIds]);
}
