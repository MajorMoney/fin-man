import { Injectable, Logger } from '@nestjs/common';
import { RecurringTransactionDocument } from 'src/models/schemas/recurring-transaction.schema';
import { RecurringOccurrenceDto } from 'src/models/dto/transactions/create-transaction.dto';

export interface ProcessRuleResult {
  recurringId: number;
  transactions: RecurringOccurrenceDto[];
  nextDueDate: string;
}

@Injectable()
export class RecurringTransactionsProcessingService {
  private readonly logger = new Logger(
    RecurringTransactionsProcessingService.name,
  );

  async processRules(
    recurringTransactions: RecurringTransactionDocument[],
    upTo = new Date(),
  ): Promise<ProcessRuleResult[]> {
    const results: ProcessRuleResult[] = [];
    for (const recur of recurringTransactions) {
      results.push(await this.processRule(recur, upTo));
    }
    return results;
  }

  calculateNextDueDate(startDate: string, recurrenceRule: string): string {
    const next = this.nextDate(
      new Date(startDate),
      new Date(startDate),
      recurrenceRule,
    );
    return next.toISOString().split('T')[0];
  }

  async processRule(
    recur: RecurringTransactionDocument,
    upTo = new Date(),
  ): Promise<ProcessRuleResult> {
    console.debug('processing Recurring ', recur.description);

    const { occurrences, nextDueDate } = this.getOccurrences(recur, upTo);
    const transactions: RecurringOccurrenceDto[] = [];
    console.log('Got ', occurrences.length, ' occurrences');

    for (const occ of occurrences) {
      console.debug('processing occurence', occ);
      transactions.push({
        type: recur.type,
        date: occ.toISOString(),
        description: recur.description,
        amount: recur.amount,
        currency: recur.currency,
        account: recur.account,
        category: recur.category,
        notes: recur.notes,
        user: recur.user,
        parentRecurringId: recur.id as number,
        recurringDueDate: occ.toISOString().split('T')[0],
        recurring: false,
      });
      console.log(
        'transaction pushed, transactions size = %d',
        transactions.length,
      );
    }

    return { recurringId: recur.id as number, transactions, nextDueDate };
  }

  private getOccurrences(
    recur: RecurringTransactionDocument,
    upTo: Date,
  ): { occurrences: Date[]; nextDueDate: string } {
    const end = recur.endDate ? new Date(recur.endDate) : null;
    let nextDueDate = new Date(
      recur.nextDueDate ??
        this.calculateNextDueDate(recur.startDate, recur.recurrenceRule),
    );
    console.log('Next due date : %s', nextDueDate);
    const occurrences: Date[] = [];

    upTo.setUTCHours(0, 0, 0, 0);

    while (nextDueDate < upTo) {
      console.debug('Cursor: %s , upTo: %s', nextDueDate, upTo);
      if (!end || nextDueDate <= end) {
        occurrences.push(new Date(nextDueDate));
      }
      nextDueDate = this.nextDate(
        new Date(recur.startDate),
        nextDueDate,
        recur.recurrenceRule,
      );
      console.debug(
        'Cursor is now %s, after %s',
        nextDueDate,
        recur.recurrenceRule,
      );
    }

    return {
      occurrences,
      nextDueDate: nextDueDate.toISOString().split('T')[0],
    };
  }

  /** The rule's first date after `current`. */
  private nextDate(start: Date, current: Date, frequency: string): Date {
    const next = new Date(current);
    switch (frequency.toUpperCase()) {
      case 'DAILY':
        next.setUTCDate(next.getUTCDate() + 1);
        return next;
      case 'WEEKLY':
        next.setUTCDate(next.getUTCDate() + 7);
        return next;
      case 'MONTHLY':
        return this.nextMonthlyDate(start, current, 1);
      default:
        return this.nextMonthlyDate(start, current, 12);
    }
  }

  /**
   * Counts from the start date, not the previous one, so a rule for the 31st
   * returns to the 31st after a shorter month.
   */
  private nextMonthlyDate(start: Date, current: Date, interval: number): Date {
    const elapsed =
      (current.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      current.getUTCMonth() -
      start.getUTCMonth();
    let months = Math.floor(elapsed / interval) * interval;
    let next = this.addMonths(start, months);
    while (next <= current) {
      months += interval;
      next = this.addMonths(start, months);
    }
    return next;
  }

  /** Uses the month's last day when it's shorter. */
  private addMonths(start: Date, months: number): Date {
    const date = new Date(start);
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + months);
    const lastDay = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    ).getUTCDate();
    date.setUTCDate(Math.min(start.getUTCDate(), lastDay));
    return date;
  }
}
