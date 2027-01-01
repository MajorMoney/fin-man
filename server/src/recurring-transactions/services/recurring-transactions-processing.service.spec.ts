import { RecurringTransactionDocument } from 'src/models/schemas/recurring-transaction.schema';
import { RecurringTransactionsProcessingService } from './recurring-transactions-processing.service';

describe('Recurring transaction dates', () => {
  const service = new RecurringTransactionsProcessingService();

  const dates = async (
    rule: {
      startDate: string;
      recurrenceRule: string;
      nextDueDate?: string;
      endDate?: string;
    },
    upTo: string,
  ) => {
    const result = await service.processRule(
      {
        nextDueDate: rule.startDate,
        ...rule,
      } as RecurringTransactionDocument,
      new Date(upTo),
    );
    return {
      created: result.transactions.map((tx) => tx.date.slice(0, 10)),
      next: result.nextDueDate,
    };
  };

  it('uses the last day of shorter months, then returns to the 31st', async () => {
    expect(
      await dates(
        { startDate: '2026-01-31', recurrenceRule: 'monthly' },
        '2026-05-01',
      ),
    ).toEqual({
      created: ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'],
      next: '2026-05-31',
    });
  });

  it('remembers the 31st between runs', async () => {
    expect(
      await dates(
        {
          startDate: '2026-01-31',
          recurrenceRule: 'monthly',
          nextDueDate: '2026-02-28',
        },
        '2026-03-01',
      ),
    ).toEqual({ created: ['2026-02-28'], next: '2026-03-31' });
  });

  it('returns to the original day a rule had already drifted from', async () => {
    expect(
      await dates(
        {
          startDate: '2026-01-31',
          recurrenceRule: 'monthly',
          nextDueDate: '2026-03-03',
        },
        '2026-03-04',
      ),
    ).toEqual({ created: ['2026-03-03'], next: '2026-03-31' });
  });

  it('returns to 29 February in leap years', async () => {
    expect(
      await dates(
        { startDate: '2024-02-29', recurrenceRule: 'yearly' },
        '2028-01-01',
      ),
    ).toEqual({
      created: ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28'],
      next: '2028-02-29',
    });
  });

  it('keeps daily and weekly rules, and stops at the end date', async () => {
    expect(
      await dates(
        {
          startDate: '2026-02-27',
          recurrenceRule: 'daily',
          endDate: '2026-03-01',
        },
        '2026-03-04',
      ),
    ).toEqual({
      created: ['2026-02-27', '2026-02-28', '2026-03-01'],
      next: '2026-03-04',
    });
    expect(
      await dates(
        { startDate: '2026-02-20', recurrenceRule: 'weekly' },
        '2026-03-01',
      ),
    ).toEqual({ created: ['2026-02-20', '2026-02-27'], next: '2026-03-06' });
  });
});
