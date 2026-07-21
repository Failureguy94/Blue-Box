import { Module } from '@nestjs/common';
import { PactsController } from './pacts.controller';
import { PactsService } from './pacts.service';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [UsersModule],
  controllers: [PactsController],
  providers: [PactsService],
  exports: [PactsService],
})
export class PactsModule {}
