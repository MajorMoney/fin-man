// src/models/dto/recurring/create-recurring-transaction.dto.ts
import { z } from 'zod';
import { amountSchema, dateSchema } from '../common';

export const CreateRecurringTransactionSchema = z.object({
  startDate: dateSchema, // first occurrence
  type: z.enum(['income', 'expense']),
  description: z.string().nonempty(),
  amount: amountSchema,
  currency: z.string().nonempty(),
  account: z.string().nonempty(),
  category: z.string().nonempty(),
  notes: z.string().nullish(),
  user: z.string().nonempty(),
  recurrenceRule: z.string().nonempty(), // RRULE string required for recurring
  endDate: z.union([dateSchema, z.literal('')]).nullish(), // optional cutoff; the form sends '' when cleared
  nextDueDate: z.string().optional(),
});

export type CreateRecurringTransactionDto = z.infer<
  typeof CreateRecurringTransactionSchema
>;
