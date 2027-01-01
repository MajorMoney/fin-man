import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type TransactionDocument = Transaction & Document;

@Schema({ timestamps: true, discriminatorKey: 'type' })
export class Transaction {
  @Prop({ required: true, unique: true })
  id!: number;

  @Prop({ required: true })
  type!: 'income' | 'expense'; // ✅ Add type here

  @Prop({ required: true })
  date!: string;

  @Prop({ required: true })
  description!: string;

  @Prop({ required: true })
  amount!: number;

  @Prop({ required: true })
  currency!: string;

  @Prop({ required: true })
  account!: string;

  @Prop({ required: true })
  category!: string;

  @Prop()
  notes?: string;

  @Prop({ required: true })
  user!: string;

  @Prop()
  parentRecurringId?: number; // optional: id of the RecurringTransaction that generated this instance

  /** The rule's due date this was created for. Stays when the date is edited. */
  @Prop()
  recurringDueDate?: string;

  // Recurrence
  @Prop({ default: false })
  recurring?: boolean;

  @Prop()
  recurrenceRule?: string;

  @Prop()
  endDate?: string;
}

export const TransactionSchema = SchemaFactory.createForClass(Transaction);

// A rule creates one transaction per due date
TransactionSchema.index(
  { parentRecurringId: 1, recurringDueDate: 1 },
  {
    unique: true,
    partialFilterExpression: { recurringDueDate: { $type: 'string' } },
  },
);
