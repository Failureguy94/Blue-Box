import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  // Database
  DATABASE_URL: Joi.string().required(),

  // JWT
  JWT_ACCESS_SECRET: Joi.string().required(),
  JWT_REFRESH_SECRET: Joi.string().required(),
  JWT_ACCESS_EXPIRY: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRY: Joi.string().default('30d'),

  // Encrypts identity verification selfies at rest. 64 hex chars (32 bytes),
  // e.g. `openssl rand -hex 32`. Changing it makes stored selfies unreadable.
  IDENTITY_PHOTO_KEY: Joi.string().hex().length(64).required(),

  // Redis (Optional — SessionsService falls back to an in-memory store)
  REDIS_HOST: Joi.string().allow('').default(''),
  REDIS_PORT: Joi.number().allow('').default(''),
  REDIS_PASSWORD: Joi.string().allow('').default(''),

  // ─── Phase 2+ ───────────────────────────────────────────
  // Optional while Google OAuth, email verification and Turnstile are
  // disabled. Make these required again when those features are wired up.

  // Google OAuth
  GOOGLE_CLIENT_ID: Joi.string().optional(),
  GOOGLE_CLIENT_SECRET: Joi.string().optional(),
  GOOGLE_CALLBACK_URL: Joi.string().uri().optional(),

  // Email
  RESEND_API_KEY: Joi.string().optional(),
  EMAIL_FROM: Joi.string().email().optional(),

  // Turnstile
  TURNSTILE_SITE_KEY: Joi.string().optional(),
  TURNSTILE_SECRET_KEY: Joi.string().optional(),

  // ────────────────────────────────────────────────────────

  // App
  PORT: Joi.number().default(3000),
  FRONTEND_URL: Joi.string().uri().required(),
  COOKIE_DOMAIN: Joi.string().optional(),
  // `none` when the web app is served from a different site than the API.
  COOKIE_SAME_SITE: Joi.string()
    .valid('strict', 'lax', 'none')
    .default('strict'),
  // Number of reverse-proxy hops in front of the API (1 on Render, Railway,
  // Fly). 0 when the API is reached directly.
  TRUST_PROXY: Joi.number().integer().min(0).default(0),
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
});
