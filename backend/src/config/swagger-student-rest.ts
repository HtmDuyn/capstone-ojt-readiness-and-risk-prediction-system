type Schema = Record<string, any>;
const id = {type: 'integer', minimum: 1};
const text = {type: 'string'};
const nullableText = {...text, nullable: true};
const number = {type: 'number', nullable: true};
const time = {type: 'string', format: 'date-time', nullable: true};
const object = (properties: Schema): Schema => ({type: 'object', properties});
const array = (items: Schema): Schema => ({type: 'array', items});
const nullable = (schema: Schema): Schema => ({...schema, nullable: true});
const reference = (name: string) => ({$ref: '#/components/schemas/' + name});
const page = (items: Schema) => object({items: array(items), total: {type: 'integer', minimum: 0}, page: id, limit: {...id, maximum: 100}});
const envelope = (data: Schema) => ({description: 'Thông tin chi tiết trong phạm vi được phép xem.', content: {
  'application/json': {schema: {type: 'object', required: ['success', 'data'], properties: {success: {type: 'boolean'}, data}}},
}});

// This describes the actual REST routers; runtime handlers do not depend on Swagger.
export function describeStudentRest(spec: Schema): Schema {
  const data = (path: string) => spec.paths[path]?.get?.responses?.['200']?.content?.['application/json']?.schema?.properties?.data;
  const profile = data('/api/students/{id}');
  const courseResult = data('/api/students/{id}/course-results').properties.items.items;
  const window = data('/api/ojt-registration-windows').properties.items.items;
  const context = (name: string) => data('/api/internship-tasks').properties.items.items.properties[name];
  const publishedResult = data('/api/students/me/ojt-results').properties.items.items;
  Object.assign(publishedResult.properties, {
    source: {type: 'string', enum: ['QHDN_PUBLICATION']},
    status: {type:'string',enum:['PUBLISHED']},publishedToStudent:{type:'boolean',enum:[true]},publishedAt:time,
    templateId: nullable(id), scoreDetails: {type: 'object', nullable: true, additionalProperties: true},
    overallScore: number, evaluatedAt: time,
    template: nullable(object({id, code: text, name: text, version: id, criteria: array({type: 'object', additionalProperties: true})})),
  });
  const requirement = object({id, courseId: nullable(id), courseCode: text, name: text,
    kind: text, credits: number, required: {type: 'boolean', nullable: true}, completed: {type: 'boolean'},
    matchedCourseId: nullable(id), choices: array(id), learningStatus: {type: 'string', enum: ['FAILED', 'IN_PROGRESS', 'NOT_STUDIED']},
    course: nullable(courseResult.properties.course),
    courseChoices: array(courseResult.properties.course),
  });
  const progress = profile.properties.academicProgress;
  Object.assign(progress.properties, {gpaCredits: number, retakePolicy: {type: 'string', enum: ['LATEST']},
    computedAt: time, requirements: array(requirement), unmappedAchievements: array(id),
    gpaCourses: array(object({courseId: id, resultId: id, score: number, credits: number})),
  });
  const eligibility = {type: 'object', additionalProperties: true, properties: {
    status: {type: 'string', enum: ['ELIGIBLE', 'NOT_ELIGIBLE', 'REVIEW_REQUIRED']},
    earnedCredits: number, missingCredits: number, unpassedCourseCount: {type: 'integer'},
    reasons: array(text), academicIssues: array(text), isStale: {type: 'boolean'},
    rule: nullable(object({id, version: id, minCredits: number, maxUnpassedCourses: {type: 'integer'}, debtBasis: text})),
  }};
  const notification = object({id, title: text, content: nullableText, sentAt: time, isRead: {type: 'boolean', nullable: true},
    channel: nullableText, templateId: nullable(id), relatedEntityType: nullableText, relatedEntityId: nullable(id)});
  const notifications = page(notification);
  notifications.properties.unreadCount = {type: 'integer', minimum: 0};
  const warningLevel={type:'string',enum:['LOW','MEDIUM','HIGH','INSUFFICIENT_DATA']};
  const warningSchema=object({level:warningLevel,label:text,method:{type:'string',enum:['ACADEMIC_RULES']},policyVersion:text,
    completed:{type:'boolean',description:'Latest OJT202 attempt is PASSED; show the completion celebration instead of a risk warning.'},
    isAiPrediction:{type:'boolean',enum:[false]},riskScore:{type:'number',nullable:true,enum:[null]},
    reasons:array(object({code:text,message:text})),actions:array(text),limitations:array(text),computedAt:time,
    evidence:{type:'object',additionalProperties:true}});
  spec.components.schemas.AcademicRuleWarning=warningSchema;
  const academic = object({studentId: id, programId: nullable(id), ojtSemesterId: id,
    academicWarning:reference('AcademicRuleWarning'),
    currentSemester: {type:'integer',minimum:0,maximum:9,nullable:true},
    earlyWarning: object({available:{type:'boolean'},status:{type:'string',enum:['PROGRESS_ONLY','NOT_AVAILABLE']},
      currentSemester:{type:'integer',minimum:0,maximum:9,nullable:true},reasons:array(text),
      riskLevel:warningLevel,assessment:reference('AcademicRuleWarning'),riskScore:{type:'number',nullable:true,enum:[null]},
      isAiPrediction:{type:'boolean',enum:[false]},message:text,recommendations:array(text)}),
    student: context('student'), program: profile.properties.program,
    semester: context('semester'), academicProgress: progress,
    earnedCredits: number, missingCredits: number, failedCourseCount: {type: 'integer'},
    failedCourses: array({type: 'object', additionalProperties: true}), outstandingCourses: array(requirement),
    inProgressCredits: number, currentEligibility: eligibility, officialEligibility: nullable(eligibility),
    scenario: object({assumption: {type: 'string', enum: ['ALL_CURRENT_COURSES_PASSED']}, potentialCredits: number, isAiPrediction: {type: 'boolean', enum: [false]}}),
    gpa: number, gpaScale: number, issues: array(text), computedAt: time,
    deadline: nullable(object({assessmentDeadline: time, assessmentAcademicPeriodId: nullable(id)})),
  });
  const assignment = nullable(object({id, studentId: id, enterpriseId: id, enterpriseName: text,
    positionId: id, title: text, ojtSemesterId: id, coordinationId: id, registrationId: id,
    enterpriseSupervisorName: nullableText, academicSupervisorId: nullable(id),
    academicSupervisor: nullable(object({id, fullName: text, email: nullableText, phone: nullableText})),
    company: context('company'), position: context('position'), semester: context('semester'), student: context('student'),
    registration: {type: 'object', nullable: true, additionalProperties: true},
    startDate: {type: 'string', format: 'date', nullable: true}, endDate: {type: 'string', format: 'date', nullable: true}, status: text,
  }));
  const curriculum = structuredClone(data('/api/curricula/{id}') ?? {type: 'object', additionalProperties: true});
  curriculum.properties ??= {};
  curriculum.properties.studentId = id;
  const supplementary = object({studentId: id, missingCredits: number, issues: array(text), items: array(object({
    requirementId: id, courseId: nullable(id), courseCode: text, name: text, credits: number,
    choices: array(id), courseChoices: array(courseResult.properties.course),
    reason: {type: 'string', enum: ['RETAKE', 'UNCOMPLETED_REQUIREMENT']},
    prerequisites: array(object({courseId: id, minimumPassed: {type: 'integer'}, courseIds: array(id), courses: array(courseResult.properties.course)})),
    availability: {type: 'string', enum: ['NOT_MANAGED']}, isAiRecommendation: {type: 'boolean', enum: [false]},
  }))});
  academic.properties.supplementaryCourses=reference('StudentSupplementaryCourses');
  const internship=object({studentId:id,ojtSemesterId:nullable(id),assignment:reference('StudentCurrentAssignment'),
    tasks:data('/api/internship-tasks'),taskSemesters:array(object({id,name:text})),results:page(publishedResult),result:nullable(publishedResult)});
  const dashboard = object({academic: reference('StudentAcademicSummary'), registrationWindows: page(window),
    comboWindows: page(window), internship:reference('StudentInternships'), notifications: reference('StudentNotifications'),
    jobApplications: data('/api/job-applications'),
  });
  const dashboardOverview = object({academic: reference('StudentAcademicSummary'), registrationWindows: page(window),
    internship: object({assignment: reference('StudentCurrentAssignment')}), notifications: reference('StudentNotifications')});
  const dashboardSummary = object({academic: object(Object.fromEntries([
    'studentId','academicProgress','earnedCredits','missingCredits','failedCourseCount','gpa','gpaScale','issues',
    'currentEligibility','officialEligibility','admissionEligibility','deadline',
  ].map(key=>[key,academic.properties[key]??{type:'object',nullable:true}]))),
    internship: object({assignment: reference('StudentCurrentAssignment')})});
  Object.assign(spec.components.schemas, {StudentAcademicSummary: academic, StudentCurrentAssignment: assignment,
    StudentNotifications: notifications, StudentCurriculum: curriculum, StudentSupplementaryCourses: supplementary, StudentDashboard: dashboard,
    StudentInternships:internship, StudentDashboardOverview:dashboardOverview, StudentDashboardSummary:dashboardSummary});
  const set = (path: string, schema: Schema, method = 'get') => {
    const operation = spec.paths[path]?.[method];
    if (!operation) throw Error('Missing Student REST operation: ' + method + ' ' + path);
    operation.responses['200'] = envelope(schema);
  };
  set('/api/students/me/academic-summary', reference('StudentAcademicSummary'));
  set('/api/students/me/supplementary-course-options', reference('StudentSupplementaryCourses'));
  set('/api/students/me/curriculum', reference('StudentCurriculum'));
  set('/api/students/me/notifications', reference('StudentNotifications'));
  set('/api/students/me/notifications/{id}', object({...notification.properties, unreadCount: {type: 'integer', minimum: 0}}), 'patch');
  set('/api/students/me/assignments/current', reference('StudentCurrentAssignment'));
  set('/api/students/me/ojt-results/{id}', publishedResult);
  set('/api/students/me/dashboard', {anyOf:[reference('StudentDashboard'),reference('StudentDashboardOverview'),reference('StudentDashboardSummary')]});
  spec.paths['/api/students/me/dashboard'].get.parameters.push({in:'query',name:'view',
    schema:{type:'string',enum:['full','overview','summary'],default:'full'},
    description:'summary tải tiến độ, điều kiện OJT và nơi thực tập cho thẻ tổng quan; đợt đăng ký/thông báo tải riêng. overview giữ tổng hợp học vụ. full giữ hợp đồng hiện có.'});
  spec.paths['/api/ojt-registration-windows'].get.parameters.push({in:'query',name:'view',
    schema:{type:'string',enum:['full','catalog'],default:'full'},
    description:'Chỉ dành cho STUDENT: catalog trả danh mục đợt theo đúng phạm vi sinh viên, không tính canSubmit hay trả chi tiết hồ sơ. Mặc định full giữ đầy đủ kiểm tra khi ứng tuyển.'});
  profile.properties.courseResults.properties.items.items = courseResult;
  profile.properties.currentSemester = {type: 'integer', minimum: 0, maximum: 9, nullable: true, description:'Đếm học kỳ SEMESTER từ học kỳ ghi nhận môn kỳ 0 đầu tiên (mốc 0) đến học kỳ được gán, tối đa 9. Block 3 dùng kỳ cha. Thiếu mốc kỳ 0 thì dùng học kỳ ghi nhận môn kỳ 1 sớm nhất làm mốc 1; thiếu cả hai thì null.'};
  profile.properties.actualSemester = {type: 'integer', minimum: 0, nullable: true, description: 'Kỳ môn theo khung chương trình được gán cao nhất có ít nhất 2 môn khác nhau trong bảng điểm; học lại cùng môn trong kỳ chỉ tính một lần. Không có kỳ đủ điều kiện thì null.'};
  profile.properties.latestOjtCheck={type:'object',nullable:true,description:'Kết quả tính toán gần nhất cho kỳ OJT 6 theo lộ trình; riêng với kết quả xác nhận chính thức.',properties:{status:{type:'string',enum:['ELIGIBLE','NOT_ELIGIBLE','REVIEW_REQUIRED']},checkedAt:{type:'string',format:'date-time'},ojtSemesterId:{type:'integer'},isStale:{type:'boolean'}}};
  profile.properties.semester = context('semester');
  Object.assign(profile.properties, {eligibility: {type: 'object', additionalProperties: true},
    eligibilityChecks: page({type: 'object', additionalProperties: true}), comboHistory: page({type: 'object', additionalProperties: true}),
    academic:nullable(reference('StudentAcademicSummary')),curriculum:nullable(reference('StudentCurriculum')),curriculumStatus:nullableText});
  const profileOperation=spec.paths['/api/students/{id}'].get;
  profileOperation.description='Hồ sơ tổng hợp, thay các API riêng về bảng điểm, chương trình, tổng hợp học vụ, điều kiện/lịch sử xét và lịch sử combo. include chọn các phần cần tải; mặc định trả tất cả. academic=null khi chưa có kỳ OJT; curriculum=null khi chưa công bố/gán chương trình. Không trả điểm đánh giá chưa công bố cho Student.';
  profileOperation.parameters.push({in:'query',name:'include',schema:{type:'string'},description:'Danh sách phân cách bằng dấu phẩy: academicProgress,courseResults,comboSelections,ojtRegistrations,eligibility,eligibilityChecks,comboHistory,academic,curriculum. Không dùng cùng section.'},
    ...['checksPage','checksLimit','comboPage','comboLimit'].map(name=>({in:'query',name,schema:{...id,...(name.endsWith('Limit')?{maximum:100}:{})}})),
    ...['courseId','academicPeriodId'].map(name=>({in:'query',name,schema:id})),
    {in:'query',name:'courseStatus',schema:{type:'string',enum:['PASSED','FAILED','IN_PROGRESS','WITHDRAWN','RECOGNIZED']},description:'Lọc courseResults; dùng resultsPage/resultsLimit để phân trang.'});
  const retired=[
    '/api/students/me/roadmap-recommendations',
    '/api/students/me/academic-summary','/api/students/me/supplementary-course-options','/api/students/me/curriculum',
    '/api/students/{id}/course-results','/api/students/{id}/eligibility','/api/students/{id}/eligibility-checks','/api/students/{id}/combo-selections',
    '/api/students/me/assignments/current','/api/students/me/ojt-results','/api/students/me/ojt-results/{id}',
  ];
  for(const path of retired)delete spec.paths[path];
  const tasksOperation=spec.paths['/api/internship-tasks'].get;
  tasksOperation['x-roles']=tasksOperation['x-roles'].filter((role:string)=>role!=='STUDENT');
  tasksOperation.tags=tasksOperation.tags.filter((tag:string)=>tag!=='Sinh viên');
  spec.paths['/api/students/me/internships']={get:{tags:['Sinh viên'],'x-roles':['STUDENT'],security:[{bearerAuth:[]}],
    summary:'Hồ sơ thực tập: phân công, nhiệm vụ và kết quả đã công bố',
    description:'Gộp phân công hiện tại, nhiệm vụ và kết quả OJT. include=all mặc định giữ phản hồi đầy đủ. identity chỉ xác định hồ sơ; assignment/tasks/results chỉ tải phần được yêu cầu. task-semesters trả các kỳ thực tập theo phân công của sinh viên. Chi tiết results kèm resultId không tải thêm danh sách hoặc task. Bỏ bộ lọc kỳ: phân công đang hiệu lực mới nhất và lịch sử kết quả của mình. assignmentId chọn phân công lịch sử, resultId là EvaluationID của điểm QHDN đã công bố. Không thuộc mình trả 404. Phân trang độc lập.',
    parameters:[...['ojtSemesterId','assignmentId','resultId','tasksPage','tasksLimit','resultsPage','resultsLimit'].map(name=>({in:'query',name,schema:{...id,...(name.endsWith('Limit')?{maximum:100}:{}),...(name.endsWith('Page')?{default:1}:{})}})),
      {in:'query',name:'include',schema:{type:'string',enum:['all','identity','assignment','tasks','task-semesters','results'],default:'all'}}],
    responses:{200:envelope(reference('StudentInternships')),400:{description:'Sai bộ lọc hoặc phân trang'},401:{description:'Chưa đăng nhập'},403:{description:'Sai quyền'},404:{description:'Không có kỳ/phân công/kết quả được phép xem'}}}};

  spec.paths['/api/students/me/ojt-risk-assessment']={get:{tags:['Sinh viên'],'x-roles':['STUDENT'],security:[{bearerAuth:[]}],
    summary:'Đánh giá rủi ro OJT và đề xuất lộ trình tương ứng',
    description:'Luồng mới: đánh giá rủi ro theo quy tắc học vụ trước, sau đó đề xuất môn học từ chương trình đã đối soát. Không nhận body hoặc query; tự lấy sinh viên và kỳ OJT từ JWT. So sánh kỳ thực tế, kỳ chương trình dự kiến và mốc kỳ 6 OJT theo nhóm H01–H10, M01–M09, L01–L06. Thiếu dữ liệu: INSUFFICIENT_DATA. OJT202 lần mới nhất PASSED: completed=true, status và roadmap.status=COMPLETED. Thiếu dữ liệu tiên quyết: roadmap DATA_INCOMPLETE. Không gọi Gemini, không tính xác suất hoặc ghi kết quả chính thức. Lộ trình là thứ tự ưu tiên, chưa phải lịch mở lớp hay đăng ký môn. Các API cảnh báo, tư vấn, hỏi đáp và mô phỏng cũ đã được bỏ.',
    responses:{200:envelope(object({status:{type:'string',enum:['ASSESSED','INSUFFICIENT_DATA','COMPLETED']},
      student:object({id,fullName:text,studentCode:text,currentSemester:number,actualSemester:{type:"integer",minimum:0,nullable:true}}),ojtSemesterId:nullable(id),
      risk:reference('AcademicRuleWarning'),roadmap:object({status:{type:'string',enum:['READY','NOT_AVAILABLE','DATA_INCOMPLETE','COMPLETED']},
        basedOnRiskLevel:warningLevel,targetSemester:{type:'integer',enum:[5]},objective:text,message:text,actions:array(text),limitations:array(text),
        items:array(object({courseId:id,courseCode:nullableText,name:nullableText,priority:id,
          action:{type:'string',enum:['RETAKE','STUDY']},stage:{type:'string',enum:['PRIORITIZE_NOW','AFTER_PREREQUISITES']},
          canPlan:{type:'boolean'},explanation:text,prerequisites:array({type:'object',additionalProperties:true}),
          dependentCourses:array({type:'object',additionalProperties:true}),downstreamCourses:array({type:'object',additionalProperties:true}),
          requirementId:id,recommendedSemester:{type:'integer',minimum:0,maximum:5},credits:number,isAlternative:{type:'boolean'},availability:{type:'string',enum:['NOT_MANAGED']}}))})})),
      400:{description:'Không nhận query hoặc body'},401:{description:'Chưa đăng nhập'},403:{description:'Chỉ dành cho sinh viên'},404:{description:'Không có hồ sơ sinh viên'}}}};
  const studyPeriod=object({id,code:text,name:text,startDate:{type:'string',format:'date'},endDate:{type:'string',format:'date'},
    curriculumSemester:{type:'integer',minimum:0,maximum:9,nullable:true},isCurrent:{type:'boolean'}});
  const studyOperation={tags:['Sinh viên'],'x-roles':['STUDENT'],security:[{bearerAuth:[]}],
    responses:{401:{description:'Chưa đăng nhập'},403:{description:'Chỉ sinh viên sở hữu dữ liệu được xem'}}};
  spec.paths['/api/students/me/study-periods']={get:{...studyOperation,
    summary:'Học kỳ đang học và đã học của sinh viên',parameters:[],
    description:'Tự xác định sinh viên từ tài khoản. Chỉ trả kỳ SEMESTER thuộc lịch học, kỳ có kết quả hoặc kỳ hiện tại của chính sinh viên; không trả kỳ tương lai. Không dùng đợt OJT làm bộ lọc học tập.',
    responses:{...studyOperation.responses,200:envelope(object({items:array(studyPeriod),currentAcademicPeriodId:nullable(id)}))}}};
  spec.paths['/api/students/me/study-overview']={get:{...studyOperation,
    summary:'Tiến độ, bảng điểm theo học kỳ và cảnh báo của kỳ đang học',
    parameters:[{in:'query',name:'academicPeriodId',schema:id,description:'Học kỳ xem lịch sử; không gửi cùng view=current.'},
      {in:'query',name:'view',schema:{type:'string',enum:['current']},description:'Dữ liệu học vụ mới nhất và kỳ hiện tại theo hồ sơ, không phụ thuộc bộ lọc kỳ hoặc lịch học đã hết hạn.'}],
    description:'view=current dùng cho Dashboard và cảnh báo: đọc dữ liệu học vụ mới nhất, xác định kỳ hiện tại từ hồ sơ/lộ trình sinh viên; không bị chặn khi chưa có kỳ lịch đang diễn ra hoặc đợt OJT. Trả period=null nếu không có kỳ lịch đang diễn ra, cutoff=null và currentSemester theo hồ sơ. Mỗi lần đọc tính lại tín chỉ, nợ môn, điều kiện và rủi ro từ cùng nguồn dữ liệu. Nếu gửi academicPeriodId thì chỉ chấp nhận kỳ thuộc study-periods của chính sinh viên, tích lũy đến cuối kỳ đã chọn hoặc hiện tại nếu đang học; kỳ cũ trả assessment=null, academicWarning=null, earlyWarning=null. Kỳ cũ chỉ phục vụ bảng điểm và tiến độ. Đối chiếu khung và quy tắc hiện hành; không phải bản chụp lịch sử hoặc kết quả xét OJT chính thức. Không ghi dữ liệu.',
    responses:{...studyOperation.responses,200:envelope(object({period:nullable(studyPeriod),actualSemester:{type:"integer",minimum:0,nullable:true,description:"Kỳ môn theo khung chương trình được gán cao nhất có ít nhất 2 môn khác nhau trong bảng điểm; với lịch sử, chỉ tính dữ liệu đến cutoff. Không đủ dữ liệu thì null."},currentSemester:{type:'integer',nullable:true},historical:{type:'boolean'},cutoff:nullable(text),basis:text,note:text,
      academic:{type:'object',additionalProperties:true},assessment:nullable(data('/api/students/me/ojt-risk-assessment')),courseResults:array(courseResult)})),
      400:{description:'Cần academicPeriodId hoặc view=current; không gửi đồng thời hai bộ chọn'},404:{description:'Học kỳ không thuộc phạm vi đang/đã học của sinh viên'}}}};
  for (const [path, item] of Object.entries(spec.paths) as [string, Schema][]) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const op = item[method];
      if (!op?.['x-roles']?.includes('STUDENT')) continue;
      if (method === 'get') {
        delete op.requestBody;
        op.description = [op.description, 'GET không nhận body. ID nằm trong path; bộ lọc và phân trang nằm trong query. Sinh viên chỉ truy cập dữ liệu thuộc phạm vi tài khoản.'].filter(Boolean).join(' ');
      } else if (op.requestBody?.content?.['application/json']) {
        op.requestBody.content = {'application/json': op.requestBody.content['application/json']};
        op.responses['415'] = {description: 'Body phải là application/json.'};
      }
      if (path === '/api/students/me/notifications') {
        const unread = op.parameters?.find((p: Schema) => p.name === 'unread');
        if (unread) unread.schema = {type: 'boolean'};
      }
      if (path === '/api/internship-tasks') {
        const studentId = op.parameters?.find((p: Schema) => p.name === 'studentId');
        if (studentId) studentId.description = 'Bắt buộc với STUDENT: StudentID của chính tài khoản đang đăng nhập; không phải UserID.';
      }
    }
  }
  spec.info.description += ' Sinh viên dùng REST: GET đọc dữ liệu, POST tạo/gửi hồ sơ hoặc xem trước nghiệp vụ, PATCH cập nhật. Body nghiệp vụ dùng JSON; upload CV dùng multipart/form-data.';
  spec.paths['/api/auth/login'].post.responses['415'] = {description: 'Body đăng nhập phải là application/json.'};
  return spec;
}
