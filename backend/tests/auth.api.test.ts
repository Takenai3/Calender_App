import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { disconnectTestDb, getTestPrisma, resetAndSeedTestDb } from './testDb';
import bcryptjs from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app';
import { AuthResponse } from '../src/types/auth';
import { Calendar, Event, EventAttendee, Notification } from '../src/types/models';

const DISCORD_TOKEN_URL = 'https://discord.com/api/v10/oauth2/token';
const DISCORD_ME_URL = 'https://discord.com/api/v10/users/@me';

function extractCookieValue(setCookieHeaders: string[] | undefined, name: string): string | null {
  if (!setCookieHeaders) return null;
  for (const header of setCookieHeaders) {
    const firstPart = header.split(';')[0];
    const eqIndex = firstPart.indexOf('=');
    if (eqIndex > 0 && firstPart.slice(0, eqIndex).trim() === name) {
      return firstPart.slice(eqIndex + 1).trim();
    }
  }
  return null;
}

describe('Backend Dual Auth & Strict Data Isolation Tests', () => {
  const originalEnv = { ...process.env };

  beforeEach(async () => {
    await resetAndSeedTestDb();
    process.env.FRONTEND_URL = 'http://localhost:5173';
    process.env.DISCORD_CLIENT_ID = 'mock-discord-client-id';
    process.env.DISCORD_CLIENT_SECRET = 'mock-discord-client-secret';
    process.env.DISCORD_REDIRECT_URI = 'http://localhost:4000/api/auth/discord/callback';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();

    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, originalEnv);
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  describe('Email/Password Registration & Validation', () => {
    it('registers a user (201), stores bcrypt hash, omits passwordHash, and auto-creates 1 default calendar', async () => {
      const res = await request(app).post('/api/auth/register').send({
        displayName: 'Alice Tester',
        email: 'Alice@Example.com',
        password: 'password123'
      });

      expect(res.status).toBe(201);
      const body = res.body as AuthResponse & { user: Record<string, unknown> };
      expect(typeof body.token).toBe('string');
      expect(body.user.email).toBe('alice@example.com');
      expect(body.user.displayName).toBe('Alice Tester');
      expect(body.user.hasPassword).toBe(true);
      expect(body.user).not.toHaveProperty('passwordHash');
      expect(body.user).not.toHaveProperty('discordDmChannelId');

      const prisma = await getTestPrisma();
      const dbUser = await prisma.user.findUnique({
        where: { id: body.user.id },
        include: { calendars: true }
      });
      expect(dbUser).not.toBeNull();
      expect(dbUser!.passwordHash).not.toBe('password123');
      expect(await bcryptjs.compare('password123', dbUser!.passwordHash!)).toBe(true);
      expect(dbUser!.calendars).toHaveLength(1);
      expect(dbUser!.calendars[0].isDefault).toBe(true);
      expect(dbUser!.calendars[0].isVisible).toBe(true);
    });

    it('rejects duplicate email (409), short password < 8 chars (400), and invalid email (400)', async () => {
      const dupRes = await request(app).post('/api/auth/register').send({
        displayName: 'Dup User',
        email: 'demo@local.test',
        password: 'password123'
      });
      expect(dupRes.status).toBe(409);

      const shortPwdRes = await request(app).post('/api/auth/register').send({
        displayName: 'Short Pwd',
        email: 'short@example.com',
        password: 'short'
      });
      expect(shortPwdRes.status).toBe(400);

      const badEmailRes = await request(app).post('/api/auth/register').send({
        displayName: 'Bad Email',
        email: 'not-an-email',
        password: 'password123'
      });
      expect(badEmailRes.status).toBe(400);
    });
  });

  describe('Email/Password Login & GET /api/auth/me', () => {
    it('logs in valid demo user (200) and returns generic 401 for wrong password, unknown email, or Discord-only user', async () => {
      const okRes = await request(app).post('/api/auth/login').send({
        email: 'demo@local.test',
        password: 'demo123456'
      });
      expect(okRes.status).toBe(200);
      const okBody = okRes.body as AuthResponse & { user: Record<string, unknown> };
      expect(typeof okBody.token).toBe('string');
      expect(okBody.user).not.toHaveProperty('passwordHash');

      const wrongPwdRes = await request(app).post('/api/auth/login').send({
        email: 'demo@local.test',
        password: 'wrong-password'
      });
      expect(wrongPwdRes.status).toBe(401);

      const unknownEmailRes = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'password123'
      });
      expect(unknownEmailRes.status).toBe(401);
      expect(unknownEmailRes.body.error).toBe(wrongPwdRes.body.error);

      // Discord-only user (passwordHash = null)
      const prisma = await getTestPrisma();
      await prisma.user.create({
        data: {
          email: 'discordonly@example.com',
          passwordHash: null,
          displayName: 'Discord Only',
          discordUserId: 'disc-only-123'
        }
      });

      const discordOnlyRes = await request(app).post('/api/auth/login').send({
        email: 'discordonly@example.com',
        password: 'password123'
      });
      expect(discordOnlyRes.status).toBe(401);
      expect(discordOnlyRes.body.error).toBe(wrongPwdRes.body.error);
    });

    it('returns current user on GET /api/auth/me with valid token and 401 when missing/invalid/expired', async () => {
      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'demo@local.test',
        password: 'demo123456'
      });
      const { token } = loginRes.body as AuthResponse;

      const meRes = await request(app)
        .get('/api/auth/me')
        .set({ Authorization: `Bearer ${token}` });
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('demo@local.test');
      expect(meRes.body.user).not.toHaveProperty('passwordHash');

      const noTokenRes = await request(app).get('/api/auth/me');
      expect(noTokenRes.status).toBe(401);

      const badTokenRes = await request(app)
        .get('/api/auth/me')
        .set({ Authorization: 'Bearer not.a.valid.jwt' });
      expect(badTokenRes.status).toBe(401);

      const expiredToken = jwt.sign(
        { sub: 'user-demo', email: 'demo@local.test' },
        process.env.JWT_SECRET!,
        { expiresIn: -10 }
      );
      const expiredRes = await request(app)
        .get('/api/auth/me')
        .set({ Authorization: `Bearer ${expiredToken}` });
      expect(expiredRes.status).toBe(401);
    });
  });

  describe('Discord OAuth2 Flow & Account Linking', () => {
    it('redirects GET /api/auth/discord with state and HttpOnly cookie, and rejects invalid/missing state on callback', async () => {
      const startRes = await request(app).get('/api/auth/discord');
      expect(startRes.status).toBe(302);
      const location = startRes.headers.location as string;
      expect(location).toContain('https://discord.com/oauth2/authorize');
      expect(location).toContain('scope=identify+email');

      const setCookies = startRes.headers['set-cookie'] as unknown as string[] | undefined;
      const stateCookie = extractCookieValue(setCookies, 'discord_oauth_state');
      expect(stateCookie).toBeTruthy();
      expect(location).toContain(`state=${stateCookie}`);
      expect(setCookies?.some((c) => c.toLowerCase().includes('httponly'))).toBe(true);

      // Missing cookie / mismatched state -> redirect to /login?error=invalid_state
      const badStateRes = await request(app)
        .get('/api/auth/discord/callback?code=abc&state=wrong-state')
        .set('Cookie', [`discord_oauth_state=${stateCookie}`]);
      expect(badStateRes.status).toBe(302);
      expect(badStateRes.headers.location).toBe('http://localhost:5173/login?error=invalid_state');

      const missingStateRes = await request(app).get('/api/auth/discord/callback?code=abc');
      expect(missingStateRes.status).toBe(302);
      expect(missingStateRes.headers.location).toBe(
        'http://localhost:5173/login?error=invalid_state'
      );
    });

    it('creates new user + 1 default calendar on Discord callback, links verified email, and logs in existing discordUserId', async () => {
      let mockDiscordProfile: Record<string, unknown> = {
        id: 'discord-new-999',
        username: 'newgamer',
        global_name: 'New Gamer',
        email: 'newgamer@discord.test',
        verified: true,
        avatar: 'abc123avatar'
      };

      const fetchMock = vi.fn().mockImplementation(async (url: string) => {
        if (url === DISCORD_TOKEN_URL) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ access_token: 'mock-discord-access-token' })
          };
        }
        if (url === DISCORD_ME_URL) {
          return {
            ok: true,
            status: 200,
            json: async () => mockDiscordProfile
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      });
      vi.stubGlobal('fetch', fetchMock);

      const startAndCallback = async () => {
        const initRes = await request(app).get('/api/auth/discord');
        const setCookies = initRes.headers['set-cookie'] as unknown as string[] | undefined;
        const state = extractCookieValue(setCookies, 'discord_oauth_state')!;
        return request(app)
          .get(`/api/auth/discord/callback?code=valid-code&state=${state}`)
          .set('Cookie', [`discord_oauth_state=${state}`]);
      };

      // Case 1: Brand new Discord user -> creates user (passwordHash = null) + default calendar
      const newUserCb = await startAndCallback();
      expect(newUserCb.status).toBe(302);
      expect(newUserCb.headers.location).toMatch(
        /^http:\/\/localhost:5173\/auth\/callback#token=.+/
      );

      const prisma = await getTestPrisma();
      const createdDiscordUser = await prisma.user.findUnique({
        where: { discordUserId: 'discord-new-999' },
        include: { calendars: true }
      });
      expect(createdDiscordUser).not.toBeNull();
      expect(createdDiscordUser!.passwordHash).toBeNull();
      expect(createdDiscordUser!.displayName).toBe('New Gamer');
      expect(createdDiscordUser!.calendars).toHaveLength(1);
      expect(createdDiscordUser!.calendars[0].isDefault).toBe(true);

      // Case 2: Existing Discord user logs in again -> same account, no duplicate
      const repeatCb = await startAndCallback();
      expect(repeatCb.status).toBe(302);
      const tokenHash = (repeatCb.headers.location as string).split('#token=')[1];
      const meRes = await request(app)
        .get('/api/auth/me')
        .set({ Authorization: `Bearer ${decodeURIComponent(tokenHash)}` });
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.id).toBe(createdDiscordUser!.id);

      // Case 3: Matching verified email links discordUserId to existing demo@local.test account
      mockDiscordProfile = {
        id: 'discord-link-demo-777',
        username: 'demodiscord',
        global_name: 'Demo Discord',
        email: 'demo@local.test',
        verified: true,
        avatar: 'demoavatar'
      };
      const linkCb = await startAndCallback();
      expect(linkCb.status).toBe(302);

      const linkedDemo = await prisma.user.findUnique({
        where: { email: 'demo@local.test' }
      });
      expect(linkedDemo!.discordUserId).toBe('discord-link-demo-777');
      const usersWithDemoEmail = await prisma.user.count({
        where: { email: 'demo@local.test' }
      });
      expect(usersWithDemoEmail).toBe(1);
    });
  });

  describe('Strict Data Isolation (User A vs User B) & Protected Endpoints', () => {
    it('rejects unauthenticated requests across all protected endpoints with 401', async () => {
      expect((await request(app).get('/api/calendars')).status).toBe(401);
      expect((await request(app).get('/api/events')).status).toBe(401);
      expect((await request(app).get('/api/attendees')).status).toBe(401);
      expect((await request(app).get('/api/notifications')).status).toBe(401);
      expect((await request(app).get('/api/auth/me')).status).toBe(401);
      expect((await request(app).post('/api/reminders/test')).status).toBe(401);
    });

    it('prevents User B from reading, mutating, deleting, or creating events in User A resources', async () => {
      const regA = await request(app).post('/api/auth/register').send({
        displayName: 'User A',
        email: 'usera@example.com',
        password: 'password123'
      });
      const regB = await request(app).post('/api/auth/register').send({
        displayName: 'User B',
        email: 'userb@example.com',
        password: 'password123'
      });

      const headerA = { Authorization: `Bearer ${(regA.body as AuthResponse).token}` };
      const headerB = { Authorization: `Bearer ${(regB.body as AuthResponse).token}` };

      // User A creates extra calendar, event, attendee, and notification
      const calARes = await request(app).post('/api/calendars').set(headerA).send({
        name: 'User A Secret Calendar',
        color: '#ef4444'
      });
      expect(calARes.status).toBe(201);
      const calA = calARes.body as Calendar;

      const evtARes = await request(app).post('/api/events').set(headerA).send({
        calendarId: calA.id,
        title: 'User A Private Meeting',
        startTime: '2026-12-20T09:00:00.000Z',
        endTime: '2026-12-20T10:00:00.000Z',
        isAllDay: false
      });
      expect(evtARes.status).toBe(201);
      const evtA = evtARes.body as Event;

      const attARes = await request(app).post('/api/attendees').set(headerA).send({
        eventId: evtA.id,
        email: 'guest@example.com'
      });
      expect(attARes.status).toBe(201);
      const attA = attARes.body as EventAttendee;

      const notifARes = await request(app).post('/api/notifications').set(headerA).send({
        eventId: evtA.id,
        message: 'Private reminder for A'
      });
      expect(notifARes.status).toBe(201);
      const notifA = notifARes.body as Notification;

      // User B listing endpoints must NOT contain User A's records
      const listCalB = await request(app).get('/api/calendars').set(headerB);
      expect((listCalB.body as Calendar[]).some((c) => c.id === calA.id)).toBe(false);

      const listEvtB = await request(app).get('/api/events').set(headerB);
      expect((listEvtB.body as Event[]).length).toBe(0);

      const listAttB = await request(app).get('/api/attendees').set(headerB);
      expect((listAttB.body as EventAttendee[]).length).toBe(0);

      const listNotifB = await request(app).get('/api/notifications').set(headerB);
      expect((listNotifB.body as Notification[]).length).toBe(0);

      // User B attempting direct read/update/delete on User A's Calendar -> 404
      expect((await request(app).get(`/api/calendars/${calA.id}`).set(headerB)).status).toBe(404);
      expect(
        (await request(app).put(`/api/calendars/${calA.id}`).set(headerB).send({ name: 'Hacked' }))
          .status
      ).toBe(404);
      expect((await request(app).delete(`/api/calendars/${calA.id}`).set(headerB)).status).toBe(
        404
      );

      // User B attempting direct read/update/delete on User A's Event -> 404
      expect((await request(app).get(`/api/events/${evtA.id}`).set(headerB)).status).toBe(404);
      expect(
        (await request(app).put(`/api/events/${evtA.id}`).set(headerB).send({ title: 'Hacked' }))
          .status
      ).toBe(404);
      expect((await request(app).delete(`/api/events/${evtA.id}`).set(headerB)).status).toBe(404);

      // User B attempting to create an Event inside User A's calendar -> 400
      const crossEvtRes = await request(app).post('/api/events').set(headerB).send({
        calendarId: calA.id,
        title: 'Injected Event',
        startTime: '2026-12-21T09:00:00.000Z',
        endTime: '2026-12-21T10:00:00.000Z',
        isAllDay: false
      });
      expect(crossEvtRes.status).toBe(400);

      // User B attempting to mutate/delete User A's Attendee -> 404 (and add attendee to User A's event -> 400)
      expect(
        (
          await request(app)
            .patch(`/api/attendees/${attA.id}`)
            .set(headerB)
            .send({ status: 'DECLINED' })
        ).status
      ).toBe(404);
      expect((await request(app).delete(`/api/attendees/${attA.id}`).set(headerB)).status).toBe(
        404
      );
      expect(
        (
          await request(app)
            .post('/api/attendees')
            .set(headerB)
            .send({ eventId: evtA.id, email: 'attacker@example.com' })
        ).status
      ).toBe(400);

      // User B attempting to mark read/delete User A's Notification -> 404
      expect(
        (
          await request(app)
            .patch(`/api/notifications/${notifA.id}/read`)
            .set(headerB)
            .send({ isRead: true })
        ).status
      ).toBe(404);
      expect(
        (await request(app).delete(`/api/notifications/${notifA.id}`).set(headerB)).status
      ).toBe(404);
    });
  });

  describe('Discord Account Link / Unlink Settings API (PATCH & DELETE /api/auth/discord)', () => {
    it('links/updates valid Discord Snowflake (200), resets discordDmChannelId, rejects invalid format (400) and duplicate owner (409)', async () => {
      const regA = await request(app).post('/api/auth/register').send({
        displayName: 'Link A',
        email: 'linka@example.com',
        password: 'password123'
      });
      const regB = await request(app).post('/api/auth/register').send({
        displayName: 'Link B',
        email: 'linkb@example.com',
        password: 'password123'
      });

      const bodyA = regA.body as AuthResponse;
      const bodyB = regB.body as AuthResponse;
      const headerA = { Authorization: `Bearer ${bodyA.token}` };
      const headerB = { Authorization: `Bearer ${bodyB.token}` };

      // Pre-populate a cached DM channel ID to confirm changing discordUserId resets it to null
      const prisma = await getTestPrisma();
      await prisma.user.update({
        where: { id: bodyA.user.id },
        data: { discordDmChannelId: 'old-dm-channel' }
      });

      // Invalid Snowflake formats -> 400
      expect(
        (
          await request(app)
            .patch('/api/auth/discord')
            .set(headerA)
            .send({ discordUserId: 'abc123' })
        ).status
      ).toBe(400);
      expect(
        (
          await request(app)
            .patch('/api/auth/discord')
            .set(headerA)
            .send({ discordUserId: '1234567890' })
        ).status
      ).toBe(400);

      // Valid Snowflake -> 200, updates discordUserId, resets discordDmChannelId, omits secret fields
      const linkRes = await request(app)
        .patch('/api/auth/discord')
        .set(headerA)
        .send({ discordUserId: '123456789012345678' });
      expect(linkRes.status).toBe(200);
      expect(linkRes.body.user.discordUserId).toBe('123456789012345678');
      expect(linkRes.body.user).not.toHaveProperty('discordDmChannelId');
      expect(linkRes.body.user).not.toHaveProperty('passwordHash');

      const dbUserA = await prisma.user.findUnique({ where: { id: bodyA.user.id } });
      expect(dbUserA?.discordDmChannelId).toBeNull();

      // Another user trying to link the same Discord User ID -> 409
      const conflictRes = await request(app)
        .patch('/api/auth/discord')
        .set(headerB)
        .send({ discordUserId: '123456789012345678' });
      expect(conflictRes.status).toBe(409);
    });

    it('unlinks Discord for password-protected accounts (200) and blocks unlink for Discord-only accounts (400)', async () => {
      const regRes = await request(app).post('/api/auth/register').send({
        displayName: 'Unlink User',
        email: 'unlink@example.com',
        password: 'password123'
      });
      const regBody = regRes.body as AuthResponse;
      const header = { Authorization: `Bearer ${regBody.token}` };

      const prisma = await getTestPrisma();
      await prisma.user.update({
        where: { id: regBody.user.id },
        data: {
          discordUserId: '555555555555555555',
          discordDmChannelId: 'dm-555'
        }
      });

      const unlinkOk = await request(app).delete('/api/auth/discord').set(header);
      expect(unlinkOk.status).toBe(200);
      expect(unlinkOk.body.user.discordUserId).toBeNull();
      expect(unlinkOk.body.user).not.toHaveProperty('discordDmChannelId');

      const dbAfterUnlink = await prisma.user.findUnique({ where: { id: regBody.user.id } });
      expect(dbAfterUnlink?.discordUserId).toBeNull();
      expect(dbAfterUnlink?.discordDmChannelId).toBeNull();

      // Discord-only user (passwordHash: null) -> blocked with 400 to prevent account lockout
      const discordOnlyUser = await prisma.user.create({
        data: {
          email: 'discordonly-unlink@example.com',
          passwordHash: null,
          displayName: 'Discord Only',
          discordUserId: '666666666666666666',
          discordDmChannelId: 'dm-666'
        }
      });

      const discordOnlyToken = jwt.sign(
        { sub: discordOnlyUser.id, email: discordOnlyUser.email },
        process.env.JWT_SECRET!,
        { expiresIn: '1h' }
      );
      const blockedRes = await request(app)
        .delete('/api/auth/discord')
        .set({ Authorization: `Bearer ${discordOnlyToken}` });
      expect(blockedRes.status).toBe(400);

      const dbStillLinked = await prisma.user.findUnique({
        where: { id: discordOnlyUser.id }
      });
      expect(dbStillLinked?.discordUserId).toBe('666666666666666666');
    });
  });
});
