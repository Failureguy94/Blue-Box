import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private resend: Resend;
  private defaultFrom: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.getOrThrow<string>('RESEND_API_KEY');
    this.resend = new Resend(apiKey);
    this.defaultFrom = this.configService.getOrThrow<string>('EMAIL_FROM');
  }

  async sendVerificationEmail(email: string, otp: string): Promise<void> {
    try {
      await this.resend.emails.send({
        from: this.defaultFrom,
        to: email,
        subject: 'Verify your Blue-Box Account',
        html: `<p>Your verification code is: <strong>${otp}</strong></p><p>This code will expire in 10 minutes.</p>`,
      });
      this.logger.log(`Verification email sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send verification email to ${email}`, error);
    }
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    try {
      const frontendUrl = this.configService.get('FRONTEND_URL');
      const resetLink = `${frontendUrl}/reset-password?token=${token}`;
      await this.resend.emails.send({
        from: this.defaultFrom,
        to: email,
        subject: 'Reset your Blue-Box Password',
        html: `<p>Click the link below to reset your password:</p><p><a href="${resetLink}">${resetLink}</a></p><p>This link will expire in 1 hour.</p>`,
      });
      this.logger.log(`Password reset email sent to ${email}`);
    } catch (error) {
      this.logger.error(
        `Failed to send password reset email to ${email}`,
        error,
      );
    }
  }

  async sendWelcomeEmail(email: string, displayName: string): Promise<void> {
    try {
      await this.resend.emails.send({
        from: this.defaultFrom,
        to: email,
        subject: 'Welcome to Blue-Box!',
        html: `<p>Hi ${displayName},</p><p>Welcome to Blue-Box! We're excited to have you on board.</p>`,
      });
      this.logger.log(`Welcome email sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send welcome email to ${email}`, error);
    }
  }
}
