import { CRITERIA } from '../../modules/student-portal/job-matching/matching-policy';
import { ROLE_CODES } from '../../modules/auth/auth.types';

type Schema=Record<string,any>;
const text=(maxLength=200):Schema=>({type:'string',maxLength});
const id:Schema={type:'integer',minimum:1,maximum:2147483647};
const status=(...values:string[]):Schema=>({type:'string',enum:values});
const paged={page:{...id,default:1},limit:{type:'integer',minimum:1,maximum:100,default:20}};
const company={code:text(20),name:text(200),address:text(300),industry:text(100),contactPersonName:text(100),contactPhone:text(20),contactEmail:{type:'string',format:'email',maxLength:100},status:status('ACTIVE','INACTIVE')};
export function addAdminOperations(spec:Schema):Schema {
 const add=(method:string,path:string,summary:string,body?:Schema,required:string[]=[],filters?:Schema,response=200)=>{
  const parameters:Schema[]=[...path.matchAll(/\{([^}]+)\}/g)].map(m=>({name:m[1],in:'path',required:true,schema:id}));
  for(const [name,schema]of Object.entries(filters??{}))parameters.push({name,in:'query',required:name==='type',schema});
  const operation:Schema={tags:['Admin'],summary,security:[{bearerAuth:[]}],parameters,responses:{[response]:{description:'Success'},400:{description:'Invalid input'},401:{description:'JWT required or expired'},403:{description:'ADMIN role required'},404:{description:'Record not found'},409:{description:'Business rule conflict'},422:{description:'Invalid scope'},503:{description:'Required service is not configured'}}};
  if(body)operation.requestBody={required:true,content:{'application/json':{schema:{type:'object',additionalProperties:false,properties:body,required}}}};
  spec.paths[path]??={};spec.paths[path][method]=operation;
 };
 add('post','/api/auth/users/password-reset','Queue temporary password email and revoke previous JWTs',{userId:id},['userId'],undefined,202);
 add('post','/api/admin/dashboard','System overview',{section:{...status('all','summary'),default:'summary'}});
 add('post','/api/students','Create profile for an existing active STUDENT account',{userId:id,studentCode:text(20),programId:id,enrollmentYear:{type:'integer',minimum:1900,maximum:2200},currentSemester:{type:'integer',minimum:1,maximum:100}},['userId','studentCode'],undefined,201);
 add('patch','/api/companies/{id}','Update company',company);
 add('post','/api/admin/audit-logs/list','Danh sách nhật ký hoạt động chi tiết',{
  ...paged,logId:id,userId:id,roleCode:{...status(...ROLE_CODES),description:'Vai trò hiện tại của người thực hiện'},entityType:text(100),entityId:id,action:text(100),scope:status('ACCOUNT'),
  fromDate:{type:'string',format:'date',description:'Ngày bắt đầu theo giờ Việt Nam, tính cả ngày này.'},
  toDate:{type:'string',format:'date',description:'Ngày kết thúc theo giờ Việt Nam, tính cả ngày này.'},
 });
 const providerPath='/api/admin/ai-config/provider';
 add('get',providerPath,'Xem cấu hình Gemini đang dùng');
 spec.paths[providerPath].get.responses[200]={
  description:'Trạng thái cấu hình tại backend. Không trả khóa API và không gọi Gemini.',
  content:{'application/json':{schema:{type:'object',properties:{
   success:{type:'boolean'},
   data:{type:'object',properties:{
    enabled:{type:'boolean'},model:{type:'string',nullable:true},
    apiKeyConfigured:{type:'boolean'},timeoutSeconds:{type:'integer'},
   }},
  }}}},
 };
 const matchingSettingsPath='/api/admin/ai-config/job-matching';
 const weights=Object.fromEntries(CRITERIA.map(key=>[key,{type:'integer',minimum:0,maximum:100}]));
 add('get',matchingSettingsPath,'Xem trọng số gợi ý vị trí thực tập');
 add('put',matchingSettingsPath,'Lưu trọng số gợi ý vị trí thực tập',weights,CRITERIA);
 const matchingSettings=spec.paths[matchingSettingsPath];
 matchingSettings.put.description='Cấu hình dùng chung cho mọi sinh viên. Tổng bốn trọng số phải bằng 100.';
 const matchingWeights={type:'object',properties:weights,required:CRITERIA};
 const matchingSettingsResponse={
  description:'Trọng số đang áp dụng và trọng số mặc định.',
  content:{'application/json':{schema:{type:'object',properties:{success:{type:'boolean'},data:{type:'object',properties:{weights:matchingWeights,defaults:matchingWeights}}}}}},
 };
 matchingSettings.get.responses[200]=matchingSettingsResponse;
 matchingSettings.put.responses[200]=matchingSettingsResponse;
 const logList=spec.paths['/api/admin/audit-logs/list'].post;
 logList.description='ADMIN xem danh sách log mới nhất trước; bộ lọc trong JSON body. Gửi {} để lấy trang đầu. Bản demo trả toàn bộ nội dung log đã lưu, không che dữ liệu. detail giải mã JSON nếu hợp lệ; rawLog giữ đầy đủ bản ghi gốc, kể cả Detail dạng text và IPAddress.';
 logList.requestBody.content['application/json'].example={page:1,limit:20,roleCode:'STUDENT',entityType:'TaskProgressUpdates',action:'SUBMIT_TASK',fromDate:'2026-12-01',toDate:'2026-12-09'};
 const logItem={type:'object',properties:{id,userId:{...id,nullable:true},entityType:text(100),entityId:{...id,nullable:true},action:text(100),createdAt:{type:'string',format:'date-time'},ipAddress:{type:'string',nullable:true},detail:{description:'Nội dung nguyên vẹn: JSON đã parse hoặc chuỗi gốc; không che trường nào.',nullable:true},rawLog:{type:'object',additionalProperties:true,description:'Tất cả cột của bản ghi AuditLogs nguyên gốc.'},user:{type:'object',nullable:true,properties:{id,username:text(100),fullName:text(150),email:{type:'string',format:'email'},status:text(30),roleId:id,roleCode:text(30),roleName:text(100)}}}};
 logList.responses[200]={description:'Danh sách nhật ký đầy đủ có phân trang.',content:{'application/json':{schema:{type:'object',properties:{success:{type:'boolean'},data:{type:'object',properties:{items:{type:'array',items:logItem},total:{type:'integer',minimum:0},page:id,limit:{...id,maximum:100},actions:{type:'array',items:text(100)},entityTypes:{type:'array',items:text(100)}}}}}}}};

 return spec;
}
