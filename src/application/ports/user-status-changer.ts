import type { UserAuthStatus, UserProfile } from '../../domain/entities/user';
import type { AccountStatus } from '../../domain/enums/account-status';

// Shared GoF Component and runtime DI token for the controller.
export abstract class UserStatusChanger {
  abstract execute(
    actor: UserAuthStatus,
    targetId: string,
    status: AccountStatus,
  ): Promise<UserProfile>;
}
