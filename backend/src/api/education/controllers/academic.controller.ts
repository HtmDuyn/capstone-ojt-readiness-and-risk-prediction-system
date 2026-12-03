import type { RequestHandler } from 'express';
import { createYearCalendar,getYearCalendar,updateYearCalendar } from '../../../modules/academic/calendar/calendar.service';
import { savePeriodResource } from '../../../modules/academic/calendar/period-resource.service';
import { listAcademicRecords,type Resource } from '../../../modules/academic/resources/academic-read.service';
import { saveResource } from '../../../modules/academic/resources/academic.service';
import { positiveId } from '../../../shared/validation/primitives';
import { respond } from './response';

export const getCalendar = respond(req => getYearCalendar(positiveId(req.params.id)));

export const putCalendar = respond(req => updateYearCalendar(positiveId(req.params.id), req.body, req.user!.userId));

export const listAcademicResource = (resource: Resource): RequestHandler => async (req, res, next) => {
  try {
    res.json({ success: true, ...await listAcademicRecords(resource, req.query as Record<string, unknown>, req.user!.roleCode === 'OJT_COORD') });
  } catch (error) {
    next(error);
  }
};

export const createAcademicResource = (resource: Resource): RequestHandler => respond(async req =>
  resource === 'academic-years'
    ? createYearCalendar(req.body, req.user!.userId)
    : resource === 'academic-periods'
      ? savePeriodResource(req.body, { userId: req.user!.userId, roleCode: req.user!.roleCode! })
      : saveResource(resource, req.body, req.user!.userId), 201);

export const patchAcademicResource = (resource: Resource): RequestHandler => respond(req =>
  saveResource(resource, req.body, req.user!.userId, positiveId(req.params.id)));
