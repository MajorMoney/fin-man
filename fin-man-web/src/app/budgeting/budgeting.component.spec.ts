import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TransactionTemplate } from 'src/libs/core/models/budget';
import { AccountsService } from 'src/services/account-service';
import { BudgetingService } from 'src/services/budgeting.service';
import { CategoryService } from 'src/services/categories-service';
import { ConfirmService } from 'src/services/confirm.service';
import { ToastService } from 'src/services/toast.service';
import { TransactionsService } from 'src/services/transactions-service';
import { UserService } from 'src/services/user-service';
import { BudgetingComponent } from './budgeting.component';

const salary: TransactionTemplate = {
  id: 1,
  title: 'Salary',
  category: 'Income',
  account: 'Main',
  holder: 'Ana',
  amount: 1500,
  kind: 'income',
  interval: 'Monthly',
  icon: 'bag',
};
const outdated: TransactionTemplate = {
  ...salary,
  id: 2,
  title: 'Outdated',
  account: 'Closed',
  holder: 'Both',
};

describe('Using a transaction template', () => {
  const addTransaction = jest.fn();
  const success = jest.fn();
  let fixture: ComponentFixture<BudgetingComponent>;
  let page: HTMLElement;

  const refresh = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const use = async (index: number) => {
    page
      .querySelectorAll<HTMLButtonElement>(
        'app-transaction-template-card button'
      )
      [index].click();
    await refresh();
  };
  const value = (id: string) =>
    page.querySelector<HTMLInputElement>(`#edit-${id}`)?.value;

  beforeEach(async () => {
    jest.resetAllMocks();
    TestBed.configureTestingModule({
      imports: [BudgetingComponent],
      providers: [
        {
          provide: BudgetingService,
          useValue: {
            budgets: signal([]),
            transactionTemplates: signal([salary, outdated]),
          },
        },
        {
          provide: AccountsService,
          useValue: {
            accounts$: of([
              { id: 1, name: 'Main', holdings: 0, holders: ['Ana'] },
            ]),
          },
        },
        {
          provide: TransactionsService,
          useValue: { transactions$: of([]), addTransaction },
        },
        {
          provide: UserService,
          useValue: { users$: of([{ id: 1, name: 'Ana' }]) },
        },
        { provide: CategoryService, useValue: { categories$: of([]) } },
        { provide: ConfirmService, useValue: {} },
        { provide: ToastService, useValue: { success, warning: jest.fn() } },
      ],
    });
    fixture = TestBed.createComponent(BudgetingComponent);
    page = fixture.nativeElement;
    await refresh();
  });

  it('opens the form filled in, and saves only when asked', async () => {
    await use(0);

    expect(value('description')).toBe('Salary');
    expect(value('amount')).toBe('1500');
    expect(value('category')).toBe('Income');
    expect(value('user')).toBe('Ana');
    expect(value('account')).toBe('Main');
    expect(value('date')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(success).not.toHaveBeenCalled();
    expect(addTransaction).not.toHaveBeenCalled();

    const create = [...page.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Add Expense'
    );
    create!.click();
    await refresh();

    expect(addTransaction.mock.calls[0][0]).toMatchObject({
      type: 'income',
      description: 'Salary',
      amount: 1500,
      currency: 'EUR',
      account: 'Main',
      category: 'Income',
      user: 'Ana',
    });
    expect(value('description')).toBeUndefined();
  });

  it('leaves out an account or person that does not exist', async () => {
    await use(1);

    expect(value('description')).toBe('Outdated');
    expect(value('account')).toBe('');
    expect(value('user')).toBe('');
  });
});
