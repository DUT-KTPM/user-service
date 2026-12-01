import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ServiceError } from '../../application/errors/service-error';
import { ResolveCurrentAccountUseCase } from '../../application/use-cases/resolve-current-account.use-case';
import type { AccountRequest } from './account-request';

@Injectable()
export class CurrentAccountGuard implements CanActivate {
  constructor(private readonly resolveAccount: ResolveCurrentAccountUseCase) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AccountRequest>();
    if (!request.authenticatedId) throw new ServiceError('UNAUTHORIZED');

    // Read current state locally. A valid JWT alone never grants access.
    request.currentAccount = await this.resolveAccount.execute(
      request.authenticatedId,
    );
    return true;
  }
}
