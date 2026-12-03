// Shared error shape consumed by the HTTP error handler.
export const applicationError = (message: string, statusCode: number, errorCode: string) =>
  Object.assign(new Error(message), { statusCode, errorCode });
