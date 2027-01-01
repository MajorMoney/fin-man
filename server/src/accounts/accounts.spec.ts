import type { Server } from 'node:http';
import request from 'supertest';
import { startTestApp, TestApp } from '../../test/test-app';

interface Named {
  id: number;
  account: string;
  description: string;
}

describe('Renaming and deleting accounts', () => {
  let testApp: TestApp;

  const api = () => request(testApp.app.getHttpServer() as Server);

  const addAccount = async (name: string) =>
    (
      (
        await api()
          .post('/accounts')
          .send({ name, holdings: 100, holders: ['Ana'] })
          .expect(201)
      ).body as { id: number }
    ).id;
  const account = async (id: number) =>
    (await api().get(`/accounts/${id}`).expect(200)).body as {
      name: string;
      holdings: number;
    };
  const details = (name: string) => ({
    type: 'expense',
    description: name,
    amount: 10,
    currency: 'EUR',
    account: name,
    category: 'Food',
    user: 'Ana',
  });
  const addTransaction = async (name: string) =>
    (
      await api()
        .post('/transactions')
        .send({ ...details(name), date: '2026-12-01' })
        .expect(201)
    ).body as Named;
  const addRule = async (name: string) =>
    (
      await api()
        .post('/recurring-transactions')
        .send({
          ...details(name),
          startDate: '2999-01-01',
          recurrenceRule: 'monthly',
        })
        .expect(201)
    ).body as Named;
  const accountOf = async (path: string, id: number) =>
    ((await api().get(`/${path}/${id}`).expect(200)).body as Named).account;

  beforeAll(async () => {
    testApp = await startTestApp();
    await api().post('/users').send({ name: 'Ana' }).expect(201);
  });
  afterEach(() =>
    testApp.connection.db!.command({
      collMod: 'recurringtransactions',
      validator: {},
    }),
  );
  afterAll(() => testApp?.close());

  it('keeps transactions and rules with a renamed account', async () => {
    const id = await addAccount('Before');
    const other = await addAccount('Bystander');
    const transaction = await addTransaction('Before');
    const untouched = await addTransaction('Bystander');
    const rule = await addRule('Before');

    await api().put(`/accounts/${id}`).send({ name: 'After' }).expect(200);

    expect(await accountOf('transactions', transaction.id)).toBe('After');
    expect(await accountOf('recurring-transactions', rule.id)).toBe('After');
    expect(await accountOf('transactions', untouched.id)).toBe('Bystander');

    await api()
      .put(`/transactions/${transaction.id}`)
      .send({ amount: 30 })
      .expect(200);
    expect((await account(id)).holdings).toBe(70);
    await api().delete(`/transactions/${transaction.id}`).expect(200);
    expect((await account(id)).holdings).toBe(100);
    expect((await account(other)).holdings).toBe(90);
  });

  it('renames nothing when part of it cannot be saved', async () => {
    const id = await addAccount('Whole');
    const transaction = await addTransaction('Whole');
    await addRule('Whole');
    await testApp.connection.db!.command({
      collMod: 'recurringtransactions',
      validator: { $nor: [{ account: 'Partial' }] },
    });

    await api().put(`/accounts/${id}`).send({ name: 'Partial' }).expect(500);

    expect((await account(id)).name).toBe('Whole');
    expect(await accountOf('transactions', transaction.id)).toBe('Whole');
  });

  it('refuses a name another account already has', async () => {
    const id = await addAccount('Unique');
    await addAccount('Taken');

    await api().put(`/accounts/${id}`).send({ name: 'Taken' }).expect(400);
    await api()
      .post('/accounts')
      .send({ name: 'Taken', holdings: 0, holders: ['Ana'] })
      .expect(400);
    // Sending its own name back is not a change.
    await api().put(`/accounts/${id}`).send({ name: 'Unique' }).expect(200);

    expect((await account(id)).name).toBe('Unique');
  });

  it('repairs transactions left behind by an earlier rename', async () => {
    const id = await addAccount('Current');
    const transaction = await addTransaction('Current');
    await testApp.connection
      .collection('transactions')
      .updateOne({ id: transaction.id }, { $set: { account: 'Old' } });

    await api().put(`/accounts/${id}`).send({ name: 'Old' }).expect(200);
    await api().put(`/accounts/${id}`).send({ name: 'Current' }).expect(200);

    expect(await accountOf('transactions', transaction.id)).toBe('Current');
  });

  it('refuses to delete an account that is still in use', async () => {
    const withTransaction = await addAccount('Has transaction');
    const transaction = await addTransaction('Has transaction');
    const withRule = await addAccount('Has rule');
    await addRule('Has rule');

    await api().delete(`/accounts/${withTransaction}`).expect(400);
    await api().delete(`/accounts/${withRule}`).expect(400);
    await account(withTransaction);

    await api().delete(`/transactions/${transaction.id}`).expect(200);
    await api().delete(`/accounts/${withTransaction}`).expect(200);
  });
});
