import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { catchError, firstValueFrom } from 'rxjs';

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private readonly secretKey: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.secretKey = this.configService.getOrThrow<string>(
      'TURNSTILE_SECRET_KEY',
    );
  }

  async verifyToken(token: string, ipAddress?: string): Promise<boolean> {
    if (!token) {
      throw new BadRequestException('Turnstile token is missing');
    }

    try {
      const formData = new URLSearchParams();
      formData.append('secret', this.secretKey);
      formData.append('response', token);
      if (ipAddress) {
        formData.append('remoteip', ipAddress);
      }

      const { data } = await firstValueFrom(
        this.httpService
          .post(
            'https://challenges.cloudflare.com/turnstile/v0/siteverify',
            formData.toString(),
            {
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
              },
            },
          )
          .pipe(
            catchError((error) => {
              this.logger.error(
                'Error connecting to Cloudflare Turnstile API',
                error,
              );
              throw new BadRequestException('Failed to verify captcha');
            }),
          ),
      );

      if (!data.success) {
        this.logger.warn(
          `Turnstile verification failed: ${JSON.stringify(data['error-codes'])}`,
        );
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error(
        'Unexpected error during Turnstile verification',
        error,
      );
      return false;
    }
  }
}
