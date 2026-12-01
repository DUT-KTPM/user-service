import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ServiceError } from '../../application/errors/service-error';
import { requireRole } from '../../application/use-cases/require-role';
import { Role } from '../../domain/enums/role';
import type { AccountRequest } from './account-request';

export class ManagerRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AccountRequest>();
    if (!request.currentAccount) throw new ServiceError('UNAUTHORIZED');
    requireRole(request.currentAccount, Role.MANAGER);
    return true;
  }
}
