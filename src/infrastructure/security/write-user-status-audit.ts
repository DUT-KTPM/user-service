import type { UserStatusAudit } from '../../application/use-cases/audited-user-status-changer';

export function writeUserStatusAudit(entry: UserStatusAudit): void {
  // Structured to let the runtime collect audit events from stdout.
  console.info(JSON.stringify(entry));
}
