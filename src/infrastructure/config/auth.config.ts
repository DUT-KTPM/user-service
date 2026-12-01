import { createPrivateKey, createPublicKey } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';

const callerTokenFields = {
  menu: 'MENU_SERVICE_TOKEN',
  table: 'TABLE_SERVICE_TOKEN',
  order: 'ORDER_SERVICE_TOKEN',
  billing: 'BILLING_SERVICE_TOKEN',
} as const;

export interface AuthConfig {
  privateKey: KeyObject;
  publicKey: KeyObject;
  callerTokens: ReadonlyMap<string, string>;
}

export function readAuthConfig(env: Record<string, unknown>): AuthConfig {
  const keyFile = env.JWT_PRIVATE_KEY_FILE;
  if (typeof keyFile !== 'string' || keyFile.trim() === '') {
    throw new Error('JWT_PRIVATE_KEY_FILE is required');
  }

  let privateKey: KeyObject;
  try {
    privateKey = createPrivateKey(readFileSync(keyFile));
    if (
      privateKey.asymmetricKeyType !== 'rsa' ||
      (privateKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    ) {
      throw new Error('Invalid RSA key');
    }
  } catch {
    throw new Error(
      'JWT_PRIVATE_KEY_FILE must contain an RSA private key of at least 2048 bits',
    );
  }

  const callerTokens = new Map<string, string>();
  for (const [caller, field] of Object.entries(callerTokenFields)) {
    const token = env[field];
    if (
      typeof token !== 'string' ||
      !/^[\x21-\x2b\x2d-\x7e]{32,}$/.test(token)
    ) {
      throw new Error(
        field +
          ' must contain at least 32 printable ASCII characters without spaces or commas',
      );
    }
    callerTokens.set(caller, token);
  }
  if (new Set(callerTokens.values()).size !== callerTokens.size) {
    throw new Error('Internal callers must use distinct service tokens');
  }

  // Other services are provisioned with this public key only.
  return { privateKey, publicKey: createPublicKey(privateKey), callerTokens };
}
