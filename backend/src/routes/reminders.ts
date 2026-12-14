import { NextFunction, Request, Response, Router } from 'express';
import { prisma } from '../db/prisma';
import { requireAuth } from '../middlewares/requireAuth';
import { requireCronSecret } from '../middlewares/requireCronSecret';
import { sendDiscordDm } from '../services/notifierService';
import { checkAndDispatchReminders } from '../services/reminderScheduler';

const router = Router();

router.post(
  '/check',
  requireCronSecret,
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await checkAndDispatchReminders();
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  }
);

router.post('/test', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Always target the authenticated user from JWT; ignore any userId/discordUserId in req.body
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        discordUserId: true,
        discordDmChannelId: true
      }
    });

    if (!user) {
      res.status(401).json({ error: 'Tài khoản không tồn tại' });
      return;
    }

    if (!user.discordUserId) {
      res.status(400).json({ error: 'Tài khoản chưa liên kết Discord User ID' });
      return;
    }

    const result = await sendDiscordDm(
      {
        content: '✅ Kết nối nhắc lịch DM từ Calendar & Event Tracker thành công!'
      },
      {
        userId: user.id,
        discordUserId: user.discordUserId,
        discordDmChannelId: user.discordDmChannelId
      }
    );

    if (result.status === 'sent') {
      res.status(200).json({
        status: 'sent',
        message: 'Đã gửi tin nhắn DM kiểm tra tới Discord thành công!'
      });
      return;
    }

    if (result.status === 'skipped') {
      res.status(503).json({
        status: 'skipped',
        error: result.reason ?? 'DISCORD_BOT_TOKEN chưa được cấu hình trên máy chủ'
      });
      return;
    }

    res.status(502).json({
      status: 'failed',
      error: result.reason ?? 'Không thể gửi tin nhắn DM tới Discord'
    });
  } catch (error) {
    next(error);
  }
});

export default router;
