import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  IServiceCallerVerifier,
  ServiceCallerResult,
} from '../../application/ports/service-caller-verifier.interface';

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export class ConfiguredServiceCallerVerifier implements IServiceCallerVerifier {
  private readonly tokenDigests: Map<string, Buffer>;

  constructor(tokens: ReadonlyMap<string, string>) {
    this.tokenDigests = new Map(
      [...tokens].map(([name, token]) => [name, digest(token)]),
    );
  }

  verify(name: string, token: string): ServiceCallerResult {
    const expected = this.tokenDigests.get(name);
    if (!expected) return 'unknown-caller';

    // Digests have the same length regardless of input. Compare in constant time.
    return timingSafeEqual(expected, digest(token))
      ? 'authenticated'
      : 'invalid-token';
  }
}
