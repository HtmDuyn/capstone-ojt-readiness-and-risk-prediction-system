type Spec = Record<string, any>;

export function addEnterpriseRecruitmentOperations(spec: Spec) {
  const id = {type:'integer',minimum:1,maximum:2147483647};
  const text = (maxLength:number) => ({type:'string',minLength:1,maxLength});
  const time = {type:'string',format:'date-time'};
  const position = {type:'object',additionalProperties:false,required:['title','description','capacity'],description:'Ít nhất một nhóm yêu cầu có nội dung. Tổng bốn nhóm tối đa 20.000 ký tự. Kỹ năng bắt buộc không bắt buộc phải điền riêng.',properties:{id,title:text(150),description:text(20000),requiredSkills:{type:'string',maxLength:20000,default:'',description:'Mỗi mục một dòng, tối đa 300 ký tự mỗi dòng'},preferredSkills:{type:'string',maxLength:20000,default:'',description:'Mỗi mục một dòng, tối đa 300 ký tự mỗi dòng'},suitableMajors:{type:'string',maxLength:20000,default:'',description:'Mỗi mục một dòng, tối đa 300 ký tự mỗi dòng'},otherRequirements:{type:'string',maxLength:20000,default:'',description:'Yêu cầu khác'},capacity:{type:'integer',minimum:0,maximum:2147483647},location:{...text(1000),nullable:true},workMode:{type:'string',nullable:true,enum:['ONSITE','REMOTE','HYBRID']}}};
  const positionResponse = {...position,additionalProperties:true,properties:{...position.properties,code:{type:'string',nullable:true},status:{type:'string'},remainingSlots:{type:'integer',minimum:0}}};
  const fields = {status:{type:'string',enum:['DRAFT','PUBLISHED'],default:'DRAFT',description:'Lưu nháp hoặc công bố ngay trong Hạn 1. Chỉ tin DRAFT được sửa.'},title:text(500),content:text(30000),benefits:{...text(10000),nullable:true},applicationInstructions:{...text(10000),nullable:true},
    deadlineAt:{...time,deprecated:true,description:'Tương thích client cũ: backend bỏ qua giá trị này. Doanh nghiệp không được đặt hoặc sửa hạn.'},
    positions:{type:'array',minItems:1,maxItems:50,items:position}};
  const page = {page:id,limit:{...id,maximum:100}};
  const add = (method:string,path:string,summary:string,filters:Spec={},properties?:Spec,required:string[]=[],status=200) => {
    spec.paths[path] ??= {};
    spec.paths[path][method] = {tags:['Enterprise'],summary,security:[{bearerAuth:[]}],
      description:'Chỉ ENTERPRISE. Phạm vi doanh nghiệp được xác định qua JWT. Doanh nghiệp công bố trực tiếp trong Hạn 1 do QHDN thiết lập. Hạn 2 nhận ứng tuyển vào tin đã công bố còn hiệu lực.',
      parameters:[...path.matchAll(/\{([^}]+)\}/g)].map(m=>({in:'path',name:m[1],required:true,schema:id})).concat(Object.entries(filters).map(([name,schema])=>({in:'query',name,required:false,schema}))),
      ...(properties ? {requestBody:{required:true,content:{'application/json':{schema:{type:'object',additionalProperties:false,minProperties:1,properties,required}}}}} : {}),
      responses:{[status]:{description:'Success: {success:true,data:...}'},400:{description:'Invalid fields'},401:{description:'JWT required'},403:{description:'Enterprise membership required'},404:{description:'Record not found'},409:{description:'Workflow, deadline or capacity conflict'}}};
  };
  add('get','/api/enterprise/recruitment/windows','Xem đợt tuyển dụng và hạn doanh nghiệp được đăng tin',{...page,academicPeriodId:id});
  add('get','/api/enterprise/recruitment/posts','Danh sách tổng hợp tin, đầy đủ vị trí, mô tả và chỉ tiêu',{...page,windowId:id,postId:id,positionId:id,status:{type:'string',enum:['DRAFT','PENDING_REVIEW','REJECTED','PUBLISHED','CLOSED'],description:'CLOSED chỉ gồm tin đã công bố và hết hạn ứng tuyển. Danh sách loại trừ tin từng bị đóng thủ công.'}});
  add('post','/api/enterprise/recruitment/posts','Tạo tin tuyển dụng cho một vị trí',{}, {windowId:id,idempotencyKey:{...text(100),description:'Gửi lại cùng khóa và nội dung trả về tin hiện có với replayed=true, hoặc 404 nếu tin đã bị xóa. Nội dung khác trả 409.'},...fields,positions:{...fields.positions,maxItems:1}},['windowId','title','content','positions'],201);
  add('patch','/api/enterprise/recruitment/posts/{id}','Chỉnh sửa tin nháp hoặc lưu và công bố trong Hạn 1',{},fields);
  add('post','/api/enterprise/recruitment/posts/{id}/publish','Công bố tin nháp trong Hạn 1');
  add('delete','/api/enterprise/recruitment/posts/{id}','Xóa vĩnh viễn tin nháp');
  const remove = spec.paths['/api/enterprise/recruitment/posts/{id}'].delete;
  remove.description = 'Doanh nghiệp chỉ có thể xóa vĩnh viễn tin nháp của mình chưa từng công bố. Tin từng công bố, có hồ sơ ứng tuyển hoặc được đợt khác tham chiếu sẽ trả 409. Vị trí dùng chung hoặc có dữ liệu liên quan được giữ lại.';
  remove.responses[200].content = {'application/json':{schema:{type:'object',properties:{
    success:{type:'boolean'},data:{type:'object',properties:{id,deleted:{type:'boolean',enum:[true]}}}
  }}}};
  const windows = spec.paths['/api/enterprise/recruitment/windows'].get;
  windows.description = 'Danh sách đợt thuộc học kỳ đang diễn ra hoặc đã đóng theo lịch Việt Nam. canCreate cho biết có thể tạo tin trong học kỳ hiện hành. accepting cho biết Hạn 1 đang diễn ra. Đợt cũ còn kiểm tra có cửa sổ đăng ký OJT đang mở trước khi công bố.';
  const windowResponse = {type:'object',properties:{id,ojtSemesterId:id,academicPeriodId:id,periodCode:{type:'string'},periodName:{type:'string'},name:{type:'string'},
    startsAt:{...time,description:'Bắt đầu cho phép doanh nghiệp đăng/chỉnh sửa tin.'},endsAt:{...time,description:'Hạn cuối doanh nghiệp đăng/chỉnh sửa tin.'},
    status:{type:'string',enum:['DRAFT','OPEN','CLOSED']},periodStatus:{type:'string',enum:['ACTIVE','CLOSED']},
    accepting:{type:'boolean',description:'Đang trong thời gian đăng tin.'},canCreate:{type:'boolean',description:'Đợt thuộc học kỳ chính đang diễn ra và liên kết đúng kỳ OJT.'},canEdit:{type:'boolean'},
    postingDeadlineAt:time,deadlineManagedBy:{type:'string',enum:['QHDN']},editLockCode:{type:'string',nullable:true},studentRegistrationWindow:{type:'object',nullable:true,properties:{id,name:{type:'string'},startsAt:time,endsAt:time}},createdAt:time,updatedAt:time}};
  windows.responses[200].content = {'application/json':{schema:{type:'object',properties:{success:{type:'boolean'},data:{type:'object',properties:{items:{type:'array',items:windowResponse},total:{type:'integer'},page:id,limit:id}}}}}};
  const update = spec.paths['/api/enterprise/recruitment/posts/{id}'].patch;
  update.description = 'Chỉ sửa tin DRAFT thuộc doanh nghiệp trong JWT. Mặc định tiếp tục lưu DRAFT, kể cả đã hết Hạn 1 hoặc sinh viên đang xét tuyển. status=PUBLISHED lưu và công bố trực tiếp trong cùng giao dịch trong Hạn 1. Ngoài hạn trả 409. Nếu gửi positions, phải giữ đủ vị trí đã lưu kèm id và không thêm vị trí mới vào tin đã có vị trí. Không truyền windowId hoặc companyId. QHDN quản lý deadlineAt. Vị trí nháp ở trạng thái CLOSED và chuyển OPEN khi công bố.';
  update.requestBody.content['application/json'].examples = {
    content:{summary:'Chỉnh sửa nội dung tin',value:{title:'Tuyển thực tập sinh Backend',content:'Phát triển API và hệ thống nội bộ',benefits:'Có mentor hướng dẫn'}},
    positions:{summary:'Sửa vị trí và chỉ tiêu (thay id bằng ID vị trí thực, giữ đủ vị trí cũ)',value:{positions:[{id:6,title:'Backend Intern',description:'Phát triển REST API',requiredSkills:'TypeScript\nPostgreSQL',preferredSkills:'Git',suitableMajors:'Công nghệ thông tin',otherRequirements:'',capacity:5,location:'TP.HCM',workMode:'HYBRID'}]}}
  };
  spec.paths['/api/enterprise/recruitment/posts'].get.responses[200].content = {'application/json':{schema:{type:'object',properties:{
    success:{type:'boolean'},data:{type:'object',properties:{items:{type:'array',items:{type:'object',properties:{id,windowId:id,title:text(500),content:text(30000),status:{type:'string'},publishedAt:{...time,nullable:true},deadlineAt:time,postingDeadlineAt:time,deadlineManagedBy:{type:'string',enum:['QHDN']},requiresReview:{type:'boolean',enum:[false]},canEdit:{type:'boolean'},canDelete:{type:'boolean'},canPublish:{type:'boolean'},deleted:{type:'boolean'},deletedAt:{...time,nullable:true},editLockCode:{type:'string',nullable:true},studentRegistrationWindow:windowResponse.properties.studentRegistrationWindow,positions:{type:'array',items:positionResponse}}}},
      total:{type:'integer'},page:id,limit:id,summary:{type:'object',properties:{totalPosts:{type:'integer'},totalPositions:{type:'integer'},totalCapacity:{type:'integer'},acceptedStudents:{type:'integer'},remainingSlots:{type:'integer'}}}}}
  }}}};
}
