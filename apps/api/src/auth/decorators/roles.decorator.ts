import { SetMetadata } from '@nestjs/common';
import { Role } from '../../../generated/prisma/enums.js';

export const ROLES_KEY = 'roles';

/**
 * Restricts access to users with specified roles.
 * Must be used together with RolesGuard.
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
