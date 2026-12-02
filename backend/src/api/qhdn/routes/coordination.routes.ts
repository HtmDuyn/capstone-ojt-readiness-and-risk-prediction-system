import { getQhdnPlacements, getQhdnPlacementsSummary, postQhdnPlacements, getQhdnEligibleStudents, getQhdnCoordinationStudents, getQhdnStudentsId, getQhdnCompaniesIdProfile, patchQhdnCompaniesIdAccess, postOjtCoordinations, postOjtCoordinationsIdDecision, postOjtCoordinationsIdReassign, getQhdnDashboardSummary, getQhdnReportsExport, listCatalog } from '../controllers/coordination.controller';

import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';


const router=Router();
const staff=[authenticate,authorizeRoles('ADMIN','OJT_COORD')];
const admin=[authenticate,authorizeRoles('ADMIN')];
router.get('/qhdn/placements',...staff,getQhdnPlacements);
router.get('/qhdn/placements/summary',...staff,getQhdnPlacementsSummary);
router.post('/qhdn/placements',...staff,postQhdnPlacements);
router.get('/qhdn/eligible-students',...staff,getQhdnEligibleStudents);
router.get('/qhdn/coordination-students',...staff,getQhdnCoordinationStudents);
router.get('/qhdn/students/:id',...staff,getQhdnStudentsId);
router.get('/qhdn/companies/:id/profile',...staff,getQhdnCompaniesIdProfile);
router.patch('/qhdn/companies/:id/access',...staff,patchQhdnCompaniesIdAccess);
for(const [path,resource] of [['companies','companies'],['positions','positions'],['ojt-coordinations','coordinations'],['assignments','assignments'],['internship-evaluations','evaluations']] as const){
  router.get(`/${path}`,...staff,listCatalog(resource));
}
router.post('/ojt-coordinations',...admin,postOjtCoordinations);
router.post('/ojt-coordinations/:id/decision',...admin,postOjtCoordinationsIdDecision);
router.post('/ojt-coordinations/:id/reassign',...admin,postOjtCoordinationsIdReassign);
router.get('/qhdn/dashboard/summary',...staff,getQhdnDashboardSummary);
router.get('/qhdn/reports/export',...staff,getQhdnReportsExport);
export default router;
