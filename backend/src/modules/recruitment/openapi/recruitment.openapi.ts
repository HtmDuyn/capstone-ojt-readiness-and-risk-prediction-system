type Spec=Record<string,any>;

export function addRecruitmentOperations(spec:Spec) {
 const id={type:'integer',minimum:1,maximum:2147483647},text=(maxLength:number)=>({type:'string',maxLength}),time={type:'string',format:'date-time'};
 const page={page:{...id,default:1},limit:{...id,maximum:100,default:20}},reason=text(2000);
 const add=(method:string,path:string,summary:string,roles:string[],filters:Spec={},body?:Spec,required:string[]=[])=>{
  const parameters=[...path.matchAll(/\{([^}]+)\}/g)].map(m=>({in:'path',name:m[1],required:true,schema:id}));
  parameters.push(...Object.entries(filters).map(([name,schema])=>({in:'query',name,required:false,schema})));
  spec.paths[path]??={};spec.paths[path][method]={tags:roles.includes('ENTERPRISE')?['Enterprise','QHDN recruitment']:['QHDN recruitment'],summary,
   description:'Roles: '+roles.join(' / ')+'. An ongoing regular semester may have multiple recruitment rounds with non-overlapping half-open intervals, entirely within the semester. Each create request adds one round to the semester campaign. Supplemental future rounds may be opened while an earlier round is ongoing; phase actions still wait for their scheduled start. Applications may overlap posting: application start must be strictly after posting start, and application end strictly after posting end. Responses end at or after applications. Undecided applications are automatically rejected after the response deadline.',
   security:[{bearerAuth:[]}],parameters,
   ...(body?{requestBody:{required:true,content:{'application/json':{schema:{type:'object',additionalProperties:false,properties:body,required}}}}}:{}),
   responses:{[method==='post'&&path==='/api/recruitment/windows'?201:200]:{description:'Success: {success:true,data:...}'},400:{description:'Invalid input'},401:{description:'JWT required'},403:{description:'Role or ownership denied'},404:{description:'Not found'},409:{description:'Closed, expired, duplicate or invalid workflow state'}}};
 };
 const staff=['ADMIN','OJT_COORD'],read=[...staff,'ENTERPRISE'];
 const allRoles=['ADMIN','ACADEMIC','OJT_COORD','ENTERPRISE','STUDENT'];
 add('get','/api/accounts/me/notifications','List own notifications and unread count',allRoles,page);
 add('patch','/api/accounts/me/notifications/{id}','Mark own notification as read',allRoles,{}, {isRead:{type:'boolean',enum:[true]}},['isRead']);
 add('get','/api/qhdn/placements','List handed-off students, coordination history and actual receipts',staff,{ojtSemesterId:id});
 add('get','/api/qhdn/placements/summary','Summarize placement counts for an OJT semester',staff,{ojtSemesterId:id});
 add('post','/api/qhdn/placements','QHDN điều phối đến một doanh nghiệp (companyId) hoặc một vị trí (positionId). Trong thời hạn của một đợt tuyển, chỉ điều phối hồ sơ đã bị doanh nghiệp từ chối.',staff,{}, {studentId:id,ojtSemesterId:id,positionId:id,companyId:id,source:{type:'string',enum:['QHDN_APPLICATION','QHDN_COORDINATION']},reason},['studentId','ojtSemesterId','source','reason']);
 add('post','/api/qhdn/placements/bulk','QHDN điều phối một nhóm sinh viên cùng kỳ đến một doanh nghiệp và nhận kết quả từng hồ sơ',staff,{}, {studentIds:{type:'array',minItems:1,maxItems:10,items:id},ojtSemesterId:id,companyId:id,reason},['studentIds','ojtSemesterId','companyId','reason']);
 add('post','/api/qhdn/placements/{id}/receive','Record actual receipt after enterprise acceptance; exceeding capacity is allowed with a reason',staff,{},{reason},['reason']);
 const phaseKeys=['postingStartsAt','postingEndsAt','applicationStartsAt','applicationEndsAt','resultsStartsAt','resultsEndsAt'];
 const child={type:'object',additionalProperties:false,required:['name',...phaseKeys],properties:{name:text(150),...Object.fromEntries(phaseKeys.map(key=>[key,time]))}};
 const window={academicPeriodId:id,name:text(150),startsAt:time,endsAt:time,reason,supplemental:{type:'boolean',default:false,description:'Optional hint; existing semester campaigns are reused automatically.'},rounds:{type:'array',minItems:1,maxItems:1,items:child}};
 add('post','/api/recruitment/windows','Create a three-phase recruitment intake for the current academic semester',staff,{},window,['academicPeriodId','name','startsAt','endsAt','rounds']);
 add('get','/api/recruitment/windows','List campaign rounds, current phase and result summaries',staff,{academicPeriodId:id});
 add('patch','/api/recruitment/windows/{id}/schedule','QHDN edits a draft or the remaining future boundaries of an unexpired open round',['OJT_COORD'],{}, {name:text(150),reason,...Object.fromEntries(phaseKeys.map(key=>[key,time]))},['name','reason',...phaseKeys]);
 add('delete','/api/recruitment/windows/{id}','QHDN deletes a draft that has never been opened and has no linked data',['OJT_COORD']);
 add('post','/api/recruitment/windows/{id}/finalize','Reject overdue pending applications and finalize recruitment summary',staff,{},{reason},['reason']);
 add('patch','/api/recruitment/windows/{id}','Open a round for the current semester, close a round, or extend currently open phases',staff,{},{name:text(150),status:{type:'string',enum:['OPEN','CLOSED']},reason,postingEndsAt:time,applicationEndsAt:time,resultsEndsAt:time});
 add('get','/api/recruitment/posts','Danh sách tin tuyển dụng kèm vị trí và chỉ tiêu',read,{...page,companyId:{...id,description:"Enterprise ID; enterprise accounts may only select their own company. Omit status to include all states."},postId:id,windowId:id,academicPeriodId:id,status:{type:'string',enum:['DRAFT','PENDING_REVIEW','PUBLISHED','REJECTED','CLOSED','ARCHIVED']}});
 add('post','/api/recruitment/posts/{id}/close','QHDN đóng tin và ngừng nhận vào các vị trí liên quan',staff,{}, {reason},['reason']);
}
