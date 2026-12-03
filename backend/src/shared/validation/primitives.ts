import { inputError as academicError } from '../errors';

export function positiveId(value: unknown, field = 'id'): number {
  if (!((typeof value === 'string' && /^[1-9]\d*$/.test(value)) || typeof value === 'number')) throw academicError(`${field} must be a positive integer.`);
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 2147483647) throw academicError(`${field} must be a positive 32-bit integer.`);
  return n;
}

export function inputObject(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw academicError('JSON object is required.');
  const body = value as Record<string, unknown>;
  for (const key of Object.keys(body)) if (!keys.includes(key)) throw academicError(`Unknown field: ${key}.`);
  if (!Object.keys(body).length) throw academicError('Provide at least one field.');
  return body;
}

export function requiredText(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw academicError(`${field} is required and must contain at most ${max} characters.`);
  return value.trim();
}

export function enumValue(value: unknown, values: string[], name: string): string {
  if (typeof value !== 'string' || !values.includes(value)) throw academicError(`${name} must be ${values.join(', ')}.`);
  return value;
}

export function optionalText(value: unknown, name: string, max: number) { return value == null ? null : requiredText(value, name, max); }

export function score(value: unknown, max: number, name: string) {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max || Math.abs(value * 100 - Math.round(value * 100)) > 1e-7) throw academicError(`${name} must be a number between 0 and ${max}, with at most two decimals.`);
  return value;
}

export function batchId(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) throw academicError('Invalid import id.');
  return value;
}
