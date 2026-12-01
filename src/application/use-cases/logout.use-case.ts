import type { UserAuthStatus } from '../../domain/entities/user';
import { Role } from '../../domain/enums/role';
import { requireRole } from './require-role';

export class LogoutUseCase {
  execute(actor: UserAuthStatus): void {
    // The client clears its token locally. The server checks the caller and
    // acknowledges the request with 204 according to the MVP contract.
    requireRole(actor, Role.MANAGER, Role.STAFF);
  }
}
