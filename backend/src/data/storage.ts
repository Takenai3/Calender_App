import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DatabaseSchema } from '../types/models';

const DEFAULT_DB_PATH = path.join(__dirname, 'db.json');
let currentDbPath: string = DEFAULT_DB_PATH;

export function getDbFilePath(): string {
  return currentDbPath;
}

export function setDbFilePath(customPath: string): void {
  currentDbPath = customPath;
}

export function resetDbFilePath(): void {
  currentDbPath = DEFAULT_DB_PATH;
}

export function readDb(): DatabaseSchema {
  if (!fs.existsSync(currentDbPath)) {
    const emptyDb: DatabaseSchema = {
      calendars: [],
      events: [],
      attendees: [],
      notifications: []
    };
    fs.writeFileSync(currentDbPath, JSON.stringify(emptyDb, null, 2), 'utf-8');
    return emptyDb;
  }

  const rawContent = fs.readFileSync(currentDbPath, 'utf-8');
  const parsed = JSON.parse(rawContent) as Partial<DatabaseSchema>;

  return {
    calendars: Array.isArray(parsed.calendars) ? parsed.calendars : [],
    events: Array.isArray(parsed.events) ? parsed.events : [],
    attendees: Array.isArray(parsed.attendees) ? parsed.attendees : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : []
  };
}

export function writeDb(data: DatabaseSchema): void {
  fs.writeFileSync(currentDbPath, JSON.stringify(data, null, 2), 'utf-8');
}

export function generateId(prefix: string): string {
  const randomPart = crypto.randomBytes(4).toString('hex');
  return `${prefix}-${Date.now()}-${randomPart}`;
}
