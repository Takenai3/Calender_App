import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middlewares/requireAuth';
import {
  bulkDeleteEvents,
  createEvent,
  deleteEvent,
  getAllEvents,
  getEventById,
  updateEvent
} from '../services/eventService';
import { CreateEventInput, UpdateEventInput } from '../types/models';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const calendarId =
      typeof req.query.calendarId === 'string' ? req.query.calendarId : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;

    const events = await getAllEvents(req.user!.id, { calendarId, category, search });
    res.json(events);
  } catch (error) {
    next(error);
  }
});

router.post('/bulk-delete', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as { ids?: unknown } | undefined;
    const result = await bulkDeleteEvents(req.user!.id, body?.ids);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const event = await getEventById(req.params.id, req.user!.id);
    if (!event) {
      res.status(404).json({ error: 'Không tìm thấy sự kiện' });
      return;
    }
    res.json(event);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const created = await createEvent(req.body as CreateEventInput, req.user!.id);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await updateEvent(
      req.params.id,
      req.body as UpdateEventInput,
      req.user!.id
    );
    if (!updated) {
      res.status(404).json({ error: 'Không tìm thấy sự kiện' });
      return;
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await deleteEvent(req.params.id, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Không tìm thấy sự kiện' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
