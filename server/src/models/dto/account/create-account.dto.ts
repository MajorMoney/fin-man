import { z } from 'zod';

export const CreateAccountSchema = z.object({
  name: z.string().nonempty(),
  holdings: z.number(),
  holders: z.array(z.string()).min(1, 'Accounts must have at least one holder'),
  background: z.string().nullish(),
});

export type CreateAccountDto = z.infer<typeof CreateAccountSchema>;
