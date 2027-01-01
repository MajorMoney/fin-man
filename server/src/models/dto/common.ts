import { z } from 'zod';

export const amountSchema = z.number().positive('Must be greater than 0');

export const dateSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Must be a valid date');
