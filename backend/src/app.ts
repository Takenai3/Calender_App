import express, { Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import authRouter from './routes/auth';
import calendarsRouter from './routes/calendars';
import eventsRouter from './routes/events';
import attendeesRouter from './routes/attendees';
import notificationsRouter from './routes/notifications';
import remindersRouter from './routes/reminders';
import { errorHandler } from './middlewares/errorHandler';

function getAllowedOrigins(): string[] {
  const raw = process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173';
  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  return origins.length > 0 ? origins : ['http://localhost:5173'];
}

const app = express();

app.use(
  cors({
    origin: getAllowedOrigins(),
    credentials: true
  })
);
app.use(cookieParser());
app.use(express.json());

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    accessMode: 'MULTI_USER_JWT_AUTH',
    timestamp: new Date().toISOString()
  });
});

app.use('/api/auth', authRouter);
app.use('/api/calendars', calendarsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/attendees', attendeesRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/reminders', remindersRouter);

app.use(errorHandler);

if (require.main === module) {
  const port = Number(process.env.PORT) || 4000;
  app.listen(port, () => {
    console.log(`[Backend] Calendar API Server running at http://localhost:${port}`);
  });
}

export default app;
