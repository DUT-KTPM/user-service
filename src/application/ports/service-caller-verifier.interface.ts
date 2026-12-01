export type ServiceCallerResult =
  'authenticated' | 'unknown-caller' | 'invalid-token';

export interface IServiceCallerVerifier {
  verify(name: string, token: string): ServiceCallerResult;
}
