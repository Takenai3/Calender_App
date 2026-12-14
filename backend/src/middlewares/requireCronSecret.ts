import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function requireCronSecret(req: Request, res: Response, next: NextFunction): void {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) {
    res.status(503).json({ error: 'CRON_SECRET chưa được cấu hình' });
    return;
  }

  const providedSecret = req.header('x-cron-secret')?.trim() ?? '';
  if (!providedSecret || !timingSafeEqualString(providedSecret, expectedSecret)) {
    res.status(401).json({ error: 'Unauthorized cron request' });
    return;
  }

  next();
}
