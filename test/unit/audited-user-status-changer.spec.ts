import { ServiceError } from '../../src/application/errors/service-error';
import { AuditedUserStatusChanger } from '../../src/application/use-cases/audited-user-status-changer';
import { AccountStatus } from '../../src/domain/enums/account-status';
import { Role } from '../../src/domain/enums/role';

const actor = {
  id: 'a327c88d-a305-4f9e-9ca5-8d4ed4b384ce',
  role: Role.MANAGER,
  status: AccountStatus.ACTIVE,
};
const target = {
  id: '3d486c9b-350a-414e-9eb1-c38a1b9e7590',
  username: 'target',
  fullName: 'Test User',
  role: Role.STAFF,
  status: AccountStatus.LOCKED,
  createdAt: new Date('2026-11-29T00:00:00.000Z'),
  updatedAt: new Date('2026-11-29T01:00:00.000Z'),
};

describe('AuditedUserStatusChanger Decorator', () => {
  it('records only the approved audit fields and returns the underlying result', async () => {
    const inner = { execute: jest.fn().mockResolvedValue(target) };
    const record = jest.fn();
    const changer = new AuditedUserStatusChanger(inner, record);

    await expect(
      changer.execute(actor, target.id, AccountStatus.LOCKED),
    ).resolves.toBe(target);
    expect(inner.execute).toHaveBeenCalledWith(
      actor,
      target.id,
      AccountStatus.LOCKED,
    );
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith({
      event: 'user.account_status.set',
      actorId: actor.id,
      targetId: target.id,
      status: AccountStatus.LOCKED,
      occurredAt: expect.any(String),
    });
  });

  it('does not record a rejected status operation as accepted', async () => {
    const failure = new ServiceError('FORBIDDEN');
    const inner = { execute: jest.fn().mockRejectedValue(failure) };
    const record = jest.fn();
    const changer = new AuditedUserStatusChanger(inner, record);

    await expect(
      changer.execute(actor, target.id, AccountStatus.LOCKED),
    ).rejects.toBe(failure);
    expect(record).not.toHaveBeenCalled();
  });

  it('preserves the completed operation if the audit sink fails', async () => {
    const inner = { execute: jest.fn().mockResolvedValue(target) };
    const record = jest.fn(() => {
      throw new Error('test sink unavailable');
    });
    const changer = new AuditedUserStatusChanger(inner, record);

    await expect(
      changer.execute(actor, target.id, AccountStatus.LOCKED),
    ).resolves.toBe(target);
    expect(record).toHaveBeenCalledTimes(1);
  });
});
