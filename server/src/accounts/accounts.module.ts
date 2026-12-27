import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { MongooseModule } from '@nestjs/mongoose';
import { Account, AccountSchema } from 'src/models/schemas/account.schema';
import {
  RecurringTransaction,
  RecurringTransactionSchema,
} from 'src/models/schemas/recurring-transaction.schema';
import {
  Transaction,
  TransactionSchema,
} from 'src/models/schemas/transactions.schema';
import { UsersModule } from 'src/users/users.module';
import { AccountReferencesService } from './account-references.service';
import { AccountHoldingsService } from './accounts-holdings.service';
import { AccountTransfersModule } from 'src/account-transfers/account-transfers.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Account.name, schema: AccountSchema },
      { name: Transaction.name, schema: TransactionSchema },
      { name: RecurringTransaction.name, schema: RecurringTransactionSchema },
    ]),
    UsersModule,
    AccountTransfersModule,
  ],
  providers: [
    AccountsService,
    AccountHoldingsService,
    AccountReferencesService,
  ],
  controllers: [AccountsController],
  exports: [AccountsService, MongooseModule, AccountHoldingsService],
})
export class AccountsModule {}
