import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { IPasswordHasher } from './application/ports/password-hasher.interface';
import type { IServiceCallerVerifier } from './application/ports/service-caller-verifier.interface';
import type { ITokenProvider } from './application/ports/token-provider.interface';
import { UserStatusChanger } from './application/ports/user-status-changer';
import { AuditedUserStatusChanger } from './application/use-cases/audited-user-status-changer';
import { AuthenticateServiceCallerUseCase } from './application/use-cases/authenticate-service-caller.use-case';
import { ChangeUserStatusUseCase } from './application/use-cases/change-user-status.use-case';
import { CreateUserUseCase } from './application/use-cases/create-user.use-case';
import { GetAuthStatusUseCase } from './application/use-cases/get-auth-status.use-case';
import { GetCurrentUserProfileUseCase } from './application/use-cases/get-current-user-profile.use-case';
import { ListUsersUseCase } from './application/use-cases/list-users.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { ResolveCurrentAccountUseCase } from './application/use-cases/resolve-current-account.use-case';
import { UpdateUserUseCase } from './application/use-cases/update-user.use-case';
import { VerifyAccessTokenUseCase } from './application/use-cases/verify-access-token.use-case';
import type { IUserRepository } from './domain/repositories/user.repository.interface';
import type { AuthConfig } from './infrastructure/config/auth.config';
import { PostgresUserRepository } from './infrastructure/persistence/repositories/postgres-user.repository';
import { BcryptPasswordHasher } from './infrastructure/security/bcrypt-password-hasher';
import { ConfiguredServiceCallerVerifier } from './infrastructure/security/configured-service-caller-verifier';
import { JwtTokenProvider } from './infrastructure/security/jwt-token-provider';
import { writeUserStatusAudit } from './infrastructure/security/write-user-status-audit';
import { AuthController } from './presentation/controllers/auth.controller';
import { InternalUsersController } from './presentation/controllers/internal-users.controller';
import { UsersController } from './presentation/controllers/users.controller';

export const USER_REPOSITORY = Symbol('IUserRepository');
const PASSWORD_HASHER = Symbol('IPasswordHasher');
const TOKEN_PROVIDER = Symbol('ITokenProvider');
const SERVICE_CALLER_VERIFIER = Symbol('IServiceCallerVerifier');

@Module({})
export class UserModule {
  static register(auth: AuthConfig): DynamicModule {
    return {
      module: UserModule,
      controllers: [AuthController, UsersController, InternalUsersController],
      providers: [
        // TypeScript interfaces disappear at runtime. Bind the ports here so
        // Domain and Application can remain independent of the Nest container.
        {
          provide: USER_REPOSITORY,
          inject: [DataSource],
          useFactory: (database: DataSource): IUserRepository =>
            new PostgresUserRepository(database),
        },
        { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
        {
          provide: TOKEN_PROVIDER,
          useFactory: (): ITokenProvider =>
            new JwtTokenProvider(auth.privateKey, auth.publicKey),
        },
        {
          provide: SERVICE_CALLER_VERIFIER,
          useFactory: (): IServiceCallerVerifier =>
            new ConfiguredServiceCallerVerifier(auth.callerTokens),
        },
        {
          provide: LoginUseCase,
          inject: [USER_REPOSITORY, PASSWORD_HASHER, TOKEN_PROVIDER],
          useFactory: (
            users: IUserRepository,
            hasher: IPasswordHasher,
            tokens: ITokenProvider,
          ) => new LoginUseCase(users, hasher, tokens),
        },
        LogoutUseCase,
        {
          provide: GetCurrentUserProfileUseCase,
          inject: [USER_REPOSITORY],
          useFactory: (users: IUserRepository) =>
            new GetCurrentUserProfileUseCase(users),
        },
        {
          provide: ListUsersUseCase,
          inject: [USER_REPOSITORY],
          useFactory: (users: IUserRepository) => new ListUsersUseCase(users),
        },
        {
          provide: CreateUserUseCase,
          inject: [USER_REPOSITORY, PASSWORD_HASHER],
          useFactory: (users: IUserRepository, hasher: IPasswordHasher) =>
            new CreateUserUseCase(users, hasher, randomUUID),
        },
        {
          provide: UpdateUserUseCase,
          inject: [USER_REPOSITORY, PASSWORD_HASHER],
          useFactory: (users: IUserRepository, hasher: IPasswordHasher) =>
            new UpdateUserUseCase(users, hasher),
        },
        {
          provide: UserStatusChanger,
          inject: [USER_REPOSITORY],
          // Build the core component, then attach the audit behavior at runtime.
          useFactory: (users: IUserRepository): UserStatusChanger =>
            new AuditedUserStatusChanger(
              new ChangeUserStatusUseCase(users),
              writeUserStatusAudit,
            ),
        },
        {
          provide: GetAuthStatusUseCase,
          inject: [USER_REPOSITORY],
          useFactory: (users: IUserRepository) =>
            new GetAuthStatusUseCase(users),
        },
        {
          provide: ResolveCurrentAccountUseCase,
          inject: [USER_REPOSITORY],
          useFactory: (users: IUserRepository) =>
            new ResolveCurrentAccountUseCase(users),
        },
        {
          provide: VerifyAccessTokenUseCase,
          inject: [TOKEN_PROVIDER],
          useFactory: (tokens: ITokenProvider) =>
            new VerifyAccessTokenUseCase(tokens),
        },
        {
          provide: AuthenticateServiceCallerUseCase,
          inject: [SERVICE_CALLER_VERIFIER],
          useFactory: (verifier: IServiceCallerVerifier) =>
            new AuthenticateServiceCallerUseCase(verifier),
        },
      ],
    };
  }
}
