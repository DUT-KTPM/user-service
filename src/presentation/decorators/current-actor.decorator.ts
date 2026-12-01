import { createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ServiceError } from '../../application/errors/service-error';
import type { UserAuthStatus } from '../../domain/entities/user';
import type { AccountRequest } from '../guards/account-request';

export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): UserAuthStatus => {
    const actor = context
      .switchToHttp()
      .getRequest<AccountRequest>().currentAccount;
    if (!actor) throw new ServiceError('UNAUTHORIZED');
    return actor;
  },
);
