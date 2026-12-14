import {
  AuthResponse,
  AuthUser,
  LoginPayload,
  RegisterPayload
} from '../types/auth';
import {
  API_BASE_URL,
  AUTH_UNAUTHORIZED_EVENT,
  clearStoredToken,
  getStoredToken
} from './calendarApi';

async function parseResponse<T>(response: Response, handleUnauthorized = false): Promise<T> {
  if (handleUnauthorized && response.status === 401) {
    clearStoredToken();
    window.dispatchEvent(new window.Event(AUTH_UNAUTHORIZED_EVENT));
  }

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorBody.error ?? `HTTP Error ${response.status}`);
  }

  return (await response.json()) as T;
}

function authHeaders(overrideToken?: string): Record<string, string> {
  const token = overrideToken ?? getStoredToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

export const authApi = {
  register: async (payload: RegisterPayload): Promise<AuthResponse> => {
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return parseResponse<AuthResponse>(response);
  },

  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return parseResponse<AuthResponse>(response);
  },

  getMe: async (overrideToken?: string): Promise<AuthUser> => {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      method: 'GET',
      headers: authHeaders(overrideToken)
    });
    const data = await parseResponse<{ user: AuthUser }>(response);
    return data.user;
  },

  linkDiscordUserId: async (discordUserId: string): Promise<AuthUser> => {
    const response = await fetch(`${API_BASE_URL}/auth/discord`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ discordUserId })
    });
    const data = await parseResponse<{ user: AuthUser }>(response, true);
    return data.user;
  },

  unlinkDiscord: async (): Promise<AuthUser> => {
    const response = await fetch(`${API_BASE_URL}/auth/discord`, {
      method: 'DELETE',
      headers: authHeaders()
    });
    const data = await parseResponse<{ user: AuthUser }>(response, true);
    return data.user;
  },

  sendTestDiscordDm: async (): Promise<{ message: string }> => {
    const response = await fetch(`${API_BASE_URL}/reminders/test`, {
      method: 'POST',
      headers: authHeaders()
    });
    return parseResponse<{ message: string }>(response, true);
  },

  getDiscordLoginUrl: (): string => `${API_BASE_URL}/auth/discord`
};
