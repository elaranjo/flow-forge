import { databaseQueriesTotal, recordDatabaseQueryDuration } from '../metrics/business-metrics';
import { instrumentPrismaQuery } from './prisma-query-metrics.extension';

jest.mock('../metrics/business-metrics', () => ({
  databaseQueriesTotal: { add: jest.fn() },
  recordDatabaseQueryDuration: jest.fn(),
}));

const addDatabaseMetric = databaseQueriesTotal.add as jest.Mock;
const recordDatabaseDuration = recordDatabaseQueryDuration as jest.Mock;

describe('instrumentPrismaQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('records a successful query using bounded labels and no tenant or query content', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 'private-result' }]);
    const args = { where: { email: 'private@example.com' } };

    await expect(instrumentPrismaQuery({ model: 'User', operation: 'findMany', args, query })).resolves.toEqual([{ id: 'private-result' }]);

    expect(query).toHaveBeenCalledWith(args);
    expect(addDatabaseMetric).toHaveBeenCalledWith(1, { operation: 'select', model: 'User', status: 'success' });
    expect(recordDatabaseDuration).toHaveBeenCalledWith(expect.any(Number), { operation: 'select', model: 'User' });
    expect(JSON.stringify([addDatabaseMetric.mock.calls, recordDatabaseDuration.mock.calls])).not.toContain('private@example.com');
    expect(JSON.stringify([addDatabaseMetric.mock.calls, recordDatabaseDuration.mock.calls])).not.toContain('private-result');
  });

  it('records query failures and rethrows the original error', async () => {
    const error = new Error('database unavailable');
    const query = jest.fn().mockRejectedValue(error);

    await expect(instrumentPrismaQuery({ model: 'Lead', operation: 'create', args: {}, query })).rejects.toBe(error);

    expect(addDatabaseMetric).toHaveBeenCalledWith(1, { operation: 'insert', model: 'Lead', status: 'error' });
    expect(recordDatabaseDuration).toHaveBeenCalledWith(expect.any(Number), { operation: 'insert', model: 'Lead' });
  });

  it('normalizes raw queries and unknown operation/model labels', async () => {
    const query = jest.fn().mockResolvedValue(1);

    await instrumentPrismaQuery({ model: 'Unexpected Model', operation: '$queryRaw', args: {}, query });

    expect(addDatabaseMetric).toHaveBeenCalledWith(1, { operation: 'other', model: 'raw', status: 'success' });
    expect(recordDatabaseDuration).toHaveBeenCalledWith(expect.any(Number), { operation: 'other', model: 'raw' });
  });
});
