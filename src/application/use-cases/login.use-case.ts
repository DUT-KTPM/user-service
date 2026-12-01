import { AccountStatus } from '../../domain/enums/account-status';
import { Username } from '../../domain/value-objects/username';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import type { LoginResult } from '../dto/user-result';
import { ServiceError } from '../errors/service-error';
import type { IPasswordHasher } from '../ports/password-hasher.interface';
import type { ITokenProvider } from '../ports/token-provider.interface';

export class LoginUseCase {
  constructor(
    private readonly users: Pick<IUserRepository, 'findLoginCredentials'>,
    private readonly passwords: Pick<IPasswordHasher, 'matches'>,
    private readonly tokens: Pick<ITokenProvider, 'issue'>,
  ) {}

  async execute(input: {
    username: string;
    password: string;
  }): Promise<LoginResult> {
    const username = Username.from(input.username);
    const credentials = await this.users.findLoginCredentials(username.value);
    if (
      !credentials ||
      !(await this.passwords.matches(input.password, credentials.passwordHash))
    ) {
      throw new ServiceError('INVALID_CREDENTIALS');
    }

    // Only someone who supplied the correct password can learn the lock state.
    if (credentials.status !== AccountStatus.ACTIVE) {
      throw new ServiceError('ACCOUNT_LOCKED');
    }

    const { id, username: canonicalUsername, fullName, role } = credentials;
    return {
      ...this.tokens.issue(id),
      user: { id, username: canonicalUsername, fullName, role },
    };
  }
}
