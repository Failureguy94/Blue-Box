import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EventsGateway } from './events.gateway';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [EventsGateway, NotificationsService],
  exports: [NotificationsService],
})
export class WebsocketModule {}
