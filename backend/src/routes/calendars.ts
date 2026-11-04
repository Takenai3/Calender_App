import { Router, Request, Response } from 'express';
import { getAllCalendars } from '../services/calendarService';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  const calendars = getAllCalendars();
  res.json(calendars);
});

router.get('/:id', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

router.post('/', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

router.put('/:id', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

router.delete('/:id', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

export default router;
