import { z } from 'zod';
import { amountSchema, dateSchema } from '../common';

export const CreateTransactionSchema = z.object({
  type: z.enum(['income', 'expense']), // distinguishes income vs expense
  date: dateSchema,
  description: z.string().nonempty(),
  amount: amountSchema,
  currency: z.string().nonempty(),
  account: z.string().nonempty(),
  category: z.string().nonempty(),
  notes: z.string().nullish(),
  user: z.string().nonempty(),
  parentRecurringId: z.number().optional(),
  recurring: z.boolean().optional(),
  recurrenceRule: z.string().optional(),
  endDate: z.string().optional(),
});

export type CreateTransactionDto = z.infer<typeof CreateTransactionSchema>;

/** A transaction created by a recurring rule. Never accepted from a request. */
export type RecurringOccurrenceDto = CreateTransactionDto & {
  parentRecurringId: number;
  recurringDueDate: string;
};
