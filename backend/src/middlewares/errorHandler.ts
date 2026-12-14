import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ServiceError } from '../types/errors';

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}

function sanitizeErrorMessage(raw: string): string {
  const secrets = [
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_TEST,
    process.env.DISCORD_BOT_TOKEN,
    process.env.DISCORD_CLIENT_SECRET,
    process.env.JWT_SECRET,
    process.env.CRON_SECRET
  ].filter((value): value is string => typeof value === 'string' && value.length > 0);

  let sanitized = raw;
  for (const secret of secrets) {
    sanitized = sanitized.split(secret).join('[REDACTED]');
  }
  return sanitized;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof ServiceError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') {
      res.status(404).json({ error: 'Không tìm thấy bản ghi' });
      return;
    }
    if (err.code === 'P2002') {
      res.status(409).json({ error: 'Dữ liệu đã tồn tại (trùng khóa duy nhất)' });
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json({ error: 'Dữ liệu tham chiếu không hợp lệ' });
      return;
    }
  }

  const logLabel =
    err instanceof Error ? `${err.name}: ${sanitizeErrorMessage(err.message)}` : 'Unknown error';
  console.error('[ErrorHandler]', logLabel);

  res.status(500).json({ error: 'Lỗi hệ thống nội bộ' });
}
