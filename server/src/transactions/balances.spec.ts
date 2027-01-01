import type { Server } from 'node:http';
import request from 'supertest';
import type { CreateTransactionDto } from 'src/models/dto/transactions/create-transaction.dto';
import { AccountHoldingsService } from 'src/accounts/accounts-holdings.service';
import { startTestApp, TestApp } from '../../test/test-app';
import { TransactionsService } from './transactions.service';

interface AccountBody {
  id: number;
  holdings: number;
  holders: string[];
}
interface TransactionBody {
  id: number;
  account: string;
  amount: number;
  description: string;
}

describe('Account balances', () => {
  let testApp: TestApp;

  const api = () => request(testApp.app.getHttpServer() as Server);

  const addAccount = async (name: string, holdings: number) => {
    const response = await api()
      .post('/accounts')
      .send({ name, holdings, holders: ['Ana'] })
      .expect(201);
    return (response.body as AccountBody).id;
  };
  const account = async (id: number) =>
    (await api().get(`/accounts/${id}`).expect(200)).body as AccountBody;
  const balance = async (id: number) => (await account(id)).holdings;

  const expense = (accountName: string, amount: unknown, extra = {}) => ({
    type: 'expense',
    date: '2026-12-01',
    description: 'Groceries',
    amount,
    currency: 'EUR',
    account: accountName,
    category: 'Food',
    user: 'Ana',
    ...extra,
  });
  const addTransaction = async (body: object) =>
    (await api().post('/transactions').send(body).expect(201))
      .body as TransactionBody;
  const transactions = async (accountName: string) =>
    ((await api().get('/transactions').expect(200)).body as TransactionBody[])
      // The list isn't filtered by the API.
      .filter((transaction) => transaction.account === accountName);

  /** Makes the database refuse matching documents, as a failed write would. */
  const refuse = (collection: string, match: object) =>
    testApp.connection.db!.command({
      collMod: collection,
      validator: { $nor: [match] },
    });

  beforeAll(async () => {
    testApp = await startTestApp();
    await api().post('/users').send({ name: 'Ana' }).expect(201);
  });

  afterEach(async () => {
    for (const collection of ['accounts', 'transactions']) {
      await testApp.connection.db!.command({
        collMod: collection,
        validator: {},
      });
    }
  });

  afterAll(async () => {
    await testApp?.close();
  });

  describe('adding, editing and deleting', () => {
    it('follows a transaction through its life', async () => {
      const id = await addAccount('Life', 1000);
      const added = await addTransaction(expense('Life', 100));
      expect(await balance(id)).toBe(900);

      await api()
        .put(`/transactions/${added.id}`)
        .send({ amount: 150 })
        .expect(200);
      expect(await balance(id)).toBe(850);

      await api()
        .put(`/transactions/${added.id}`)
        .send({ type: 'income' })
        .expect(200);
      expect(await balance(id)).toBe(1150);

      await api().delete(`/transactions/${added.id}`).expect(200);
      expect(await balance(id)).toBe(1000);
    });

    it('refuses an edit that would overdraw the account', async () => {
      const id = await addAccount('Limit', 100);
      const added = await addTransaction(expense('Limit', 50));

      await api()
        .put(`/transactions/${added.id}`)
        .send({ amount: 200 })
        .expect(400);

      expect(await balance(id)).toBe(50);
      expect((await transactions('Limit'))[0].amount).toBe(50);
    });
  });

  it('allows lowering an expense while the account is overdrawn', async () => {
    const id = await addAccount('Overdrawn', 50);
    const added = await addTransaction(expense('Overdrawn', 100));

    await api()
      .put(`/transactions/${added.id}`)
      .send({ amount: 80 })
      .expect(200);

    expect(await balance(id)).toBe(-30);
  });

  describe('moving a transaction to another account', () => {
    it('gives an expense back to the old account and takes it from the new one', async () => {
      const from = await addAccount('Expense from', 1000);
      const to = await addAccount('Expense to', 1000);
      const added = await addTransaction(expense('Expense from', 100));

      await api()
        .put(`/transactions/${added.id}`)
        .send({ account: 'Expense to' })
        .expect(200);

      expect(await balance(from)).toBe(1000);
      expect(await balance(to)).toBe(900);
    });

    it('moves an income and applies a new amount in the same edit', async () => {
      const from = await addAccount('Income from', 1000);
      const to = await addAccount('Income to', 1000);
      const added = await addTransaction(
        expense('Income from', 100, { type: 'income' }),
      );

      await api()
        .put(`/transactions/${added.id}`)
        .send({ account: 'Income to', amount: 70 })
        .expect(200);

      expect(await balance(from)).toBe(1000);
      expect(await balance(to)).toBe(1070);
    });

    it('changes nothing when the new account has too little money', async () => {
      const from = await addAccount('Rich', 1000);
      const to = await addAccount('Poor', 10);
      const added = await addTransaction(expense('Rich', 100));

      await api()
        .put(`/transactions/${added.id}`)
        .send({ account: 'Poor' })
        .expect(400);

      expect(await balance(from)).toBe(900);
      expect(await balance(to)).toBe(10);
      expect(await transactions('Rich')).toHaveLength(1);
    });
  });

  it('refuses to move a transaction whose old account no longer exists', async () => {
    await addAccount('Old name', 100);
    const to = await addAccount('Other', 100);
    const added = await addTransaction(expense('Old name', 10));
    await testApp.connection
      .collection('accounts')
      .deleteOne({ name: 'Old name' });

    await api()
      .put(`/transactions/${added.id}`)
      .send({ account: 'Other' })
      .expect(404);

    expect(await balance(to)).toBe(100);
  });

  describe('when saving fails', () => {
    it('keeps the balance when a new transaction is not saved', async () => {
      const id = await addAccount('Unsaved', 100);
      await refuse('transactions', { description: 'Refused' });

      await api()
        .post('/transactions')
        .send(expense('Unsaved', 10, { description: 'Refused' }))
        .expect(500);

      expect(await balance(id)).toBe(100);
    });

    it('keeps no transaction when the balance is not saved', async () => {
      const id = await addAccount('No balance', 100);
      await refuse('accounts', { name: 'No balance' });

      await api()
        .post('/transactions')
        .send(expense('No balance', 10))
        .expect(500);

      expect(await balance(id)).toBe(100);
      expect(await transactions('No balance')).toHaveLength(0);
    });

    it('keeps the old balance and transaction when an edit is not saved', async () => {
      const id = await addAccount('Edit', 100);
      const added = await addTransaction(expense('Edit', 10));
      await refuse('transactions', { description: 'Refused' });

      await api()
        .put(`/transactions/${added.id}`)
        .send({ amount: 30, description: 'Refused' })
        .expect(500);

      expect(await balance(id)).toBe(90);
      expect((await transactions('Edit'))[0].amount).toBe(10);
    });

    it('undoes the whole move when one of the balances is not saved', async () => {
      const from = await addAccount('Half from', 100);
      const to = await addAccount('Half to', 100);
      const added = await addTransaction(expense('Half from', 10));
      await refuse('accounts', { name: 'Half from' });

      await api()
        .put(`/transactions/${added.id}`)
        .send({ account: 'Half to' })
        .expect(500);

      expect(await balance(from)).toBe(90);
      expect(await balance(to)).toBe(100);
      expect(await transactions('Half from')).toHaveLength(1);
    });

    it('keeps the transaction when a delete cannot correct the balance', async () => {
      const id = await addAccount('Delete', 100);
      const added = await addTransaction(expense('Delete', 10));
      await refuse('accounts', { name: 'Delete' });

      await api().delete(`/transactions/${added.id}`).expect(500);

      expect(await balance(id)).toBe(90);
      expect(await transactions('Delete')).toHaveLength(1);
    });
  });

  describe('input checks', () => {
    it.each([
      ['text', '50'],
      ['negative', -5],
      ['zero', 0],
      ['missing', undefined],
    ])('refuses a transaction with a %s amount', async (label, amount) => {
      const name = `Invalid ${label}`;
      const id = await addAccount(name, 100);

      await api()
        .post('/transactions')
        .send(expense(name, amount, { type: 'income' }))
        .expect(400);

      expect(await balance(id)).toBe(100);
      expect(await transactions(name)).toHaveLength(0);
    });

    it('refuses an invalid amount when editing', async () => {
      const id = await addAccount('Invalid edit', 100);
      const added = await addTransaction(expense('Invalid edit', 10));

      await api()
        .put(`/transactions/${added.id}`)
        .send({ amount: '20' })
        .expect(400);

      expect(await balance(id)).toBe(90);
    });

    it('never lets an edit change the id', async () => {
      await addAccount('Same id', 100);
      const added = await addTransaction(expense('Same id', 10));

      await api()
        .put(`/transactions/${added.id}`)
        .send({ ...added, id: 5 })
        .expect(200);

      expect((await transactions('Same id'))[0].id).toBe(added.id);
    });

    it('refuses a recurring rule with an invalid amount', async () => {
      const id = await addAccount('Invalid rule', 100);

      await api()
        .post('/recurring-transactions')
        .send({
          ...expense('Invalid rule', '10'),
          startDate: '2026-12-01',
          recurrenceRule: 'monthly',
        })
        .expect(400);

      expect(await balance(id)).toBe(100);
    });

    it('accepts a recurring rule sent back whole, as the form does', async () => {
      await addAccount('Whole rule', 100);
      const rule = (
        await api()
          .post('/recurring-transactions')
          .send({
            ...expense('Whole rule', 10),
            id: 0,
            notes: '',
            startDate: '2999-01-01',
            recurrenceRule: 'monthly',
          })
          .expect(201)
      ).body as TransactionBody;

      await api()
        .put(`/recurring-transactions/${rule.id}`)
        .send({ ...rule, amount: 20, endDate: '' })
        .expect(200);
    });

    it('refuses a transfer with an amount sent as text', async () => {
      const from = await addAccount('Text from', 100);
      const to = await addAccount('Text to', 100);

      await api()
        .post('/accounts/transfer')
        .send({
          fromAccountId: from,
          toAccountId: to,
          amount: '50',
          date: '2026-12-01',
        })
        .expect(400);

      expect(await balance(from)).toBe(100);
      expect(await balance(to)).toBe(100);
    });

    it('refuses an account balance sent as text', async () => {
      await api()
        .post('/accounts')
        .send({ name: 'Text balance', holdings: '100', holders: ['Ana'] })
        .expect(400);
    });

    it('keeps the balance and holders when an account edit leaves them out', async () => {
      const id = await addAccount('Partial', 100);

      await api()
        .put(`/accounts/${id}`)
        .send({ background: 'blue' })
        .expect(200);

      expect(await account(id)).toMatchObject({
        holdings: 100,
        holders: ['Ana'],
        background: 'blue',
      });
    });
  });

  describe('changes at the same moment', () => {
    it('counts every transaction that was saved', async () => {
      const id = await addAccount('Busy', 1000);

      // Straight to the service, so the changes really overlap.
      const service = testApp.app.get(TransactionsService);
      await Promise.all(
        Array.from({ length: 100 }, () =>
          service.create(expense('Busy', 1) as CreateTransactionDto),
        ),
      );

      expect(await transactions('Busy')).toHaveLength(100);
      expect(await balance(id)).toBe(900);
    });

    it('gives the money back once when a transaction is deleted twice', async () => {
      const id = await addAccount('Twice', 100);
      const added = await addTransaction(expense('Twice', 10));

      await Promise.all([
        api().delete(`/transactions/${added.id}`),
        api().delete(`/transactions/${added.id}`),
      ]);

      expect(await balance(id)).toBe(100);
    });

    it('matches the final amount when a transaction is edited twice', async () => {
      const id = await addAccount('Two edits', 1000);
      const added = await addTransaction(expense('Two edits', 10));

      await Promise.all(
        [20, 30, 40, 50].map((amount) =>
          api().put(`/transactions/${added.id}`).send({ amount }),
        ),
      );

      const [final] = await transactions('Two edits');
      expect(await balance(id)).toBe(1000 - final.amount);
    });

    it('keeps the balance right when an edit arrives while another is refused', async () => {
      const id = await addAccount('Refused edit', 100);
      const added = await addTransaction(expense('Refused edit', 10));
      const edit = (amount: number) =>
        api().put(`/transactions/${added.id}`).send({ amount });

      // The second edit arrives just before the first one's money is checked.
      const spy = jest
        .spyOn(AccountHoldingsService.prototype, 'changeAll')
        .mockImplementationOnce(async function (
          this: AccountHoldingsService,
          changes,
        ) {
          await edit(4990);
          return this.changeAll(changes);
        });
      await edit(5000).expect(400);
      expect(spy).toHaveBeenCalledTimes(3);
      spy.mockRestore();

      const [final] = await transactions('Refused edit');
      expect(await balance(id)).toBe(100 - final.amount);
    });

    it('never transfers more money than the account has', async () => {
      const from = await addAccount('Drain from', 100);
      const to = await addAccount('Drain to', 0);

      await Promise.all(
        Array.from({ length: 10 }, () =>
          api().post('/accounts/transfer').send({
            fromAccountId: from,
            toAccountId: to,
            amount: 60,
            date: '2026-12-01',
          }),
        ),
      );

      expect(await balance(from)).toBe(40);
      expect(await balance(to)).toBe(60);
    });
  });
});
