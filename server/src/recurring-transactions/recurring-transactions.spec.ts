import { SchedulerRegistry } from '@nestjs/schedule';
import type { Server } from 'node:http';
import request from 'supertest';
import { startTestApp, TestApp } from '../../test/test-app';
import { RecurringTransactionMediatorService } from './services/recurring-transaction-mediator.service';

/** The day this many days from today, as YYYY-MM-DD. */
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('Recurring transactions', () => {
  let testApp: TestApp;

  const api = () => request(testApp.app.getHttpServer() as Server);
  const run = () =>
    testApp.app.get(RecurringTransactionMediatorService).processAll();

  const addAccount = async (name: string) =>
    (
      (
        await api()
          .post('/accounts')
          .send({ name, holdings: 1000, holders: ['Ana'] })
          .expect(201)
      ).body as { id: number }
    ).id;
  const balance = async (id: number) =>
    (
      (await api().get(`/accounts/${id}`).expect(200)).body as {
        holdings: number;
      }
    ).holdings;
  const addRule = (account: string, startDate: string) =>
    api().post('/recurring-transactions').send({
      type: 'expense',
      startDate,
      description: account,
      amount: 10,
      currency: 'EUR',
      account,
      category: 'Bills',
      user: 'Ana',
      recurrenceRule: 'daily',
    });
  const created = async (account: string) =>
    (
      (await api().get('/transactions').expect(200)).body as {
        account: string;
        date: string;
      }[]
    )
      .filter((transaction) => transaction.account === account)
      .map((transaction) => transaction.date.slice(0, 10))
      .sort();
  const rules = () => testApp.connection.collection('recurringtransactions');
  const withoutDueDates = (account: string) =>
    testApp.connection
      .collection('transactions')
      .updateMany({ account }, { $unset: { recurringDueDate: '' } });
  const validate = (validator: object) =>
    testApp.connection.db!.command({ collMod: 'transactions', validator });

  beforeAll(async () => {
    testApp = await startTestApp();
    await api().post('/users').send({ name: 'Ana' }).expect(201);
  });
  afterEach(() => validate({}));
  afterAll(() => testApp?.close());

  it('creates every missed transaction, however many there are', async () => {
    const id = await addAccount('Catch-up');

    await addRule('Catch-up', day(-60)).expect(201);

    expect(await created('Catch-up')).toHaveLength(60);
    expect(await balance(id)).toBe(400);
  });

  it('continues after a failure without repeating transactions', async () => {
    const id = await addAccount('Retry');
    await validate({
      $nor: [{ description: 'Retry', date: { $regex: `^${day(-2)}` } }],
    });

    await addRule('Retry', day(-4)).expect(500);
    await run();
    await run();
    expect(await created('Retry')).toEqual([day(-4), day(-3)]);
    expect(await balance(id)).toBe(980);

    await validate({});
    await run();
    expect(await created('Retry')).toEqual([
      day(-4),
      day(-3),
      day(-2),
      day(-1),
    ]);
    expect(await balance(id)).toBe(960);
  });

  it('skips a transaction that was saved just before a crash', async () => {
    const id = await addAccount('Crash');
    await addRule('Crash', day(-3)).expect(201);
    // As if the API stopped before noting how far it got.
    await rules().updateOne(
      { description: 'Crash' },
      { $set: { nextDueDate: day(-2) } },
    );

    await run();

    expect(await created('Crash')).toEqual([day(-3), day(-2), day(-1)]);
    expect(await balance(id)).toBe(970);
  });

  it('still creates a transaction when an earlier one was moved to its date', async () => {
    await addAccount('Moved');
    await addRule('Moved', day(-2)).expect(201);
    await testApp.connection
      .collection('transactions')
      .updateOne(
        { account: 'Moved', date: { $regex: `^${day(-1)}` } },
        { $set: { date: `${day(0)}T00:00:00.000Z` } },
      );

    await testApp.app
      .get(RecurringTransactionMediatorService)
      .processAll(new Date(Date.now() + 86_400_000));

    expect(await created('Moved')).toEqual([day(-2), day(0), day(0)]);
  });

  it('replaces its transactions when a rule is edited', async () => {
    const id = await addAccount('Edited');
    const rule = (await addRule('Edited', day(-3)).expect(201)).body as {
      id: number;
    };

    await api()
      .put(`/recurring-transactions/${rule.id}`)
      .send({ amount: 20, startDate: day(-2) })
      .expect(200);

    expect(await created('Edited')).toEqual([day(-2), day(-1)]);
    expect(await balance(id)).toBe(960);
  });

  it('leaves a rule as it was when its transactions cannot be replaced', async () => {
    await addAccount('Lost');
    const id = await addAccount('Chosen');
    const rule = (await addRule('Lost', day(-3)).expect(201)).body as {
      id: number;
    };
    // As older versions left it: renamed without its transactions, which had
    // no due date.
    await testApp.connection
      .collection('accounts')
      .updateOne({ name: 'Lost' }, { $set: { name: 'Found' } });
    await withoutDueDates('Lost');
    const before = await rules().findOne({ id: rule.id });

    await api()
      .put(`/recurring-transactions/${rule.id}`)
      .send({ account: 'Chosen' })
      .expect(404);
    expect(await rules().findOne({ id: rule.id })).toEqual(before);
    await run();

    expect(await created('Lost')).toHaveLength(3);
    expect(await created('Chosen')).toHaveLength(0);
    expect(await balance(id)).toBe(1000);
  });

  it('recognises transactions from before due dates were stored', async () => {
    const id = await addAccount('Older');
    await addRule('Older', day(-3)).expect(201);
    await withoutDueDates('Older');
    await rules().updateOne(
      { description: 'Older' },
      { $set: { nextDueDate: day(-3) } },
    );

    await run();

    expect(await created('Older')).toEqual([day(-3), day(-2), day(-1)]);
    expect(await balance(id)).toBe(970);
  });

  it('runs every night and creates what is due', async () => {
    const id = await addAccount('Night');
    await addRule('Night', day(0)).expect(201);
    expect(await created('Night')).toHaveLength(0);
    await rules().updateOne(
      { description: 'Night' },
      { $set: { nextDueDate: day(-1) } },
    );

    const jobs = [...testApp.app.get(SchedulerRegistry).getCronJobs().values()];
    expect(jobs).toHaveLength(1);
    expect(jobs[0].nextDate().toUTC().toFormat('HH:mm')).toBe('00:00');
    await jobs[0].fireOnTick();

    expect(await created('Night')).toEqual([day(-1)]);
    expect(await balance(id)).toBe(990);
  });
});
