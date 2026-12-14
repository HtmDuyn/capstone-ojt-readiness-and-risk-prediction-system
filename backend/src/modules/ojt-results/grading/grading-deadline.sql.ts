// The UI accepts minutes in Vietnam time. Keep old extended deadlines inside the official term.
export const gradingCloseSql = (closesAt: string, semesterEndDate: string) => `CASE WHEN ${closesAt} IS NOT NULL THEN
  LEAST(${closesAt}, ((${semesterEndDate}+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '1 minute') END`;
