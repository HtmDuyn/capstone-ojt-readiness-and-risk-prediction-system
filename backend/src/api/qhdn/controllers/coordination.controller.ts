import { type RequestHandler } from 'express';
import { companyProfile,list } from '../../../modules/ojt-catalog/catalog-read.service';
import { setCompanyClassification } from '../../../modules/ojt-catalog/company-classification.service';
import { coordinate } from '../../../modules/ojt-coordination/workflow.service';
import { setCompanyAccess } from '../../../modules/qhdn/company-access/company-access.service';
import { placementBoard,placementDashboardSummary,supplementPlacement,supplementPlacements } from '../../../modules/qhdn/placements/placement.service';
import { dashboardSummary,report,reportCsv,reportQuery } from '../../../modules/qhdn/reports/report.service';
import { coordinationStudents } from '../../../modules/qhdn/students/coordination-students.service';
import { eligibleStudents } from '../../../modules/qhdn/students/eligible-students.service';
import { studentDossier } from '../../../modules/qhdn/students/student-profile.service';
import { positiveId } from '../../../shared/validation/primitives';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}};

export const listCatalog = (resource: Parameters<typeof list>[0]): RequestHandler =>
  handle(req => list(resource, req.query, req.user));

export const getQhdnPlacements = handle(req=>placementBoard(req.query,req.user));

export const getQhdnPlacementsSummary = handle(req=>placementDashboardSummary(req.query,req.user));

export const postQhdnPlacements = handle(req=>supplementPlacement(req.body,req.user),201);
export const postQhdnBulkPlacements = handle(req=>supplementPlacements(req.body,req.user));

export const getQhdnEligibleStudents = handle(req=>eligibleStudents(req.query,req.user));

export const getQhdnCoordinationStudents = handle(req=>coordinationStudents(req.query,req.user));

export const getQhdnStudentsId = handle(req=>studentDossier(positiveId(req.params.id),req.query,req.user));

export const getQhdnCompaniesIdProfile = handle(req=>companyProfile(positiveId(req.params.id),req.user));

export const patchQhdnCompaniesIdAccess = handle(req=>setCompanyAccess(positiveId(req.params.id),req.body,req.user));
export const patchQhdnCompaniesIdClassification = handle(req=>setCompanyClassification(positiveId(req.params.id),req.body,req.user));

export const postOjtCoordinations = handle(req=>coordinate(req.body,req.user),201);

export const postOjtCoordinationsIdReassign = handle(req=>coordinate(req.body,req.user,positiveId(req.params.id)),201);

export const getQhdnDashboardSummary = handle(req=>dashboardSummary(positiveId(req.query.ojtSemesterId,'ojtSemesterId'),req.user));

export const getQhdnReportsExport: RequestHandler = async(req,res,next)=>{
  try{
    const {type,format}=reportQuery(req.query,'export');
    const data=await report(type!,req.query,{userId:req.user!.userId,roleCode:req.user!.roleCode!},true);
    if(format==='json'){res.json({success:true,data});return;}
    res.setHeader('Content-Disposition',`attachment; filename="qhdn-${type}-report.csv"`);
    res.type('text/csv; charset=utf-8').send(reportCsv(type!,data.items));
  }catch(error){next(error);}
};
