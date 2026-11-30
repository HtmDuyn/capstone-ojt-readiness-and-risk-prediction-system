import { Router, type RequestHandler } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorizeRoles } from '../../middleware/authorize';
import { listRules,saveRule } from './eligibility.service';
import { listOjtEligibilityResults } from './frontend-results.service';
import { runManualOjtAssessment } from './automatic-assessment.service';
import { invalid } from '../students/student.validation';
import { requireJsonBody } from '../../middleware/json-body';
const router=Router(),staff=[authenticate,authorizeRoles('ADMIN','ACADEMIC')];
const handle=(work:(req:any)=>Promise<unknown>,code=200):RequestHandler=>async(req,res,next)=>{try{res.status(code).json({success:true,data:await work(req)});}catch(error){next(error);}};
router.get('/ojt-eligibility-results',...staff,handle(req=>listOjtEligibilityResults(req.query)));
router.post('/ojt-eligibility-results',...staff,requireJsonBody,handle(req=>{
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length)
    throw invalid('Không cần gửi kết quả xét; hệ thống tự đọc dữ liệu học vụ hiện tại.');
  return runManualOjtAssessment(req.user.userId);
}));
router.get('/ojt-rule-sets',...staff,handle(req=>listRules(req.query)));
router.post('/ojt-rule-sets',...staff,handle(req=>saveRule(req.body,req.user.userId),201));
export default router;
