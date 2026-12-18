import { ConfirmLeadImportSchema, MergeLeadsSchema } from './leads.dto';

describe('lead merge choice schemas', () => {
  it('accepts only the explicit field conflicts as merge choices', () => {
    expect(MergeLeadsSchema.safeParse({
      sourceLeadId: 'source',
      targetLeadId: 'target',
      fieldChoices: { name: 'TARGET', email: 'SOURCE' },
      customFieldChoices: { segment: 'TARGET' },
    }).success).toBe(true);
  });

  it('rejects invalid merge choices while accepting sparse choices in import decisions', () => {
    expect(MergeLeadsSchema.safeParse({
      sourceLeadId: 'source',
      targetLeadId: 'target',
      fieldChoices: { company: 'KEEP_BOTH' },
    }).success).toBe(false);
    expect(ConfirmLeadImportSchema.safeParse({
      batchId: 'batch',
      decisions: [{
        rowId: 'row',
        decision: 'MERGE',
        sourceLeadId: 'source',
        targetLeadId: 'target',
        fieldChoices: { score: 'SOURCE' },
        customFieldChoices: { segment: 'TARGET' },
      }],
    }).success).toBe(true);
  });
});
