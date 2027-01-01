import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Account, AccountDocument } from 'src/models/schemas/account.schema';

type AccountRef = { id: number } | { name: string };

export interface HoldingsChange {
  account: AccountRef;
  /** Added to the balance; negative takes money out. */
  amount: number;
}

/**
 * The only place that changes a balance because money moved. The database does
 * the adding, so changes made at the same moment can't overwrite each other.
 */
@Injectable()
export class AccountHoldingsService {
  constructor(
    @InjectModel(Account.name)
    private readonly accountModel: Model<AccountDocument>,
  ) {}

  /** What a transaction does to its account's balance. */
  static effect(tx: { type: 'income' | 'expense'; amount: number }): number {
    return tx.type === 'income' ? tx.amount : -tx.amount;
  }

  /** Changes one balance, even below zero. */
  async change({ account, amount }: HoldingsChange): Promise<void> {
    const updated = await this.accountModel
      .findOneAndUpdate(account, { $inc: { holdings: amount } })
      .exec();
    if (!updated) throw this.notFound(account);
  }

  /**
   * Changes several balances, or none of them. Refuses to take money out of an
   * account that doesn't have enough.
   */
  async changeAll(changes: HoldingsChange[]): Promise<void> {
    // Money out first: it's the only part that can be refused.
    const ordered = [...changes].sort((a, b) => a.amount - b.amount);
    const done: HoldingsChange[] = [];
    try {
      for (const change of ordered) {
        if (change.amount < 0) await this.takeOut(change);
        else if (change.amount > 0) await this.change(change);
        done.push(change);
      }
    } catch (error) {
      await this.undoAll(done);
      throw error;
    }
  }

  /** Reverses changes that were made, even if that overdraws an account. */
  async undoAll(changes: HoldingsChange[]): Promise<void> {
    for (const { account, amount } of changes) {
      if (amount !== 0) await this.change({ account, amount: -amount });
    }
  }

  private async takeOut({ account, amount }: HoldingsChange): Promise<void> {
    const updated = await this.accountModel
      .findOneAndUpdate(
        { ...account, holdings: { $gte: -amount } },
        { $inc: { holdings: amount } },
      )
      .exec();
    if (updated) return;

    if (!(await this.accountModel.exists(account))) {
      throw this.notFound(account);
    }
    throw new BadRequestException('Insufficient funds');
  }

  private notFound(account: AccountRef): NotFoundException {
    return new NotFoundException(
      'name' in account
        ? `Account ${account.name} not found`
        : 'Account not found',
    );
  }
}
