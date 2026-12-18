import { TrpcErrorCode } from './trpc';

describe('trpc', () => {
  it('should export TrpcErrorCode', () => {
    expect(TrpcErrorCode.Unauthorized).toBe('UNAUTHORIZED');
    expect(TrpcErrorCode.Forbidden).toBe('FORBIDDEN');
  });
});
