export type ServiceErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'UNAUTHORIZED'
  | 'ACCOUNT_LOCKED'
  | 'FORBIDDEN'
  | 'USER_NOT_FOUND'
  | 'USERNAME_ALREADY_EXISTS'
  | 'DEPENDENCY_UNAVAILABLE';

// Holds a transport-neutral meaning. Presentation chooses the HTTP status.
export class ServiceError extends Error {
  constructor(readonly code: ServiceErrorCode) {
    super(code);
  }
}
