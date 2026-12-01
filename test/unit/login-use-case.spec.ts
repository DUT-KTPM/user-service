import { LoginUseCase } from '../../src/application/use-cases/login.use-case';
import { AccountStatus } from '../../src/domain/enums/account-status';
import { Role } from '../../src/domain/enums/role';
import type { UserLoginCredentials } from '../../src/domain/repositories/user.repository.interface';

const credentials: UserLoginCredentials = {
  id: '51601337-66e0-48fe-92d6-fb249aaf2575',
  username: 'linh',
  fullName: 'Nguyễn Linh',
  role: Role.STAFF,
  status: AccountStatus.ACTIVE,
  passwordHash: 'fixture-password-hash',
};
const input = { username: '  LINH ', password: 'fixture-password' };

function createLogin(
  record: UserLoginCredentials | null,
  passwordMatches = true,
) {
  const findLoginCredentials = jest.fn(async () => record);
  const matches = jest.fn(async () => passwordMatches);
  const issue = jest.fn(() => ({
    accessToken: 'fixture-token',
    expiresIn: 1800 as const,
  }));
  const useCase = new LoginUseCase(
    { findLoginCredentials },
    { matches },
    { issue },
  );
  return { useCase, findLoginCredentials, matches, issue };
}

describe('LoginUseCase through its ports', () => {
  it('normalizes the username, compares the stored hash, and issues a token without returning the hash', async () => {
    const { useCase, findLoginCredentials, matches, issue } =
      createLogin(credentials);

    await expect(useCase.execute(input)).resolves.toEqual({
      accessToken: 'fixture-token',
      expiresIn: 1800,
      user: {
        id: credentials.id,
        username: credentials.username,
        fullName: credentials.fullName,
        role: credentials.role,
      },
    });
    expect(findLoginCredentials).toHaveBeenCalledWith('linh');
    expect(matches).toHaveBeenCalledWith(
      input.password,
      credentials.passwordHash,
    );
    expect(issue).toHaveBeenCalledTimes(1);
    expect(issue).toHaveBeenCalledWith(credentials.id);
  });

  it('rejects an unknown username before checking or issuing credentials', async () => {
    const { useCase, matches, issue } = createLogin(null);

    await expect(useCase.execute(input)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(matches).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it('does not reveal the lock status when the password is incorrect', async () => {
    const { useCase, matches, issue } = createLogin(
      { ...credentials, status: AccountStatus.LOCKED },
      false,
    );

    await expect(useCase.execute(input)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(matches).toHaveBeenCalledWith(
      input.password,
      credentials.passwordHash,
    );
    expect(issue).not.toHaveBeenCalled();
  });

  it('rejects a locked account with a matching password before issuing a token', async () => {
    const { useCase, matches, issue } = createLogin({
      ...credentials,
      status: AccountStatus.LOCKED,
    });

    await expect(useCase.execute(input)).rejects.toMatchObject({
      code: 'ACCOUNT_LOCKED',
    });
    expect(matches).toHaveBeenCalledWith(
      input.password,
      credentials.passwordHash,
    );
    expect(issue).not.toHaveBeenCalled();
  });
});
