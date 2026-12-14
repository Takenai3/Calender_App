import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middlewares/requireAuth';
import {
  createCalendar,
  deleteCalendar,
  getAllCalendars,
  getCalendarById,
  updateCalendar
} from '../services/calendarService';
import { CreateCalendarInput, UpdateCalendarInput } from '../types/models';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const calendars = await getAllCalendars(req.user!.id);
    res.json(calendars);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const calendar = await getCalendarById(req.params.id, req.user!.id);
    if (!calendar) {
      res.status(404).json({ error: 'Không tìm thấy lịch' });
      return;
    }
    res.json(calendar);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const created = await createCalendar(req.body as CreateCalendarInput, req.user!.id);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await updateCalendar(
      req.params.id,
      req.body as UpdateCalendarInput,
      req.user!.id
    );
    if (!updated) {
      res.status(404).json({ error: 'Không tìm thấy lịch' });
      return;
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await deleteCalendar(req.params.id, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Không tìm thấy lịch' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
