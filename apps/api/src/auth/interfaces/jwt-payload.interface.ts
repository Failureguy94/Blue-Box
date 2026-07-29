export interface JwtPayload {
  sub: string; // userId
  role: string;
  sessionId: string; // refresh token family — identifies one login
}

export interface RefreshTokenPayload {
  sub: string; // userId
  jti: string; // RefreshToken.id — indexed lookup for the stored hash
  family: string; // rotation lineage, mirrors JwtPayload.sessionId
}
