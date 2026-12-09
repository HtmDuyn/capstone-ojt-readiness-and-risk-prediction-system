import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { authConfig } from "../../config/auth";
import { query } from "../../config/database";
import { writeTransaction } from "../../database/write-transaction";
import { audit } from "../system/audit.repository";

import {
  findByEmail,
  findById,
  replacePassword,
} from "./auth.repository";

import type { AuthError, AuthUserRecord } from "./auth.types";

export function publicAuthUser(user: AuthUserRecord) {
  return {
    ...(user.role_code === 'STUDENT' ? { studentId: user.studentId } : {}),
    mustChangePassword: user.must_change_password,
    id: user.id,
    username: user.username,
    email: user.email,
    phone: user.phone,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
    lastLoginAt: user.last_login_at,
    fullName: user.full_name,
    status: user.status,
    roleCode: user.role_code,
    roleName: user.role_name,
  };
}

const createAuthError = (
  message: string,
  statusCode: number,
  errorCode: string,
): AuthError => {
  return Object.assign(
    new Error(message),
    {
      statusCode,
      errorCode,
    },
  );
};

export const verifyPassword = async (
  inputPassword: string,
  storedHash: string,
): Promise<boolean> => {
  if (
    !inputPassword ||
    !storedHash
  ) {
    return false;
  }

  try {
    return await bcrypt.compare(
      inputPassword,
      storedHash,
    );
  } catch {
    return false;
  }
};

export const getUserById = async (
  userId: unknown,
): Promise<AuthUserRecord | null> => {
  const id = Number(userId);

  if (
    !Number.isInteger(id) ||
    id <= 0
  ) {
    return null;
  }

  return findById(id);
};

export const loginUser = async (
  email: unknown,
  password: unknown,
  ipAddress?: string,
): Promise<{
  token: string;
  mustChangePassword: boolean;
  user: ReturnType<typeof publicAuthUser>;
}> => {
  /*
   * Validate email.
   */
  const safeEmail =
    typeof email === "string"
      ? email.trim().toLowerCase()
      : "";

  /*
   * Không trim password vì khoảng trắng
   * có thể là một phần của password.
   */
  const safePassword =
    typeof password === "string"
      ? password
      : "";

  if (!safeEmail) {
    throw createAuthError(
      "Email is required.",
      400,
      "MISSING_EMAIL",
    );
  }

  if (!safePassword) {
    throw createAuthError(
      "Password is required.",
      400,
      "MISSING_PASSWORD",
    );
  }

  /*
   * Tìm user theo email.
   */
  const user =
    await findByEmail(
      safeEmail,
    );

  /*
   * Không tiết lộ email có tồn tại hay không.
   */
  if (!user) {
    throw createAuthError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS",
    );
  }

  /*
   * Chỉ tài khoản ACTIVE được login.
   */
  if (
    user.status?.toUpperCase() !== "ACTIVE" ||
    (user.role_code === 'ENTERPRISE' && !user.enterpriseActive)
  ) {
    throw createAuthError(
      "This account is currently inactive or locked.",
      403,
      "ACCOUNT_INACTIVE",
    );
  }

  /*
   * Verify bcrypt password.
   */
  const passwordValid =
    await verifyPassword(
      safePassword,
      user.password_hash,
    );

  if (!passwordValid) {
    throw createAuthError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS",
    );
  }

  if (user.must_change_password && (!user.temporary_password_expires_at || new Date(user.temporary_password_expires_at).getTime() <= Date.now())) {
    throw createAuthError('Temporary password expired. Contact your importing department.', 403, 'TEMPORARY_PASSWORD_EXPIRED');
  }

  const token =
    jwt.sign(
      {
        userId: user.id,
        username: user.username,
        roleCode: user.role_code,
        authVersion: user.auth_version,
      },
      authConfig.jwtSecret,
      {
        subject: String(user.id),
        expiresIn: authConfig.expiresIn,
      },
    );

  await recordAccountSession(user.id, 'LOGIN', ipAddress);
  return {
    token,
    mustChangePassword: user.must_change_password,
    user: publicAuthUser(user),
  };
};

export function recordAccountSession(userId: number, action: 'LOGIN' | 'LOGOUT', ipAddress?: string) {
  return audit({ query }, userId, 'Users', userId, action, null, null, undefined, ipAddress);
}

export async function changePassword(userId: number, currentPassword: unknown, newPassword: unknown, ipAddress?: string) {
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 12 || Buffer.byteLength(newPassword, 'utf8') > 72) {
    throw createAuthError('New password must have at least 12 characters and at most 72 UTF-8 bytes.', 400, 'INVALID_PASSWORD');
  }
  const user = await findById(userId);
  if (!user || !await verifyPassword(currentPassword, user.password_hash)) throw createAuthError('Current password is incorrect.', 401, 'INVALID_CREDENTIALS');
  if (await verifyPassword(newPassword, user.password_hash)) throw createAuthError('New password must differ from current password.', 400, 'PASSWORD_UNCHANGED');
  const hash = await bcrypt.hash(newPassword, 12);
  await writeTransaction(async client => {
    const result = await replacePassword(client, userId, hash, user.password_hash);
    if (!result.rowCount) throw createAuthError('Account changed or temporary password expired. Please login again.', 409, 'ACCOUNT_CHANGED');
    await audit(client, userId, 'Users', userId, 'CHANGE_PASSWORD', null, null, undefined, ipAddress);
  });
}
