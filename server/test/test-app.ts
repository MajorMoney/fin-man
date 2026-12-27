import { INestApplication } from '@nestjs/common';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { Connection } from 'mongoose';
import { AccountsModule } from 'src/accounts/accounts.module';
import { RecurringTransactionsModule } from 'src/recurring-transactions/recurring-transactions.module';
import { TransactionsModule } from 'src/transactions/transactions.module';
import { UsersModule } from 'src/users/users.module';

export interface TestApp {
  app: INestApplication;
  connection: Connection;
  close: () => Promise<void>;
}

/**
 * The real API on a new, empty database that is dropped on close. It never
 * uses the development database, even when both are on the same server.
 */
export async function startTestApp(): Promise<TestApp> {
  const uri = process.env.MONGO_TEST_URI ?? 'mongodb://localhost:27017';
  const module = await Test.createTestingModule({
    imports: [
      MongooseModule.forRoot(uri, {
        dbName: `fin-man-test-${randomUUID()}`,
        serverSelectionTimeoutMS: 3000,
        retryAttempts: 0,
      }),
      UsersModule,
      AccountsModule,
      TransactionsModule,
      RecurringTransactionsModule,
    ],
  }).compile();

  const app = module.createNestApplication({ logger: false });
  // One open server for all requests, so tests can send several at once.
  await app.listen(0);
  const connection = app.get<Connection>(getConnectionToken());
  // Tests change collection rules, which MongoDB refuses during an index build.
  await Promise.all(Object.values(connection.models).map((m) => m.init()));

  return {
    app,
    connection,
    close: async () => {
      await connection.dropDatabase();
      await app.close();
    },
  };
}
