import type { PrismaClient } from '@prisma/client';
import { DEFAULT_USER_EMAIL, DEFAULT_USER_ID } from '../src/constants/defaultUser';
import { loadEnv } from '../src/utils/env';
import { signAccessToken } from '../src/utils/jwt';

loadEnv();

if (!process.env.JWT_SECRET?.trim()) {
  process.env.JWT_SECRET = 'test-only-jwt-secret-key-at-least-32-chars';
}

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
const currentDatabaseUrl = process.env.DATABASE_URL?.trim();

if (!testDatabaseUrl) {
  throw new Error(
    '[testDb] DATABASE_URL_TEST is required to run backend tests safely. ' +
      'Please define DATABASE_URL_TEST in backend/.env or your shell environment.'
  );
}

const globalForTestDb = globalThis as typeof globalThis & {
  __calendarTestDbConfigured?: boolean;
};

if (!globalForTestDb.__calendarTestDbConfigured) {
  if (currentDatabaseUrl && currentDatabaseUrl === testDatabaseUrl) {
    throw new Error(
      '[testDb] DATABASE_URL_TEST must be different from DATABASE_URL to prevent truncating the dev/production database.'
    );
  }

  process.env.DATABASE_URL = testDatabaseUrl;
  globalForTestDb.__calendarTestDbConfigured = true;
}

export function createAuthHeader(
  userId: string = DEFAULT_USER_ID,
  email: string = DEFAULT_USER_EMAIL
): { Authorization: string } {
  const token = signAccessToken({ id: userId, email });
  return {
    Authorization: `Bearer ${token}`
  };
}

export async function getTestPrisma(): Promise<PrismaClient> {
  const { prisma } = await import('../src/db/prisma');
  return prisma;
}

export async function resetAndSeedTestDb(): Promise<void> {
  const prisma = await getTestPrisma();
  const { seedDatabase } = await import('../prisma/seed');

  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "sent_reminders", "notifications", "event_attendees", "events", "calendars", "users" CASCADE;'
  );
  await seedDatabase(prisma);
}

export async function disconnectTestDb(): Promise<void> {
  const prisma = await getTestPrisma();
  await prisma.$disconnect();
}
