import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { generateId } from '../utils/id-generator';
import {
  Transaction,
  TransactionDocument,
} from 'src/models/schemas/transactions.schema';
import {
  CreateTransactionDto,
  RecurringOccurrenceDto,
} from 'src/models/dto/transactions/create-transaction.dto';
import { UpdateTransactionDto } from 'src/models/dto/transactions/update-transaction.dto';
import { QueryTransactionDto } from 'src/models/dto/transactions/query-transaction.dto';
import { Account, AccountDocument } from 'src/models/schemas/account.schema';
import {
  AccountHoldingsService,
  HoldingsChange,
} from 'src/accounts/accounts-holdings.service';
import { ValidationService } from 'src/validation/validation.service';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(Account.name)
    private readonly accountModel: Model<AccountDocument>,
    private readonly accountHoldingsService: AccountHoldingsService,
    private readonly validationService: ValidationService,
  ) {}

  async create(dto: CreateTransactionDto) {
    // 1 Validate user exists
    await this.validationService.validateUser(dto.user);
    // 2 Validate account exists
    await this.validationService.validateAccountByName(dto.account);

    // 3 Validate user is a holder
    await this.validationService.validateHolderByName(dto.user, dto.account);

    // 4 Save the transaction, then change the balance
    const transaction = await new this.transactionModel({
      ...dto,
      id: generateId(),
    }).save();

    try {
      await this.accountHoldingsService.change({
        account: { name: transaction.account },
        amount: AccountHoldingsService.effect(transaction),
      });
    } catch (error) {
      await this.transactionModel.deleteOne({ _id: transaction._id }).exec();
      throw error;
    }

    return transaction;
  }

  /** Creates a recurring rule's transaction, unless it already exists. */
  async createOccurrence(dto: RecurringOccurrenceDto): Promise<void> {
    const exists = await this.transactionModel.exists({
      parentRecurringId: dto.parentRecurringId,
      $or: [
        { recurringDueDate: dto.recurringDueDate },
        // Older ones have no due date, only the date they were created for
        {
          recurringDueDate: null,
          date: { $in: [dto.date, dto.recurringDueDate] },
        },
      ],
    });
    if (!exists) await this.create(dto);
  }

  async findAll(
    _query: QueryTransactionDto = {},
  ): Promise<TransactionDocument[]> {
    // TODO: apply filters, pagination, and sort from _query
    return this.transactionModel.find().exec();
  }

  async findOne(id: number): Promise<TransactionDocument> {
    const transaction = await this.transactionModel.findOne({ id }).exec();
    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }
    return transaction;
  }

  async update(
    id: number,
    dto: UpdateTransactionDto,
  ): Promise<TransactionDocument> {
    // 1️⃣ Fetch existing transaction
    const existing = await this.transactionModel.findOne({ id }).exec();
    if (!existing) throw new NotFoundException('Transaction not found');

    // 2️⃣ Determine updated values (use old values if not provided)
    const updated = {
      user: dto.user ?? existing.user,
      account: dto.account ?? existing.account,
      type: dto.type ?? existing.type,
      amount: dto.amount ?? existing.amount,
    };

    if (!updated.account) {
      throw new BadRequestException('Account is required for the transaction');
    }

    // 3️⃣ Validate user exists
    await this.validationService.validateUser(updated.user);
    // 4️⃣ Validate account exists
    await this.validationService.validateAccountByName(updated.account);
    // The old account needs its money back, so it must still exist
    if (updated.account !== existing.account) {
      await this.validationService.validateAccountByName(existing.account);
    }

    // 5️⃣ Validate user is a holder
    await this.validationService.validateHolderByName(
      updated.user,
      updated.account,
    );

    // 6️⃣ Correct the balances first, so a refused edit is never saved
    const changes = this.balanceChanges(existing, updated);
    await this.accountHoldingsService.changeAll(changes);

    // 7️⃣ Save the transaction, unless someone else changed it meanwhile
    let updatedTransaction: TransactionDocument | null;
    try {
      updatedTransaction = await this.transactionModel
        .findOneAndUpdate(
          {
            id,
            type: existing.type,
            account: existing.account,
            amount: existing.amount,
          },
          dto,
          { new: true },
        )
        .exec();
    } catch (error) {
      await this.accountHoldingsService.undoAll(changes);
      throw error;
    }

    if (!updatedTransaction) {
      await this.accountHoldingsService.undoAll(changes);
      throw new ConflictException(
        'The transaction was changed meanwhile. Reload and try again',
      );
    }

    return updatedTransaction;
  }

  async remove(id: number): Promise<{ message: string }> {
    const existing = await this.findOne(id);
    await this.assertAccountExists(existing.account);
    await this.removeAndRestoreBalance(id);
    return { message: 'Transaction deleted' };
  }

  async removeByParentRecurringId(
    parentRecurringId: number,
  ): Promise<{ deleted: number }> {
    // Check every account first, so nothing is deleted if one is missing
    await this.assertRemovableByParentRecurringId(parentRecurringId);

    const transactions = await this.transactionModel
      .find({ parentRecurringId })
      .exec();
    for (const transaction of transactions) {
      await this.removeAndRestoreBalance(transaction.id as number);
    }

    return { deleted: transactions.length };
  }

  /** Deleting gives money back, so every account involved must still exist. */
  async assertRemovableByParentRecurringId(
    parentRecurringId: number,
  ): Promise<void> {
    const accounts = await this.transactionModel
      .distinct('account', { parentRecurringId })
      .exec();
    for (const account of accounts) await this.assertAccountExists(account);
  }

  /** What an edit does to the balances of the accounts involved. */
  private balanceChanges(
    before: Pick<Transaction, 'account' | 'type' | 'amount'>,
    after: Pick<Transaction, 'account' | 'type' | 'amount'>,
  ): HoldingsChange[] {
    const undo = -AccountHoldingsService.effect(before);
    const apply = AccountHoldingsService.effect(after);
    if (before.account === after.account) {
      return [{ account: { name: after.account }, amount: undo + apply }];
    }
    return [
      { account: { name: before.account }, amount: undo },
      { account: { name: after.account }, amount: apply },
    ];
  }

  private async removeAndRestoreBalance(id: number): Promise<void> {
    // Only one caller gets the deleted transaction, so its money returns once
    const deleted = await this.transactionModel.findOneAndDelete({ id }).exec();
    if (!deleted) throw new NotFoundException('Transaction not found');

    try {
      await this.accountHoldingsService.change({
        account: { name: deleted.account },
        amount: -AccountHoldingsService.effect(deleted),
      });
    } catch (error) {
      await this.transactionModel.collection.insertOne(deleted.toObject());
      throw error;
    }
  }

  private async assertAccountExists(name: string): Promise<void> {
    if (!(await this.accountModel.exists({ name }))) {
      throw new NotFoundException(`Account ${name} not found`);
    }
  }
}
