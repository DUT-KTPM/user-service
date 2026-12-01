import type { Request } from 'express';
import type { UserAuthStatus } from '../../domain/entities/user';

// Set by the verified bearer token and current-account guards in that order.
export interface AccountRequest extends Request {
  authenticatedId?: string;
  currentAccount?: UserAuthStatus;
}
