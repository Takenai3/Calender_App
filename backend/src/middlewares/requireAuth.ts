import { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../utils/jwt';

const UNAUTHORIZED_MESSAGE = 'Vui lòng đăng nhập để tiếp tục';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: UNAUTHORIZED_MESSAGE });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: UNAUTHORIZED_MESSAGE });
    return;
  }

  try {
    const verified = verifyAccessToken(token);
    req.user = {
      id: verified.id,
      email: verified.email
    };
    next();
  } catch {
    res.status(401).json({ error: UNAUTHORIZED_MESSAGE });
  }
}
