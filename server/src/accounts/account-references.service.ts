import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  RecurringTransaction,
  RecurringTransactionDocument,
} from 'src/models/schemas/recurring-transaction.schema';
import {
  Transaction,
  TransactionDocument,
} from 'src/models/schemas/transactions.schema';

/** Transactions and recurring rules refer to their account by name. */
@Injectable()
export class AccountReferencesService {
  constructor(
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(RecurringTransaction.name)
    private readonly recurringModel: Model<RecurringTransactionDocument>,
  ) {}

  async exist(account: string): Promise<boolean> {
    const found = await Promise.all([
      this.transactionModel.exists({ account }),
      this.recurringModel.exists({ account }),
    ]);
    return found.some(Boolean);
  }

  /**
   * Points everything at the new name while `save` stores it on the account.
   * If any part fails, everything keeps the old name.
   */
  async rename<T>(
    from: string,
    to: string,
    save: () => Promise<T>,
  ): Promise<T> {
    // Remember which ones, as others may already use the new name.
    const [transactions, rules] = await Promise.all([
      this.transactionModel.distinct('_id', { account: from }),
      this.recurringModel.distinct('_id', { account: from }),
    ]);
    try {
      await this.point(transactions, rules, to);
      return await save();
    } catch (error) {
      await this.point(transactions, rules, from);
      throw error;
    }
  }

  private async point(
    transactions: Types.ObjectId[],
    rules: Types.ObjectId[],
    account: string,
  ): Promise<void> {
    await this.transactionModel.updateMany(
      { _id: { $in: transactions } },
      { account },
    );
    await this.recurringModel.updateMany({ _id: { $in: rules } }, { account });
  }
}
