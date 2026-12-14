// QHDN publishes enterprise evaluations directly to students.
const id = {type:'integer',minimum:1};

const score = {type:'number',minimum:0,maximum:10};

const text = {type:'string'};

const item = {type:'object',properties:{
  id,resultId:{...id,nullable:true},evaluationId:id,assignmentId:id,studentId:id,companyId:id,positionId:id,programId:id,
  studentCode:text,fullName:text,enterpriseName:text,
  ojtSemesterId:{...id,nullable:true,description:'Kỳ chứa ngày doanh nghiệp gửi điểm chính thức (giờ Việt Nam), không dùng kỳ tuyển dụng/phân công. null nếu dữ liệu cũ không có lịch kỳ tương ứng.'},
  semesterCode:{...text,nullable:true},
  semesterName:{...text,nullable:true},
  status:{type:'string',enum:['SUBMITTED','PUBLISHED','CONFIRMED']},officialScore:{...score,nullable:true},overallScore:{...score,nullable:true},
  completionScore:{...score,nullable:true},attitudeScore:{...score,nullable:true},skillScore:{...score,nullable:true},
  publishedToStudent:{type:'boolean',description:'true after QHDN has published this evaluation to the student.'},
  publishedAt:{type:'string',format:'date-time',nullable:true},
  confirmedAt:{type:'string',format:'date-time',nullable:true,description:'Compatibility alias for publication time in the unchanged Education view.'},
  comments:{type:'string',nullable:true},evaluatedBy:id,
  source:{type:'string',enum:['ENTERPRISE_EVALUATION','QHDN_PUBLICATION']},
  outcome:{type:'string',enum:['PASSED','FAILED'],nullable:true,description:'ACADEMIC_HISTORY reads the latest OJT202 transcript attempt per academic semester. QHDN/Admin evaluation lists use the recorded transcript outcome for published results when available. Otherwise, an evaluation passes when the total meets the curriculum threshold and no weighted criterion has a score of zero.'},
  ojtPassScore:{...score,nullable:true,description:'Curriculum score threshold for QHDN/Admin evaluation lists, not used to infer academic-history results.'},
  failureReasons:{type:'array',items:{type:'string',enum:['BELOW_THRESHOLD','ZERO_WEIGHTED_CRITERION']},description:'For failed evaluations in QHDN/Admin lists, conditions detected from the assessment scores and the current curriculum threshold. Published outcomes remain based on the recorded transcript when available.'}
}};

const parameters = [
  {in:'query',name:'source',schema:{type:'string',enum:['ACADEMIC_HISTORY']},description:'Read OJT202 academic history, latest attempt per student and academic semester, only when that latest attempt is PASSED or FAILED, without requiring enterprise evaluation or publication. outcome filters transcript status; scores come from the transcript.'},
  {in:'query',name:'outcome',schema:{type:'string',enum:['PASSED','FAILED']},description:'Filter by OJT202 transcript outcome in the corresponding scoring semester.'},
  ...['resultId','studentId','ojtSemesterId','page','limit'].map(name=>({in:'query',name,schema:id})),
  {in:'query',name:'status',schema:{type:'string',enum:['SUBMITTED','PUBLISHED','CONFIRMED','PENDING_ACADEMIC_CONFIRMATION','REVISION_REQUESTED']},description:'QHDN: SUBMITTED/PUBLISHED. ACADEMIC: CONFIRMED reads published results; old pending/revision filters return empty lists.'},
  {in:'query',name:'includeUntransferred',deprecated:true,description:'Compatibility flag; all QHDN reads include submitted evaluations without an academic transfer.',schema:{type:'string',enum:['true','false']}},
  {in:'query',name:'search',schema:text}
];

const responses = {200:{description:'Official enterprise scores',content:{'application/json':{schema:{type:'object',properties:{
  success:{type:'boolean'},data:{type:'object',properties:{items:{type:'array',items:item},total:{type:'integer'},page:id,limit:id}}
}}}}},401:{description:'Authentication required'},403:{description:'Role not permitted'}};

const officialResultPaths: Record<string,any> = {
  '/api/ojt-results':{get:{tags:['OJT results'],
    summary:'Danh sách kết quả OJT và điểm đánh giá doanh nghiệp',
    description:'ADMIN/OJT_COORD xem điểm doanh nghiệp đã gửi: SUBMITTED chờ công bố, PUBLISHED đã công bố. ACADEMIC chỉ xem điểm QHDN đã công bố, trả status=CONFIRMED, officialScore=overallScore và confirmedAt=publishedAt để tương thích màn hình Đào tạo hiện có; không cần xác nhận. id/evaluationId là EvaluationID, resultId=null. Sinh viên chỉ xem điểm của mình sau công bố qua students/me/internships.',
    security:[{bearerAuth:[]}],parameters,responses}},
  '/api/ojt-results/publish':{post:{tags:['OJT results'],summary:'Công bố điểm OJT cho sinh viên',
    description:'QHDN công bố các đánh giá đủ điều kiện trong kỳ hoặc chỉ định evaluationIds. Kỳ OJT dự kiến, đang diễn ra hoặc đã đóng đều cho phép công bố. Trong cùng transaction, ghi điểm tổng và PASSED/FAILED của cột Kết quả QHDN vào lịch sử OJT202 (StudentCourseResults), cập nhật bản ghi đang học nếu có, giữ các lần học trước và tính lại kỳ. Kết quả đạt khi điểm tổng đạt ngưỡng OjtPassScore và không có tiêu chí có trọng số nào bị chấm 0 điểm. Thiếu môn OJT202, ngưỡng đạt hoặc học kỳ sẽ rollback. Tạo thông báo và xếp email sau khi ghi lịch sử; không cần xác nhận Đào tạo. Lặp lại không thêm lần học hoặc thông báo trùng. Các kết quả đã công bố trước khi có đồng bộ không tự ghi bù.',
    security:[{bearerAuth:[]}],requestBody:{required:true,content:{'application/json':{schema:{type:'object',additionalProperties:false,
      required:['ojtSemesterId','reason'],properties:{ojtSemesterId:id,evaluationIds:{type:'array',minItems:1,maxItems:500,items:id},reason:{type:'string',minLength:1,maxLength:2000}}}}}},
    responses:{202:{description:'Notifications created and emails queued',content:{'application/json':{schema:{type:'object',properties:{success:{type:'boolean'},data:{type:'object',properties:{
      ojtSemesterId:id,eligible:{type:'integer'},published:{type:'integer'},alreadyPublished:{type:'integer'},skipped:{type:'integer'},queuedEmails:{type:'integer'},recordedCourseResults:{type:'integer',description:'Number of inserted or updated OJT202 academic history records.'}
    }}}}}}},401:{description:'Authentication required'},403:{description:'Role not permitted'}}}},
  '/api/ojt-semesters/{id}/results/export':{get:{tags:['OJT results'],summary:'Xuất danh sách điểm OJT chính thức',
    security:[{bearerAuth:[]}],parameters:[{in:'path',name:'id',required:true,schema:id},
      ...parameters.filter(p=>!['page','limit'].includes(p.name)),
      {in:'query',name:'format',schema:{type:'string',enum:['csv','json','pdf']}}],responses}}
};

export function describeOfficialResults(spec:Record<string,any>) {
  Object.assign(spec.paths, structuredClone(officialResultPaths));
  const tag = ['OJT results'];
  const pathId = { in: 'path', name: 'id', required: true, schema: id };
  const companyId = { ...pathId, name: 'companyId' };
  const moment = { type: 'string', format: 'date-time' };
  const reason = { type: 'string', minLength: 1, maxLength: 2000 };
  const operation = (summary: string, params: object[], properties?: Record<string, object>) => ({
    tags: tag, summary, security: [{ bearerAuth: [] }], parameters: params,
    ...(properties && { requestBody: { required: true, content: { 'application/json': { schema: {
      type: 'object', additionalProperties: false, required: Object.keys(properties), properties,
    } } } } }),
    responses: { 200: { description: 'Success' }, 401: { description: 'Authentication required' },
      403: { description: 'Role not permitted' }, 409: { description: 'Grading window or assignment conflict' } },
  });
  spec.paths['/api/qhdn/grading-deadlines/targets'] = {
    get: operation('Xem kỳ OJT chính thức của các đợt đang mở', []),
  };
  spec.paths['/api/qhdn/grading-deadlines/{id}/overview'] = {
    get: operation('Xem hạn và tiến độ chấm điểm theo kỳ OJT', [pathId]),
  };
  spec.paths['/api/qhdn/grading-deadlines/{id}'] = {
    get: operation('Xem hạn chấm điểm theo kỳ OJT', [pathId]),
    put: operation('Thiết lập hạn chấm điểm theo kỳ OJT', [pathId], { closesAt: moment }),
  };
  spec.paths['/api/qhdn/grading-deadlines/{id}/companies/{companyId}'] = {
    put: operation('Gia hạn chấm điểm cho doanh nghiệp', [pathId, companyId], { closesAt: moment, reason }),
  };
  spec.paths['/api/qhdn/grading-deadlines/{id}/companies/{companyId}/assignments'] = {
    get: operation('Xem phân công của doanh nghiệp trong kỳ OJT chính thức', [pathId, companyId]),
  };
  spec.paths['/api/qhdn/grading-assignments/{id}/semester'] = {
    put: operation('Đổi kỳ OJT chính thức của hồ sơ chưa chấm', [pathId], { academicPeriodId: id, reason }),
  };
}
