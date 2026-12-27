import { TestBed } from '@angular/core/testing';
import { AccountsService } from 'src/services/account-service';
import { ConfirmService } from 'src/services/confirm.service';
import { ToastService } from 'src/services/toast.service';
import { AccountModalComponent } from './account-modal.component';

describe('AccountModalComponent', () => {
  const updateAccount = jest.fn();
  let modal: AccountModalComponent;

  beforeEach(() => {
    updateAccount.mockReset();
    TestBed.configureTestingModule({
      imports: [AccountModalComponent],
      providers: [
        {
          provide: AccountsService,
          useValue: { updateAccount, rememberBackground: jest.fn() },
        },
        { provide: ConfirmService, useValue: {} },
        { provide: ToastService, useValue: { warning: jest.fn() } },
      ],
    });
    modal = TestBed.createComponent(AccountModalComponent).componentInstance;
    modal.mode = 'edit';
    modal.account = { id: 7, name: 'Main', holdings: 1000, holders: ['Ana'] };
    modal.ngOnChanges({});
  });

  it('does not send the balance when it was not changed', () => {
    modal.editForm!.name = 'Everyday';
    modal.onSave();

    const sent = updateAccount.mock.calls[0][0];
    expect(sent).toMatchObject({ id: 7, name: 'Everyday', holders: ['Ana'] });
    expect(sent).not.toHaveProperty('holdings');
  });

  it('sends the balance when it was changed', () => {
    modal.editForm!.holdings = 1200;
    modal.onSave();

    expect(updateAccount.mock.calls[0][0]).toMatchObject({
      id: 7,
      holdings: 1200,
    });
  });
});
