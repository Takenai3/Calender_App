import { loadEnv } from './utils/env';

loadEnv();

import app from './app';
import { prisma } from './db/prisma';
import {
  startReminderScheduler,
  stopReminderScheduler
} from './services/reminderScheduler';

const PORT = Number(process.env.PORT) || 4000;

const server = app.listen(PORT, () => {
  console.log(`[Backend] Calendar API Server running at http://localhost:${PORT}`);
  startReminderScheduler();
});

async function handleShutdown(signal: string): Promise<void> {
  console.log(`[Backend] Received ${signal}, shutting down gracefully...`);
  stopReminderScheduler();
  server.close(async () => {
    try {
      await prisma.$disconnect();
    } finally {
      process.exit(0);
    }
  });
}

process.on('SIGINT', () => {
  void handleShutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void handleShutdown('SIGTERM');
});
