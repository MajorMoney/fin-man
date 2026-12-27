import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
} from '@nestjs/common';
import { AccountsService } from './accounts.service';
import {
  CreateAccountSchema,
  type CreateAccountDto,
} from 'src/models/dto/account/create-account.dto';
import {
  UpdateAccountSchema,
  type UpdateAccountDto,
} from 'src/models/dto/account/update-account.dto';
import {
  AccountTransferSchema,
  type AccountTransferDto,
} from 'src/models/dto/account/account-transfer.dto';
import { ZodValidationPipe } from 'src/validation/zod-validation.pipe';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(CreateAccountSchema)) dto: CreateAccountDto,
  ) {
    return this.accountsService.create(dto);
  }

  @Post('transfer')
  transfer(
    @Body(new ZodValidationPipe(AccountTransferSchema)) dto: AccountTransferDto,
  ) {
    return this.accountsService.transfer(dto);
  }

  @Delete('transfer/:id/revert')
  revert(@Param('id') id: string) {
    return this.accountsService.revert(Number(id));
  }

  @Get()
  findAll() {
    return this.accountsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.accountsService.findOne(Number(id));
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateAccountSchema)) dto: UpdateAccountDto,
  ) {
    return this.accountsService.update(Number(id), dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.accountsService.remove(Number(id));
  }
}
