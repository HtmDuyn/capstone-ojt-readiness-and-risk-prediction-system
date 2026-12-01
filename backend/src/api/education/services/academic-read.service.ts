import { listRecords, resources, type Resource } from '../../../modules/academic/academic.repository';

export { resources };
export type { Resource };

export const listAcademicRecords = (resource: Resource, params: Record<string, unknown>, forCoordinator: boolean) =>
  listRecords(resource, params, forCoordinator);
