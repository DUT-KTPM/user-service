import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../../application/errors/service-error';
import { AuthenticateServiceCallerUseCase } from '../../application/use-cases/authenticate-service-caller.use-case';

@Injectable()
export class ServiceCallerGuard implements CanActivate {
  constructor(
    private readonly authenticate: AuthenticateServiceCallerUseCase,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const { headers } = context.switchToHttp().getRequest<Request>();
    const name = headers['x-service-name'];
    const token = headers['x-service-token'];
    if (
      typeof name !== 'string' ||
      name === '' ||
      typeof token !== 'string' ||
      token === ''
    ) {
      throw new ServiceError('UNAUTHORIZED');
    }

    // Node may join duplicate header fields with commas. Reject ambiguous credentials.
    if (name.includes(',') || token.includes(','))
      throw new ServiceError('UNAUTHORIZED');
    this.authenticate.execute(name, token);
    return true;
  }
}
