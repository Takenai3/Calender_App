import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middlewares/requireAuth';
import {
  createAttendee,
  deleteAttendee,
  getAttendees,
  updateAttendeeStatus
} from '../services/attendeeService';
import { AttendeeStatus, CreateAttendeeInput } from '../types/models';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventId = typeof req.query.eventId === 'string' ? req.query.eventId : undefined;
    const attendees = await getAttendees(req.user!.id, eventId);
    res.json(attendees);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const created = await createAttendee(req.body as CreateAttendeeInput, req.user!.id);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as { status?: AttendeeStatus };
    const updated = await updateAttendeeStatus(
      req.params.id,
      body.status as AttendeeStatus,
      req.user!.id
    );
    if (!updated) {
      res.status(404).json({ error: 'Không tìm thấy người tham dự' });
      return;
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await deleteAttendee(req.params.id, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Không tìm thấy người tham dự' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
