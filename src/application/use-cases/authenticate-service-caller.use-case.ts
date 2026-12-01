import { ServiceError } from '../errors/service-error';
import type { IServiceCallerVerifier } from '../ports/service-caller-verifier.interface';

export class AuthenticateServiceCallerUseCase {
  constructor(private readonly verifier: IServiceCallerVerifier) {}

  execute(name: string, token: string): void {
    const result = this.verifier.verify(name, token);
    if (result === 'unknown-caller') throw new ServiceError('FORBIDDEN');
    if (result !== 'authenticated') throw new ServiceError('UNAUTHORIZED');
  }
}
