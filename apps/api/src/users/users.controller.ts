import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { success } from '../common/api-response.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { UsersService } from './users.service.js';
import { AddressDto, UpdateAccountStatusDto, UpdateAddressDto, UpdateProfileDto } from './users.dto.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { RoleType } from '../../generated/prisma/client.js';

@ApiTags('Users') @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}
  @Get() async getProfile(@CurrentUser() user: AuthenticatedUser) { return success(await this.users.getProfile(user.id), 'profileRetrieved'); }
  @Patch() async updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) { return success(await this.users.updateProfile(user.id, dto), 'profileUpdated'); }
  @Get('addresses') async addresses(@CurrentUser() user: AuthenticatedUser) { return success(await this.users.listAddresses(user.id), 'addressesRetrieved'); }
  @Post('addresses') @HttpCode(HttpStatus.CREATED) async createAddress(@CurrentUser() user: AuthenticatedUser, @Body() dto: AddressDto) { return success(await this.users.createAddress(user.id, dto), 'addressCreated'); }
  @Patch('addresses/:id') async updateAddress(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateAddressDto) { return success(await this.users.updateAddress(user.id, id, dto), 'addressUpdated'); }
  @Delete('addresses/:id') @HttpCode(HttpStatus.OK) async deleteAddress(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) { await this.users.deleteAddress(user.id, id); return success(null, 'addressDeleted'); }
  @Get('sessions') async sessions(@CurrentUser() user: AuthenticatedUser) { return success(await this.users.listSessions(user.id, user.sessionId), 'sessionsRetrieved'); }
  @Delete('sessions/:id') @HttpCode(HttpStatus.OK) async revokeSession(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) { await this.users.revokeSession(user.id, id); return success(null, 'loggedOut'); }
}

@ApiTags('Users') @ApiBearerAuth() @UseGuards(AccessTokenGuard, RolesGuard) @Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN)
@Controller('users')
export class AdminUsersController {
  constructor(private readonly users: UsersService) {}
  @Patch(':id/status') async setStatus(@CurrentUser() actor: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateAccountStatusDto) {
    return success(await this.users.changeAccountStatus(actor.id, actor.roles, id, dto.status), dto.status === 'SUSPENDED' ? 'accountSuspended' : 'accountReactivated');
  }
}
