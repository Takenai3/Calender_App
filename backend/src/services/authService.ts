import crypto from 'crypto';
import bcryptjs from 'bcryptjs';
import { User as PrismaUser } from '@prisma/client';
import { prisma } from '../db/prisma';
import { AppError } from '../middlewares/errorHandler';
import { AuthResponse, LoginInput, RegisterInput, SafeUser } from '../types/auth';
import { signAccessToken } from '../utils/jwt';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DISCORD_SNOWFLAKE_REGEX = /^\d{17,20}$/;
const BCRYPT_SALT_ROUNDS = 10;
const INVALID_CREDENTIALS_MESSAGE = 'Email hoặc mật khẩu không đúng';

interface DiscordOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

interface DiscordUserProfile {
  id: string;
  username: string;
  globalName: string | null;
  email: string | null;
  verified: boolean;
  avatar: string | null;
}

function createPrefixedId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

export function toSafeUser(user: PrismaUser): SafeUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    hasPassword: Boolean(user.passwordHash),
    discordUserId: user.discordUserId,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString()
  };
}

function getDiscordOAuthConfig(): DiscordOAuthConfig {
  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
  const redirectUri = process.env.DISCORD_REDIRECT_URI?.trim();

  if (!clientId || !clientSecret || !redirectUri) {
    throw new AppError(503, 'Discord OAuth2 chưa được cấu hình');
  }

  return { clientId, clientSecret, redirectUri };
}

function parseDiscordTokenResponse(data: unknown): string {
  if (typeof data !== 'object' || data === null) {
    throw new AppError(502, 'Phản hồi token từ Discord không hợp lệ');
  }
  const record = data as Record<string, unknown>;
  if (typeof record.access_token !== 'string' || record.access_token.trim() === '') {
    throw new AppError(502, 'Discord không trả về access_token');
  }
  return record.access_token;
}

function parseDiscordUserResponse(data: unknown): DiscordUserProfile {
  if (typeof data !== 'object' || data === null) {
    throw new AppError(502, 'Phản hồi thông tin người dùng từ Discord không hợp lệ');
  }

  const record = data as Record<string, unknown>;
  if (typeof record.id !== 'string' || record.id.trim() === '') {
    throw new AppError(502, 'Discord không trả về user id');
  }
  if (typeof record.username !== 'string' || record.username.trim() === '') {
    throw new AppError(502, 'Discord không trả về username');
  }

  const globalName =
    typeof record.global_name === 'string' && record.global_name.trim() !== ''
      ? record.global_name.trim()
      : null;
  const email =
    typeof record.email === 'string' && record.email.trim() !== ''
      ? record.email.trim().toLowerCase()
      : null;
  const verified = record.verified === true;
  const avatar =
    typeof record.avatar === 'string' && record.avatar.trim() !== ''
      ? record.avatar.trim()
      : null;

  return {
    id: record.id.trim(),
    username: record.username.trim(),
    globalName,
    email,
    verified,
    avatar
  };
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const displayName = typeof input.displayName === 'string' ? input.displayName.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (!displayName) {
    throw new AppError(400, 'Tên hiển thị không được để trống');
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'Định dạng email không hợp lệ');
  }

  if (password.length < 8) {
    throw new AppError(400, 'Mật khẩu phải có ít nhất 8 ký tự');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(409, 'Email đã được sử dụng');
  }

  const passwordHash = await bcryptjs.hash(password, BCRYPT_SALT_ROUNDS);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        displayName
      }
    });

    await tx.calendar.create({
      data: {
        id: createPrefixedId('cal'),
        userId: user.id,
        name: 'Lịch mặc định',
        description: 'Lịch cá nhân mặc định',
        color: '#3b82f6',
        isDefault: true,
        isVisible: true
      }
    });

    return user;
  });

  const token = signAccessToken({ id: createdUser.id, email: createdUser.email });
  return {
    token,
    user: toSafeUser(createdUser)
  };
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (!email || !password) {
    throw new AppError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    throw new AppError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  const matches = await bcryptjs.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  const token = signAccessToken({ id: user.id, email: user.email });
  return {
    token,
    user: toSafeUser(user)
  };
}

export async function getCurrentUser(userId: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(401, 'Tài khoản không tồn tại');
  }
  return toSafeUser(user);
}

export function buildDiscordAuthorizeUrl(state: string): string {
  const { clientId, redirectUri } = getDiscordOAuthConfig();

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify email',
    state
  });

  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

export async function handleDiscordCallback(code: string): Promise<AuthResponse> {
  const { clientId, clientSecret, redirectUri } = getDiscordOAuthConfig();

  const tokenBody = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri
  });

  const tokenRes = await globalThis.fetch(`${DISCORD_API_BASE}/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: tokenBody.toString(),
    signal: AbortSignal.timeout(5000)
  });

  if (!tokenRes.ok) {
    throw new AppError(502, `Discord token exchange failed (HTTP ${tokenRes.status})`);
  }

  const accessToken = parseDiscordTokenResponse(await tokenRes.json());

  const profileRes = await globalThis.fetch(`${DISCORD_API_BASE}/users/@me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`
    },
    signal: AbortSignal.timeout(5000)
  });

  if (!profileRes.ok) {
    throw new AppError(502, `Discord user profile fetch failed (HTTP ${profileRes.status})`);
  }

  const profile = parseDiscordUserResponse(await profileRes.json());
  const avatarUrl = profile.avatar
    ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
    : null;

  // 1. Existing user with matching discordUserId
  const existingByDiscord = await prisma.user.findUnique({
    where: { discordUserId: profile.id }
  });

  if (existingByDiscord) {
    const user =
      avatarUrl && avatarUrl !== existingByDiscord.avatarUrl
        ? await prisma.user.update({
            where: { id: existingByDiscord.id },
            data: { avatarUrl }
          })
        : existingByDiscord;

    const token = signAccessToken({ id: user.id, email: user.email });
    return { token, user: toSafeUser(user) };
  }

  // 2. Link to existing account if Discord email is verified and matches
  if (profile.email && profile.verified) {
    const existingByEmail = await prisma.user.findUnique({
      where: { email: profile.email }
    });

    if (existingByEmail) {
      const linkedUser = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          discordUserId: profile.id,
          ...(existingByEmail.avatarUrl === null && avatarUrl ? { avatarUrl } : {})
        }
      });

      const token = signAccessToken({ id: linkedUser.id, email: linkedUser.email });
      return { token, user: toSafeUser(linkedUser) };
    }
  }

  // 3. Create new user + default calendar
  if (!profile.email) {
    throw new AppError(400, 'email_required');
  }

  const displayName = profile.globalName ?? profile.username;
  const newUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: profile.email!,
        passwordHash: null,
        displayName,
        avatarUrl,
        discordUserId: profile.id
      }
    });

    await tx.calendar.create({
      data: {
        id: createPrefixedId('cal'),
        userId: user.id,
        name: 'Lịch mặc định',
        description: 'Lịch cá nhân mặc định',
        color: '#3b82f6',
        isDefault: true,
        isVisible: true
      }
    });

    return user;
  });

  const token = signAccessToken({ id: newUser.id, email: newUser.email });
  return {
    token,
    user: toSafeUser(newUser)
  };
}

export async function linkDiscordUserId(
  userId: string,
  rawDiscordUserId: string
): Promise<SafeUser> {
  const discordUserId = typeof rawDiscordUserId === 'string' ? rawDiscordUserId.trim() : '';

  if (!DISCORD_SNOWFLAKE_REGEX.test(discordUserId)) {
    throw new AppError(400, 'Discord User ID phải gồm 17 đến 20 chữ số');
  }

  const currentUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!currentUser) {
    throw new AppError(401, 'Tài khoản không tồn tại');
  }

  const existingOwner = await prisma.user.findUnique({
    where: { discordUserId }
  });

  if (existingOwner && existingOwner.id !== userId) {
    throw new AppError(409, 'Discord User ID này đã được liên kết với tài khoản khác');
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      discordUserId,
      ...(currentUser.discordUserId !== discordUserId ? { discordDmChannelId: null } : {})
    }
  });

  return toSafeUser(updatedUser);
}

export async function unlinkDiscord(userId: string): Promise<SafeUser> {
  const currentUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!currentUser) {
    throw new AppError(401, 'Tài khoản không tồn tại');
  }

  if (!currentUser.passwordHash) {
    throw new AppError(400, 'Không thể hủy liên kết Discord khi tài khoản chưa có mật khẩu');
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      discordUserId: null,
      discordDmChannelId: null
    }
  });

  return toSafeUser(updatedUser);
}
