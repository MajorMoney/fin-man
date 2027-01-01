import { TestBed } from '@angular/core/testing';
import { AccountsApi } from 'src/api/accounts.api';
import { TransactionsApi } from 'src/api/transactions.api';
import { Transaction } from 'src/libs/core/models/transactions';
import { AccountsService } from './account-service';
import { AccountTransfersService } from './account-transfers.service';
import { TransactionsService } from './transactions-service';

const transaction: Transaction = {
  id: 1,
  type: 'expense',
  date: '2026-12-01',
  description: 'Groceries',
  amount: 100,
  currency: 'EUR',
  account: 'Main',
  category: 'Food',
  user: 'Ana',
};

describe('TransactionsService', () => {
  let holdings: number;
  let accounts: AccountsService;
  let transactions: TransactionsService;

  const settle = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    holdings = 1000;
    const change = (value: number) => async () => {
      holdings = value;
    };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AccountsApi,
          useValue: {
            findAll: async () => [
              { id: 7, name: 'Main', holdings, holders: ['Ana'] },
            ],
          },
        },
        {
          provide: TransactionsApi,
          useValue: {
            findAll: async () => [],
            create: change(900),
            update: change(800),
            remove: change(1000),
          },
        },
        { provide: AccountTransfersService, useValue: {} },
      ],
    });
    accounts = TestBed.inject(AccountsService);
    transactions = TestBed.inject(TransactionsService);
    await settle();
  });

  it('shows the new balance after adding, editing and deleting', async () => {
    expect(accounts.accounts[0].holdings).toBe(1000);

    await transactions.addTransaction(transaction);
    await settle();
    expect(accounts.accounts[0].holdings).toBe(900);

    await transactions.updateTransaction(transaction);
    await settle();
    expect(accounts.accounts[0].holdings).toBe(800);

    await transactions.deleteTransaction(1);
    await settle();
    expect(accounts.accounts[0].holdings).toBe(1000);
  });
});
