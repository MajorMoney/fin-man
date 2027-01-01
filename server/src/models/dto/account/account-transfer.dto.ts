import { z } from 'zod';
import { amountSchema, dateSchema } from '../common';

export const AccountTransferSchema = z.object({
  fromAccountId: z.number(),
  toAccountId: z.number(),
  amount: amountSchema,
  date: dateSchema,
  notes: z.string().nullish(),
});

export type AccountTransferDto = z.infer<typeof AccountTransferSchema>;
