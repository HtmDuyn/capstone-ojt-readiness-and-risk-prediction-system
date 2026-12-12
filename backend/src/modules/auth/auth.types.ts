import type { JwtPayload } from "jsonwebtoken";

export const ROLE_CODES = ['ADMIN', 'ACADEMIC', 'OJT_COORD', 'STUDENT', 'ENTERPRISE'] as const;
export type RoleCode = typeof ROLE_CODES[number];

export interface AuthUserRecord {
  studentId: number | null;
  enterpriseId: number | null;
  enterpriseActive: boolean;
  id: number;
  username: string;
  email: string;
  phone: string | null;
  created_at: Date;
  updated_at: Date;
  last_login_at: Date | null;
  full_name: string;
  status: string;
  password_hash: string;
  must_change_password: boolean;
  temporary_password_expires_at: Date | null;
  auth_version: number;
  role_code: RoleCode | null;
  role_name: string | null;
}

export interface LoginInput {
  email?: unknown;
  password?: unknown;
}

export interface AuthError extends Error {
  statusCode: number;
  errorCode: string;
}

export interface AuthTokenPayload extends JwtPayload {
  authVersion: number;
  userId: number;
  username: string;
  roleCode: RoleCode | null;
}
