import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middlewares/requireAuth';
import {
  createNotification,
  deleteNotification,
  getAllNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from '../services/notificationService';
import { CreateNotificationInput } from '../types/models';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notifications = await getAllNotifications(req.user!.id);
    res.json(notifications);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const created = await createNotification(req.body as CreateNotificationInput, req.user!.id);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

// Must be declared before /:id/read so Express does not match "read-all" as :id
router.patch('/read-all', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await markAllNotificationsRead(req.user!.id);
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as { isRead?: unknown } | undefined;
    const isRead = typeof body?.isRead === 'boolean' ? body.isRead : true;
    const updated = await markNotificationRead(req.params.id, req.user!.id, isRead);
    if (!updated) {
      res.status(404).json({ error: 'Không tìm thấy thông báo' });
      return;
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await deleteNotification(req.params.id, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Không tìm thấy thông báo' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
