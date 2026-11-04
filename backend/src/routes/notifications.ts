import { Router, Request, Response } from 'express';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

router.post('/', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

router.patch('/read-all', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

router.patch('/:id/read', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

router.delete('/:id', (_req: Request, res: Response) => {
  res.status(501).json({ error: 'Chưa cài đặt chức năng' });
});

export default router;
