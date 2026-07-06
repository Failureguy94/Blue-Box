import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Extracts the authenticated user from the request object.
 * The user is attached by JwtAuthGuard after token validation.
 *
 * @example
 * @Get('me')
 * getProfile(@CurrentUser() user: User) { return user; }
 *
 * @example
 * @Get('me/id')
 * getId(@CurrentUser('id') userId: string) { return userId; }
 */
export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;

    if (data) {
      return user?.[data];
    }

    return user;
  },
);
