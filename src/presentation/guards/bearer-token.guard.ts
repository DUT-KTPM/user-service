import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ServiceError } from '../../application/errors/service-error';
import { VerifyAccessTokenUseCase } from '../../application/use-cases/verify-access-token.use-case';
import type { AccountRequest } from './account-request';

@Injectable()
export class BearerTokenGuard implements CanActivate {
  constructor(private readonly verifyToken: VerifyAccessTokenUseCase) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AccountRequest>();
    const match = /^Bearer ([^\s,]+)$/i.exec(
      request.headers.authorization ?? '',
    );
    if (!match) throw new ServiceError('UNAUTHORIZED');

    request.authenticatedId = this.verifyToken.execute(match[1]);
    return true;
  }
}
