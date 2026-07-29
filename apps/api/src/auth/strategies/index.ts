// Phase 1 surface only. google.strategy.ts remains on disk for Phase 2 but is
// not exported — its constructor calls getOrThrow('GOOGLE_CLIENT_ID'), so
// leaving it out keeps the Google config optional.
export { JwtStrategy } from './jwt.strategy';
