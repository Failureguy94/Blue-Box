export interface JwtPayload {
  sub: string; // userId
  role: string;
  sessionId: string;
}

export interface RefreshTokenPayload {
  sub: string; // userId
  sessionId: string;
  tokenFamily: string;
}
