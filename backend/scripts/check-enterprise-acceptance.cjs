const assert=require('node:assert/strict');
const {test}=require('node:test');
const repository=require('../dist/modules/academic/academic.repository');
const catalog=require('../dist/modules/qhdn/catalog.service');
const registrations=require('../dist/modules/ojt-registration/registration.service');
const admissions=require('../dist/modules/student-portal/admission.service');
let state;
const actor={userId:9,roleCode:'ENTERPRISE'};
const before={CoordinationID:27,EnterpriseID:7,RegistrationID:20,PositionID:3,
  Decision:'PENDING',Source:'QHDN_COORDINATION',ApplicationPostID:null,IsLatest:true,HasAssignment:false};
const client={async query(sql){
  if(sql.includes('FROM "StudentEnterpriseCoordination" co LEFT JOIN'))return {rows:[before]};
  if(sql.includes('FROM ojt_history."StudentEligibilityItems"'))return {rows:[]};
  if(sql.includes('FROM "InternshipPositions" p JOIN'))return {rows:[{
    EnterpriseID:7,CompanyStatus:'ACTIVE',Capacity:10,HasStudentAssignment:false,HasAcceptedCoordination:false,
  }]};
  if(sql.startsWith('UPDATE "StudentEnterpriseCoordination"')){
    state.writes++;
    return {rows:[{...before,Decision:'ACCEPTED'}]};
  }
  if(sql.includes('INSERT INTO "InternshipAssignments"')){state.assignments++;return {rows:[],rowCount:1};}
  throw Error('Unexpected SQL: '+sql);
}};
repository.academicTransaction=async(work,existingClient)=>work(existingClient??client);
catalog.assertScope=async()=>{};
catalog.refreshSlots=async()=>{};
catalog.log=async()=>{};
registrations.registrationRecord=async()=>({RegistrationID:20,StudentID:5,OJTSemesterID:8,
  Status:'SUBMITTED',ProgramID:state.programId,CurrentProgramID:1,WindowID:null});
admissions.studentAdmission=async()=>state.admission;
const {decision}=require('../dist/modules/qhdn/workflow.service');
const reset=(admission={source:'CALCULATED_ELIGIBILITY',status:'ELIGIBLE',isStale:false,roundId:null})=>
  state={admission,programId:1,writes:0,assignments:0};
const accept=()=>decision(27,{decision:'ACCEPTED',reason:'Doanh nghiệp xác nhận tiếp nhận'},actor,undefined,true);

test('Tiếp nhận hồ sơ QHDN có kết quả tính toán hợp lệ, không cần đợt ứng tuyển đang mở hay bàn giao cũ',async()=>{
  reset();
  const result=await accept();
  assert.equal(result.decision,'ACCEPTED');
  assert.equal(state.assignments,1);
});
test('Giữ luồng tiếp nhận từ kết quả đủ điều kiện đã lưu',async()=>{
  reset({source:'SAVED_ELIGIBILITY',status:'ELIGIBLE',isStale:false});
  await accept();
  assert.equal(state.assignments,1);
});
test('Không bỏ qua chương trình thay đổi hoặc kết quả hết hiệu lực/không đủ điều kiện',async()=>{
  reset();state.programId=2;
  await assert.rejects(accept(),{errorCode:'REGISTRATION_PROGRAM_CHANGED'});
  assert.equal(state.writes,0);
  reset({source:'CALCULATED_ELIGIBILITY',status:'ELIGIBLE',isStale:true});
  await assert.rejects(accept(),{errorCode:'ELIGIBILITY_RESULT_STALE'});
  assert.equal(state.writes,0);
  reset({source:'CALCULATED_ELIGIBILITY',status:'INELIGIBLE',isStale:false});
  await assert.rejects(accept(),{errorCode:'CONFIRMED_ELIGIBILITY_REQUIRED'});
  assert.equal(state.writes,0);
});
test('Hồ sơ không có điều kiện hợp lệ và không có bàn giao vẫn bị chặn',async()=>{
  reset(null);
  await assert.rejects(accept(),{errorCode:'REGISTRATION_NOT_HANDED_OFF'});
  assert.equal(state.writes,0);
});
