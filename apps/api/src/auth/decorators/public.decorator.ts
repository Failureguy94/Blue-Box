import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route as public — skips JwtAuthGuard.
 * Without this decorator, all routes require authentication by default.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
