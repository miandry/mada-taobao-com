import { Module } from '@nestjs/common';
import { AdminUsersController, UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
@Module({ controllers: [UsersController, AdminUsersController], providers: [UsersService, AccessTokenGuard, RolesGuard] })
export class UsersModule {}
