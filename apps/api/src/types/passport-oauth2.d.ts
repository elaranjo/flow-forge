declare module 'passport-oauth2' {
  export class Strategy {
    constructor(options: Record<string, unknown>, verify: (...args: unknown[]) => void);
    authenticate(req: unknown, options?: Record<string, unknown>): void;
  }
  export type VerifyCallback = (err: Error | null, user?: unknown, info?: unknown) => void;
}
