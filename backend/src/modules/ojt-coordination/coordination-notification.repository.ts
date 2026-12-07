import type { PoolClient } from 'pg';

type CoordinationEvent = 'COORDINATED' | 'ACCEPTED' | 'REJECTED';

export async function notifyCoordination(c: PoolClient, coordinationIds: number[], event: CoordinationEvent) {
  if (!coordinationIds.length) return;

  // Ghi thông báo cùng giao dịch nghiệp vụ, theo nhóm để tránh thêm truy vấn cho từng sinh viên.
  await c.query(`WITH affected AS MATERIALIZED (
    SELECT co."CoordinationID" AS id, co."EnterpriseID" AS company_id, co."RejectReason" AS reason,
      student_account."UserID" AS student_user_id, student_account."Status" AS student_account_status,
      student_account."FullName" AS student_name, s."StudentCode" AS student_code,
      e."Name" AS company_name, p."Title" AS position_title
    FROM "StudentEnterpriseCoordination" co
    JOIN "OJTRegistrations" r USING ("RegistrationID")
    JOIN "Students" s ON s."StudentID"=r."StudentID"
    JOIN "Users" student_account ON student_account."UserID"=s."UserID"
    JOIN "Enterprises" e ON e."EnterpriseID"=co."EnterpriseID"
    JOIN "InternshipPositions" p ON p."PositionID"=co."PositionID"
    WHERE co."CoordinationID"=ANY($1::int[])
      AND co."Decision"=CASE $2::text WHEN 'COORDINATED' THEN 'PENDING' ELSE $2::text END
  ), recipients AS (
    SELECT a.id, a.student_user_id AS user_id,
      CASE $2 WHEN 'COORDINATED' THEN 'Hồ sơ OJT đã được điều phối'
        WHEN 'ACCEPTED' THEN 'Doanh nghiệp đã đồng ý tiếp nhận' ELSE 'Doanh nghiệp đã từ chối hồ sơ' END AS title,
      CASE $2 WHEN 'COORDINATED' THEN format('QHDN đã gửi hồ sơ của bạn đến %s cho vị trí %s. Hồ sơ đang chờ doanh nghiệp phản hồi.', a.company_name, a.position_title)
        WHEN 'ACCEPTED' THEN format('%s đã đồng ý tiếp nhận bạn vào vị trí %s.', a.company_name, a.position_title)
        ELSE format('%s đã từ chối hồ sơ của bạn cho vị trí %s. Lý do: %s', a.company_name, a.position_title, a.reason) END AS content
    FROM affected a WHERE a.student_account_status='ACTIVE'

    UNION ALL
    SELECT a.id, employer."UserID", 'Có hồ sơ OJT mới từ QHDN',
      format('QHDN đã điều phối sinh viên %s (%s) đến vị trí %s. Bạn có thể phản hồi trong mục Ứng viên.', a.student_name, a.student_code, a.position_title)
    FROM affected a JOIN "EnterpriseUsers" membership ON membership."EnterpriseID"=a.company_id
    JOIN "Users" employer ON employer."UserID"=membership."UserID"
    JOIN "Roles" role ON role."RoleID"=employer."RoleID"
    WHERE $2='COORDINATED' AND employer."Status"='ACTIVE' AND role."RoleCode"='ENTERPRISE'

    UNION ALL
    SELECT a.id, staff."UserID",
      CASE $2 WHEN 'ACCEPTED' THEN 'Doanh nghiệp đã tiếp nhận sinh viên OJT' ELSE 'Sinh viên bị doanh nghiệp từ chối' END,
      CASE $2 WHEN 'ACCEPTED' THEN format('%s đã đồng ý tiếp nhận sinh viên %s (%s) vào vị trí %s.', a.company_name, a.student_name, a.student_code, a.position_title)
        ELSE format('%s đã từ chối sinh viên %s (%s) ở vị trí %s. Lý do: %s', a.company_name, a.student_name, a.student_code, a.position_title, a.reason) END
    FROM affected a CROSS JOIN "Users" staff JOIN "Roles" role ON role."RoleID"=staff."RoleID"
    WHERE $2 IN ('ACCEPTED','REJECTED') AND staff."Status"='ACTIVE' AND role."RoleCode" IN ('ADMIN','OJT_COORD')
  )
  INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt","EventKey")
  SELECT user_id,title,content,'IN_APP','StudentEnterpriseCoordination',id,now(),
    format('ojt-coordination:%s:%s:%s', id, $2::text, user_id)
  FROM recipients
  ON CONFLICT ("EventKey") DO NOTHING`, [coordinationIds, event]);
}
