import jwt from 'jsonwebtoken';
import { JwtPayload } from '../types/auth';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  return secret;
}

export function signAccessToken(user: { id: string; email: string }): string {
  const secret = getJwtSecret();
  const expiresIn = (process.env.JWT_EXPIRES_IN?.trim() || '7d') as jwt.SignOptions['expiresIn'];
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email
  };

  return jwt.sign(payload, secret, { expiresIn });
}

export function verifyAccessToken(token: string): { id: string; email: string } {
  const secret = getJwtSecret();
  const decoded = jwt.verify(token, secret);

  if (typeof decoded !== 'object' || decoded === null) {
    throw new Error('Invalid JWT payload');
  }

  const record = decoded as Record<string, unknown>;
  if (typeof record.sub !== 'string' || typeof record.email !== 'string') {
    throw new Error('Invalid JWT claims');
  }

  return {
    id: record.sub,
    email: record.email
  };
}
