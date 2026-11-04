import { Router, Request, Response } from 'express';
import { getAllEvents } from '../services/eventService';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  const events = getAllEvents();
  res.json(events);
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
