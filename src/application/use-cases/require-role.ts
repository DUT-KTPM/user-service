import type { UserAuthStatus } from '../../domain/entities/user';
import { AccountStatus } from '../../domain/enums/account-status';
import { Role } from '../../domain/enums/role';
import { ServiceError } from '../errors/service-error';

export function requireRole(actor: UserAuthStatus, ...allowed: Role[]): void {
  if (actor.status !== AccountStatus.ACTIVE)
    throw new ServiceError('ACCOUNT_LOCKED');
  if (!allowed.includes(actor.role)) throw new ServiceError('FORBIDDEN');
}
