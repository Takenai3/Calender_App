import { PrismaClient } from '@prisma/client';
import { loadEnv } from '../utils/env';

// Ensure backend/.env is loaded before PrismaClient reads process.env.DATABASE_URL
// (never overwrites variables already present in process.env, e.g. DATABASE_URL_TEST).
loadEnv();

const globalForPrisma = globalThis as typeof globalThis & {
  __calendarPrisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.__calendarPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__calendarPrisma = prisma;
}
