import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AccountsService } from 'src/services/account-service';
import { CategoryService } from 'src/services/categories-service';
import { ConfirmService } from 'src/services/confirm.service';
import { ToastService } from 'src/services/toast.service';
import { UserService } from 'src/services/user-service';
import { RecurringTransactionsModalComponent } from './recurring-transactions-modal.component';

describe('RecurringTransactionsModalComponent', () => {
  it.each([
    ['2026-01-31', 'monthly', 'Sat Feb 28 2026'],
    ['2026-01-15', 'monthly', 'Sun Feb 15 2026'],
    ['2024-02-29', 'yearly', 'Fri Feb 28 2025'],
    ['2026-02-28', 'daily', 'Sun Mar 01 2026'],
  ])('shows the date after %s for a %s rule', (startDate, rule, expected) => {
    TestBed.configureTestingModule({
      imports: [RecurringTransactionsModalComponent],
      providers: [
        { provide: CategoryService, useValue: { categories$: of([]) } },
        { provide: AccountsService, useValue: { accounts$: of([]) } },
        { provide: UserService, useValue: { users$: of([]) } },
        { provide: ConfirmService, useValue: {} },
        { provide: ToastService, useValue: {} },
      ],
    });
    const modal = TestBed.createComponent(
      RecurringTransactionsModalComponent
    ).componentInstance;
    modal.recurringForm = { startDate, recurrenceRule: rule };

    modal.calculateNextDueDate();

    expect(modal.nextDueDate).toBe(expected);
  });
});
