import type { UserAuthStatus, UserProfile } from '../../domain/entities/user';
import type { AccountStatus } from '../../domain/enums/account-status';
import type { UserStatusChanger } from '../ports/user-status-changer';

export interface UserStatusAudit {
  event: 'user.account_status.set';
  actorId: string;
  targetId: string;
  status: AccountStatus;
  occurredAt: string;
}

export class AuditedUserStatusChanger implements UserStatusChanger {
  constructor(
    private readonly inner: UserStatusChanger,
    private readonly recordAudit: (entry: UserStatusAudit) => void,
  ) {}

  async execute(
    actor: UserAuthStatus,
    targetId: string,
    status: AccountStatus,
  ): Promise<UserProfile> {
    // The decorator only observes requests accepted by the component.
    // A repository error rejects before this reaches the audit sink.
    const user = await this.inner.execute(actor, targetId, status);
    try {
      this.recordAudit({
        event: 'user.account_status.set',
        actorId: actor.id,
        targetId: user.id,
        status: user.status,
        occurredAt: new Date().toISOString(),
      });
    } catch {
      // Logging is best effort. The account update has already committed.
    }
    return user;
  }
}
