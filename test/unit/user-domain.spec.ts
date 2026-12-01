import { User } from '../../src/domain/entities/user';
import { AccountStatus } from '../../src/domain/enums/account-status';
import { Role } from '../../src/domain/enums/role';
import { Username } from '../../src/domain/value-objects/username';

const id = 'e20b1520-3360-4d86-bce0-dfd85caae4aa';
const createdAt = new Date('2026-11-29T00:00:00.000Z');

describe('User Domain', () => {
  it('creates an active account and applies profile, role and status changes', () => {
    const user = User.create(
      {
        id,
        username: '  Linh  ',
        fullName: 'Linh',
        role: Role.STAFF,
      },
      createdAt,
    );
    expect(user.isActive()).toBe(true);
    user.updateProfile({ username: 'LINH.MOI', fullName: 'Nguyễn Linh' });
    user.changeRole(Role.MANAGER);
    user.lock();
    expect(user.isActive()).toBe(false);
    expect(user.toProfile()).toEqual({
      id,
      username: 'linh.moi',
      fullName: 'Nguyễn Linh',
      role: Role.MANAGER,
      status: AccountStatus.LOCKED,
      createdAt,
      updatedAt: createdAt,
    });
    user.unlock();
    expect(user.isActive()).toBe(true);
  });

  it('rehydrates a locked account with the same profile and timestamps', () => {
    const profile = {
      id,
      username: 'linh',
      fullName: 'Linh',
      role: Role.STAFF,
      status: AccountStatus.LOCKED,
      createdAt,
      updatedAt: new Date('2026-11-29T08:00:00.000Z'),
    };
    const legacySnapshot = { ...profile, passwordHash: 'test-hash' };
    const user = User.restore(legacySnapshot);
    expect(user.toProfile()).toEqual(profile);
    expect(user.toProfile().updatedAt).toBe(profile.updatedAt);
    expect(user.status).toBe(AccountStatus.LOCKED);
  });

  it.each([' ', '\0', 'a'.repeat(51)])(
    'rejects a username outside the canonical range',
    (input) => {
      expect(() => Username.from(input)).toThrow('username');
    },
  );
});
