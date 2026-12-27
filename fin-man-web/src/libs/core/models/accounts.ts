import { User } from './users';

export interface Account {
  id: number;
  name: string;
  holdings: number;
  holders: string[];
  background?: string;
}

/** Without holdings, the balance stays as it is on the server. */
export type AccountUpdate = Omit<Account, 'holdings'> & { holdings?: number };
