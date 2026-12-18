import { HttpStatus, HttpException } from '@nestjs/common';
import { GlobalExceptionFilter } from './global-exception.filter';
import * as Sentry from '@sentry/node';

jest.mock('@sentry/node', () => ({
  init: jest.fn(),
  withScope: jest.fn((cb) => {
    const scope = {
      setLevel: jest.fn(),
      setTags: jest.fn(),
      setContext: jest.fn(),
      setExtras: jest.fn(),
      setUser: jest.fn(),
    };
    cb(scope);
  }),
  captureException: jest.fn(),
}));

describe('GlobalExceptionFilter with Sentry', () => {
  let filter: GlobalExceptionFilter;
  let mockResponse: any;
  let mockRequest: any;
  let mockHost: any;

  beforeEach(() => {
    filter = new GlobalExceptionFilter();

    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockRequest = {
      url: '/api/test-endpoint',
      method: 'POST',
      body: { tenantId: 'tenant-123' },
      query: {},
      headers: { 'x-user-id': 'user-456' },
    };

    mockHost = {
      switchToHttp: jest.fn().mockReturnValue({
        getResponse: () => mockResponse,
        getRequest: () => mockRequest,
      }),
    };

    process.env.SENTRY_DSN = ['https://', 'mock', '@sentry.io/123'].join('');
  });

  afterEach(() => {
    delete process.env.SENTRY_DSN;
    jest.clearAllMocks();
  });

  it('should capture 500 server error and report to Sentry with enriched context', () => {
    const error = new Error('Database connection failed');

    filter.catch(error, mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          code: 'INTERNAL_SERVER_ERROR',
          statusCode: 500,
        }),
        tenantId: 'tenant-123',
      }),
    );
    expect(Sentry.captureException).toHaveBeenCalledWith(error);
  });

  it('should handle client 400 Bad Request without Sentry report', () => {
    const exception = new HttpException('Invalid payload data', HttpStatus.BAD_REQUEST);

    filter.catch(exception, mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          statusCode: 400,
        }),
      }),
    );
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });
});
