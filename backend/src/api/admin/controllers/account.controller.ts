import type { RequestHandler } from 'express';
import { parseAccountListQuery,parseCreateAccountInput,parseUpdateAccountInput } from '../../../modules/accounts/account/account.schema';
import { createNewAccount,getAccountRoles,getAccounts,updateAccount } from '../../../modules/accounts/account/account.service';
import { requestPasswordReset } from '../../../modules/auth/password-reset.service';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId } from '../../../shared/validation/primitives';

export const getRoles: RequestHandler = async (_req, res, next) => {
  try { res.json({ success: true, data: await getAccountRoles() }); }
  catch (error) { next(error); }
};

export const listAccounts: RequestHandler = async (req, res, next) => {
  try {
    if (Object.keys(req.query).length) {
      res.status(400).json({ success: false, errorCode: 'INVALID_ACCOUNT_SEARCH', message: 'Unknown account query parameter.' });
      return;
    }
    const result = await getAccounts(parseAccountListQuery(req.query));
    res.status(200).json({ success: true, ...result });
  } catch (error) { next(error); }
};

export const createAccount: RequestHandler = async (req, res, next) => {
  try {
    const account = await createNewAccount(parseCreateAccountInput(req.body));
    const { emailDelivery, ...created } = account;
    res.status(201).json({ success: true, message: 'Account created successfully.', account: created, emailDelivery });
  } catch (error) { next(error); }
};

export const updateAccountById: RequestHandler = async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.query).length) {
      res.status(400).json({ success: false, errorCode: 'INVALID_ACCOUNT_INPUT', message: 'Provide userId and account fields in a JSON object body.' });
      return;
    }
    const { userId, ...fields } = req.body;
    const account = await updateAccount(userId, parseUpdateAccountInput(fields), req.user!.userId, req.user!.roleCode);
    res.status(200).json({ success: true, message: 'Account updated successfully.', account });
  } catch (error) { next(error); }
};

export const resetAccountPassword: RequestHandler = async (req, res, next) => {
  try {
    if (Object.keys(req.query).length) throw invalid('Provide userId in the JSON body, not query parameters.');
    const body = inputObject(req.body, ['userId']);
    res.status(202).json({ success: true, data: await requestPasswordReset(positiveId(body.userId, 'userId'), req.user!.userId) });
  } catch (error) { next(error); }
};
