import { Injectable } from '@nestjs/common';
import { EventsGateway } from './events.gateway.js';

export type PartnerEvent =
  | 'partner:session_started'
  | 'partner:session_completed'
  | 'partner:check_in_completed'
  | 'partner:reaction'
  | 'partner:nudge'
  | 'partner:rest_day'
  | 'pact:week_completed'
  | 'partner:plan_updated'
  | 'moderation:warning'
  | 'pact:created'
  | 'pact:at_risk'
  | 'pact:ended'
  | 'pact:reveal_eligible'
  | 'pact:revealed'
  | 'verification:updated';

/**
 * Thin facade over the websocket gateway so feature modules
 * never touch socket.io directly.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly gateway: EventsGateway) {}

  notifyUser(userId: string, event: PartnerEvent, payload: unknown = {}) {
    this.gateway.emitToUser(userId, event, payload);
  }
}
