import { inject, Injectable, OnDestroy } from '@angular/core';
import {
  BehaviorSubject,
  distinctUntilChanged,
  Observable,
  Subject,
} from 'rxjs';
import { Transaction } from 'src/libs/core/models/transactions';
import { TransactionsApi } from 'src/api/transactions.api';
import { reportCaughtError } from 'src/libs/core/http/report-caught-error';
import { ToastService } from 'src/services/toast.service';
import { AccountsService } from './account-service';
import { TransactionUtils } from 'src/libs/core/utils/transactions.utils';

@Injectable({
  providedIn: 'root',
})
export class TransactionsService implements OnDestroy {
  private readonly transactionsSubject = new BehaviorSubject<Transaction[]>([]);
  public readonly transactions$: Observable<Transaction[]> =
    this.transactionsSubject
      .asObservable()
      .pipe(
        distinctUntilChanged(
          (prev, curr) => JSON.stringify(prev) === JSON.stringify(curr)
        )
      );

  private readonly loadingSubject = new BehaviorSubject<boolean>(false);
  private readonly errorSubject = new BehaviorSubject<string | null>(null);
  private readonly destroy$ = new Subject<void>();

  private readonly accountsService = inject(AccountsService);

  constructor(
    private transactionsApi: TransactionsApi,
    private toast: ToastService
  ) {
    this.initializeTransactions();
  }

  get transactions(): Transaction[] {
    return this.transactionsSubject.value;
  }
  get loading(): boolean {
    return this.loadingSubject.value;
  }
  get error(): string | null {
    return this.errorSubject.value;
  }

async initializeTransactions(): Promise<void> {
  try {
    this.loadingSubject.next(true);
    this.errorSubject.next(null);

    const data = await this.transactionsApi.findAll();

    if (!Array.isArray(data)) {
      throw new Error('Invalid transaction data: expected an array');
    }

    const validTransactions = data.filter((t) => this.isValidTransaction(t));

    // ✅ Emit valid transactions even if empty
    this.transactionsSubject.next(validTransactions);
    this.loadingSubject.next(false);

    // Optional: log info if empty
    if (validTransactions.length === 0) {
      console.info('[TransactionsService] No transactions found');
    }

  } catch (error) {
    const message = reportCaughtError(
      this.toast,
      error,
      'Failed to load transactions'
    );
    console.error('[TransactionsService] Initialization error:', message);
    this.errorSubject.next(message);
    this.transactionsSubject.next([]);
    this.loadingSubject.next(false);
  }
}


  private isValidTransaction(t: any): boolean {
    return (
      t &&
      typeof t === 'object' &&
      'id' in t &&
      'type' in t &&
      'date' in t &&
      'description' in t &&
      'amount' in t &&
      'category' in t &&
      'user' in t &&
      (t.type === 'income' || t.type === 'expense') &&
      (typeof t.id === 'number' || t.id === null) &&
      typeof t.date === 'string' &&
      typeof t.description === 'string' &&
      typeof t.amount === 'number' &&
      typeof t.category === 'string' &&
      typeof t.user === 'string'
    );
  }

  setTransactions(transactions: Transaction[]): void {
    const validTransactions = transactions.filter((t) =>
      this.isValidTransaction(t)
    );
    this.transactionsSubject.next(validTransactions);
    this.errorSubject.next(null);
  }

  refreshTransactions(): void {
    this.initializeTransactions();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.transactionsSubject.complete();
    this.loadingSubject.complete();
    this.errorSubject.complete();
  }

  /** Every transaction change also changes an account's balance. */
  private refreshAfterChange(): void {
    this.refreshTransactions();
    void this.accountsService.refreshAccounts();
  }

  // CRUD
  async addTransaction(t: Transaction): Promise<void> {
    await this.transactionsApi.create(t);
    this.refreshAfterChange();
  }
  async updateTransaction(t: Transaction): Promise<void> {
    await this.transactionsApi.update(t);
    this.refreshAfterChange();
  }
  async deleteTransaction(id: number): Promise<void> {
    await this.transactionsApi.remove(id);
    this.refreshAfterChange();
  }
}
