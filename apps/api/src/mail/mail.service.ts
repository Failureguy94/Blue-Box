import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

/**
 * Sends email through Resend.
 *
 * Mail is optional: without RESEND_API_KEY and EMAIL_FROM the service logs
 * once and every send becomes a no-op returning false, so boot never depends
 * on email being configured.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend: Resend | null;
  private readonly defaultFrom: string | null;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    const from = this.configService.get<string>('EMAIL_FROM');
    if (apiKey && from) {
      this.resend = new Resend(apiKey);
      this.defaultFrom = from;
    } else {
      this.resend = null;
      this.defaultFrom = null;
      this.logger.warn(
        'Mail not configured (RESEND_API_KEY / EMAIL_FROM unset): emails will be skipped',
      );
    }
  }

  get enabled(): boolean {
    return this.resend !== null;
  }

  /** Returns true when the email was handed to Resend. */
  private async send(to: string, subject: string, html: string, label: string) {
    if (!this.resend || !this.defaultFrom) return false;
    try {
      const { error } = await this.resend.emails.send({
        from: this.defaultFrom,
        to,
        subject,
        html,
      });
      if (error) {
        this.logger.error(`Failed to send ${label} email: ${error.message}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.error(`Failed to send ${label} email`, error as Error);
      return false;
    }
  }

  private link(path: string) {
    const base = (this.configService.get<string>('FRONTEND_URL') ?? '').replace(
      /\/$/,
      '',
    );
    return `${base}${path}`;
  }

  private footer() {
    return `<p style="color:#666;font-size:12px">You get these because study reminders are on. Turn them off in <a href="${this.link('/profile')}">your profile</a>.</p>`;
  }

  async sendVerificationEmail(email: string, otp: string): Promise<void> {
    await this.send(
      email,
      'Verify your Blue-Box Account',
      `<p>Your verification code is: <strong>${otp}</strong></p><p>This code will expire in 10 minutes.</p>`,
      'verification',
    );
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const resetLink = this.link(`/reset-password?token=${token}`);
    await this.send(
      email,
      'Reset your Blue-Box Password',
      `<p>Click the link below to reset your password:</p><p><a href="${resetLink}">${resetLink}</a></p><p>This link will expire in 1 hour.</p>`,
      'password reset',
    );
  }

  async sendWelcomeEmail(email: string, displayName: string): Promise<void> {
    await this.send(
      email,
      'Welcome to Blue-Box!',
      `<p>Hi ${escapeHtml(displayName)},</p><p>Welcome to Blue-Box! We're excited to have you on board.</p>`,
      'welcome',
    );
  }

  /** Sent before the user's study window ends when they haven't checked in. */
  sendStudyReminder(email: string): Promise<boolean> {
    return this.send(
      email,
      "You haven't checked in today",
      `<p>Your study window is nearly over and today isn't checked in yet. Your partner will see whether you showed up.</p>` +
        `<p><a href="${this.link('/dashboard')}">Open Blue-Box</a></p>` +
        this.footer(),
      'study reminder',
    );
  }

  /** Sent when the partner taps "Nudge". Never names the partner. */
  /** End-of-week summary. The partner is described only as "your partner". */
  sendWeeklySummary(
    email: string,
    week: {
      weekIndex: number;
      me: {
        completed: number;
        missed: number;
        rested: number;
        studyMinutes: number;
      };
      partner: {
        completed: number;
        missed: number;
        rested: number;
        studyMinutes: number;
      };
    },
  ): Promise<boolean> {
    const line = (t: {
      completed: number;
      missed: number;
      rested: number;
      studyMinutes: number;
    }) =>
      `${t.completed} of 7 days checked in, ${t.missed} missed, ${t.rested} rest, ${t.studyMinutes} min studied`;
    return this.send(
      email,
      `Week ${week.weekIndex} of your pact is done`,
      `<p><strong>You:</strong> ${line(week.me)}</p>` +
        `<p><strong>Your partner:</strong> ${line(week.partner)}</p>` +
        `<p>Keep going, or end the pact if it isn't working. Nothing changes unless you choose.</p>` +
        `<p><a href="${this.link('/pact')}">Review the week</a></p>` +
        this.footer(),
      'weekly summary',
    );
  }

  /** A moderator warning after a report. Never says who reported. */
  sendModerationWarning(email: string): Promise<boolean> {
    return this.send(
      email,
      'A warning about your Blue-Box pact',
      `<p>A moderator reviewed a report about your behaviour in a pact and issued a warning.</p>` +
        `<p>Blue-Box is for quiet accountability: no pressure to reveal, no contact details, no harassment. Another report may lead to suspension.</p>`,
      'moderation warning',
    );
  }

  sendNudge(email: string): Promise<boolean> {
    return this.send(
      email,
      'Your Blue-Box partner nudged you',
      `<p>Your partner is checking whether you'll show up today.</p>` +
        `<p><a href="${this.link('/dashboard')}">Open Blue-Box</a></p>` +
        this.footer(),
      'nudge',
    );
  }
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
}
