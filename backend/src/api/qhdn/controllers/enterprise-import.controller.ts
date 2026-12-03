import type { Request,RequestHandler } from 'express';
import { importAccounts } from '../../../modules/imports/accounts/import.service';
import { fail } from '../../../modules/imports/accounts/import.validation';

const handleImport = (preview: boolean): RequestHandler => async (req: Request, res, next) => {
  try {
    if (!(req.user!.roleCode === 'OJT_COORD' && req.body?.kind === 'ENTERPRISE')) {
      throw fail('Use student-imports for students; this endpoint imports enterprises for QHDN.', 403, 'FORBIDDEN');
    }
    res.json({ success: true, ...await importAccounts(req.body, req.user!.userId, preview) });
  } catch (error) { next(error); }
};

export const previewEnterpriseImport = handleImport(true);

export const commitEnterpriseImport = handleImport(false);
