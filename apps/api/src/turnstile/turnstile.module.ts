import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TurnstileService } from './turnstile.service';

@Module({
  imports: [HttpModule],
  providers: [TurnstileService],
  exports: [TurnstileService],
})
export class TurnstileModule {}
