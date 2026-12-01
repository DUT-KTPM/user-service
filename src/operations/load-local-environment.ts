import { existsSync } from 'node:fs';

export function loadLocalEnvironment(): void {
  // Production can inject values directly. For local work, use an ignored .env.
  if (existsSync('.env')) process.loadEnvFile('.env');
}
