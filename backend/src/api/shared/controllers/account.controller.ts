import type { RequestHandler } from 'express';
import { parseUpdateOwnProfileInput } from '../../../modules/accounts/account/account.schema';
import { updateProfile } from '../../../modules/accounts/account/account.service';

export const updateMyProfile: RequestHandler = async (req, res, next) => {
  try {
    const account = await updateProfile(req.user!.userId, parseUpdateOwnProfileInput(req.body));
    res.status(200).json({ success: true, message: 'Profile updated successfully.', account });
  } catch (error) {
    next(error);
  }
};
