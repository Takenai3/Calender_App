import crypto from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import { AppError } from '../middlewares/errorHandler';
import { requireAuth } from '../middlewares/requireAuth';
import {
  buildDiscordAuthorizeUrl,
  getCurrentUser,
  handleDiscordCallback,
  linkDiscordUserId,
  login,
  register,
  unlinkDiscord
} from '../services/authService';
import { LoginInput, RegisterInput } from '../types/auth';

const router = Router();
const OAUTH_STATE_COOKIE = 'discord_oauth_state';
const OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000;

function getFrontendUrl(): string {
  return (process.env.FRONTEND_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, '');
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await register(req.body as RegisterInput);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await login(req.body as LoginInput);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await getCurrentUser(req.user!.id);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
});

router.patch('/discord', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as { discordUserId?: unknown } | undefined;
    const rawId = typeof body?.discordUserId === 'string' ? body.discordUserId : '';
    const user = await linkDiscordUserId(req.user!.id, rawId);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
});

router.delete('/discord', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await unlinkDiscord(req.user!.id);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
});

router.get('/discord', (_req: Request, res: Response, next: NextFunction) => {
  try {
    const state = crypto.randomBytes(24).toString('hex');
    const authorizeUrl = buildDiscordAuthorizeUrl(state);

    res.cookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: OAUTH_STATE_MAX_AGE_MS
    });

    res.redirect(authorizeUrl);
  } catch (error) {
    next(error);
  }
});

router.get('/discord/callback', async (req: Request, res: Response) => {
  const frontendUrl = getFrontendUrl();
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const storedState =
    typeof cookies?.[OAUTH_STATE_COOKIE] === 'string'
      ? (cookies[OAUTH_STATE_COOKIE] as string)
      : '';

  res.clearCookie(OAUTH_STATE_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  });

  const queryState = typeof req.query.state === 'string' ? req.query.state : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';

  if (!code || !queryState || !storedState || !safeCompareStrings(queryState, storedState)) {
    res.redirect(`${frontendUrl}/login?error=invalid_state`);
    return;
  }

  try {
    const { token } = await handleDiscordCallback(code);
    res.redirect(`${frontendUrl}/auth/callback#token=${encodeURIComponent(token)}`);
  } catch (error) {
    if (error instanceof AppError && error.message === 'email_required') {
      res.redirect(`${frontendUrl}/login?error=email_required`);
      return;
    }
    res.redirect(`${frontendUrl}/login?error=oauth_failed`);
  }
});

export default router;
