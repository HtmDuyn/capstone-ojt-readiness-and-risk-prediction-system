import type {
NextFunction,
Request,
RequestHandler,
Response,
} from "express";
import { parseLoginInput } from '../../../modules/auth/auth.schema';
import { changePassword,getUserById,loginUser,publicAuthUser,recordAccountSession } from '../../../modules/auth/auth.service';
import { resetPasswordWithCode,sendPasswordResetCode } from '../../../modules/auth/self-password-reset.service';
import { inputObject } from '../../../shared/validation/primitives';

export const forgotPassword: RequestHandler = async (req, res, next) => {
  try {
    const { email } = inputObject(req.body, ['email']);
    await sendPasswordResetCode(email);
    res.status(202).json({ success: true, message: 'Nếu email thuộc tài khoản đang hoạt động, hệ thống sẽ gửi mã xác nhận.' });
  } catch (error) { next(error); }
};

export const resetPassword: RequestHandler = async (req, res, next) => {
  try {
    const { email, code, newPassword } = inputObject(req.body, ['email', 'code', 'newPassword']);
    await resetPasswordWithCode(email, code, newPassword, req.ip);
    res.json({ success: true, message: 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.' });
  } catch (error) { next(error); }
};

export const changeOwnPassword: RequestHandler = async (req, res, next) => {
  try {
    await changePassword(req.user!.userId, req.body?.currentPassword, req.body?.newPassword, req.ip);
    res.json({ success: true, message: 'Password changed. Please login again.' });
  } catch (error) { next(error); }
};

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const {
      email,
      password,
    } = parseLoginInput(
      req.body,
    );

    const result =
      await loginUser(
        email,
        password,
        req.ip,
      );

    res.status(200).json({
      success: true,
      message:
        "Login successful",
      token:
        result.token,
      mustChangePassword: result.mustChangePassword,
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
};

export const getCurrentUser = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId =
      req.user?.userId;

    const user =
      await getUserById(
        userId,
      );

    if (!user) {
      res.status(404).json({
        success: false,

        errorCode:
          "USER_NOT_FOUND",

        message:
          "Authenticated user not found.",
      });

      return;
    }

    if (
      user.status?.toUpperCase() !==
      "ACTIVE"
    ) {
      res.status(403).json({
        success: false,

        errorCode:
          "ACCOUNT_INACTIVE",

        message:
          "This account is currently inactive or locked.",
      });

      return;
    }

    res.status(200).json({
      success: true,

      message:
        "User profile retrieved successfully",

      user: publicAuthUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await recordAccountSession(req.user!.userId, 'LOGOUT', req.ip);
    res.status(200).json({ success: true, message: "Logout successful" });
  } catch (error) {
    next(error);
  }
};
