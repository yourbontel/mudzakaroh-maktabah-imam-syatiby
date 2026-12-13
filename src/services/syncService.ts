import type {
  AdminManagedUser,
  BookKajianMarkers,
  BookmarkItem,
  CurrentUser,
  FlaggedQuestionItem,
  LeaderboardEntry,
  ScoreSummaryPayload,
  SubtopicAudioEntry
} from '../types/library';

export const DEFAULT_API_BASE_URL = 'https://elmumtaz.web-id.id/mudzakaroh-api/index.php';
export const DEFAULT_AUDIO_PROXY_URL = 'https://elmumtaz.web-id.id/mudzakaroh-api/audio-proxy.php';
export const AUDIO_CACHE_VERSION = 'v2_male_studio';

export interface CloudProgressPayload {
  completedUnits: string[];
  quizAnswers: Record<string, Record<number, number>>;
  bookmarks: Record<string, BookmarkItem>;
  flaggedQuestions: Record<string, FlaggedQuestionItem>;
  scoreSummary?: ScoreSummaryPayload;
  preferences?: Record<string, unknown>;
  clientUpdatedAt: number;
}

export interface CloudAccessConfig {
  updated_at?: string;
  locked_books: string[];
  locked_materials: string[];
  locked_quizzes: string[];
  kajian_markers?: Record<string, BookKajianMarkers>;
  subtopic_audios?: Record<string, SubtopicAudioEntry>;
}

export interface AuthResponse {
  ok: boolean;
  token?: string;
  user?: CurrentUser;
  progress?: CloudProgressPayload;
  accessConfig?: CloudAccessConfig;
  error?: string;
}

export function getApiBaseUrl(): string {
  const custom = import.meta.env.VITE_API_URL as string | undefined;
  if (custom && custom.trim()) {
    const trimmed = custom.trim();
    try {
      const u = new URL(trimmed, window.location.origin);
      if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        return trimmed;
      }
    } catch {
      // Fallback to default HTTPS API
    }
  }
  return DEFAULT_API_BASE_URL;
}

export function getAudioProxyBaseUrl(): string {
  const custom = import.meta.env.VITE_AUDIO_PROXY_URL as string | undefined;
  if (custom && custom.trim()) {
    const trimmed = custom.trim();
    try {
      const u = new URL(trimmed, window.location.origin);
      if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        return trimmed;
      }
    } catch {
      // Fallback to derived proxy URL
    }
  }
  const apiBase = getApiBaseUrl();
  if (/\/index\.php(?:$|\?)/i.test(apiBase)) {
    return apiBase.replace(/\/index\.php(?:\?.*)?$/i, '/audio-proxy.php');
  }
  return DEFAULT_AUDIO_PROXY_URL;
}

export function getAudioProxyManifestUrl(): string {
  const base = getAudioProxyBaseUrl();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}manifest=1&v=${encodeURIComponent(AUDIO_CACHE_VERSION)}`;
}

export function getAudioProxyPackUrl(packDriveFileId: string): string {
  const base = getAudioProxyBaseUrl();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}id=${encodeURIComponent(packDriveFileId)}&v=${encodeURIComponent(AUDIO_CACHE_VERSION)}`;
}

export function getAudioProxyTrackUrl(bookId: string, unitNumber: number, subtopicNumber1Based: number): string {
  const base = getAudioProxyBaseUrl();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}book=${encodeURIComponent(bookId)}&unit=${encodeURIComponent(
    String(unitNumber)
  )}&sub=${encodeURIComponent(String(subtopicNumber1Based))}&v=${encodeURIComponent(AUDIO_CACHE_VERSION)}`;
}

export function getAudioStreamUrl(driveFileId: string): string {
  const base = getApiBaseUrl();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}action=stream_audio&id=${encodeURIComponent(driveFileId)}`;
}

export function getPackAudioStreamUrl(bookId: string, unitNumber: number, subtopicNumber1Based: number): string {
  const base = getApiBaseUrl();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}action=stream_pack_audio&book=${encodeURIComponent(bookId)}&unit=${encodeURIComponent(
    String(unitNumber)
  )}&sub=${encodeURIComponent(String(subtopicNumber1Based))}&v=${encodeURIComponent(AUDIO_CACHE_VERSION)}`;
}

export function getAudioPackZipUrl(packDriveFileId: string): string {
  const base = getApiBaseUrl();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}action=audio_pack&id=${encodeURIComponent(packDriveFileId)}&v=${encodeURIComponent(
    AUDIO_CACHE_VERSION
  )}`;
}

export class ApiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function callApi<T>(
  action: string,
  options: {
    method?: 'GET' | 'POST';
    token?: string;
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const method = options.method ?? (options.body !== undefined ? 'POST' : 'GET');
  const base = getApiBaseUrl();
  const sep = base.includes('?') ? '&' : '?';
  const cacheBust = method === 'GET' ? `&_ts=${Date.now()}` : '';
  const url = `${base}${sep}action=${encodeURIComponent(action)}${cacheBust}`;

  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10000);

  try {
    const res = await fetch(url, {
      method,
      cache: 'no-store',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });

    const text = await res.text();
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ApiHttpError(res.status, `Respons server bukan JSON (HTTP ${res.status})`);
    }

    if (!res.ok || json.ok === false) {
      throw new ApiHttpError(res.status, String(json.error || `HTTP ${res.status}`));
    }
    return json as T;
  } finally {
    clearTimeout(timer);
  }
}

export const syncService = {
  async checkHealth(): Promise<boolean> {
    try {
      await callApi<{ ok: boolean }>('health', { method: 'GET', timeoutMs: 5000 });
      return true;
    } catch {
      return false;
    }
  },

  async login(username: string, password: string): Promise<AuthResponse> {
    return callApi<AuthResponse>('login', {
      method: 'POST',
      body: { username, password }
    });
  },

  async register(data: {
    name: string;
    username: string;
    classCode: string;
    password: string;
  }): Promise<AuthResponse> {
    return callApi<AuthResponse>('register', {
      method: 'POST',
      body: data
    });
  },

  async adminLogin(pin: string, existingToken?: string): Promise<AuthResponse> {
    return callApi<AuthResponse>('admin_login', {
      method: 'POST',
      token: existingToken || undefined,
      body: { pin }
    });
  },

  async adminDemote(token: string): Promise<AuthResponse> {
    return callApi<AuthResponse>('admin_demote', {
      method: 'POST',
      token,
      body: {}
    });
  },

  async logout(token: string): Promise<void> {
    if (!token) return;
    try {
      await callApi('logout', { method: 'POST', token, body: {} });
    } catch {
      // Ignore network failure on logout
    }
  },

  async getState(token: string): Promise<AuthResponse> {
    return callApi<AuthResponse>('get_state', { method: 'GET', token });
  },

  async saveProgress(token: string, payload: CloudProgressPayload): Promise<{ ok: boolean; saved_at?: string }> {
    return callApi<{ ok: boolean; saved_at?: string }>('save_progress', {
      method: 'POST',
      token,
      body: payload
    });
  },

  async getAccessConfig(): Promise<CloudAccessConfig> {
    const res = await callApi<{ ok: boolean; accessConfig: CloudAccessConfig }>('get_access_config', {
      method: 'GET',
      timeoutMs: 6000
    });
    return res.accessConfig;
  },

  async saveAccessConfig(token: string, cfg: CloudAccessConfig): Promise<CloudAccessConfig> {
    const res = await callApi<{ ok: boolean; accessConfig: CloudAccessConfig }>('save_access_config', {
      method: 'POST',
      token,
      body: cfg
    });
    return res.accessConfig;
  },

  async getLeaderboard(token: string): Promise<LeaderboardEntry[]> {
    const res = await callApi<{ ok: boolean; leaderboard: LeaderboardEntry[] }>('get_leaderboard', {
      method: 'GET',
      token,
      timeoutMs: 10000
    });
    return res.leaderboard || [];
  },

  async adminListUsers(token: string): Promise<AdminManagedUser[]> {
    const res = await callApi<{ ok: boolean; users: AdminManagedUser[] }>('admin_list_users', {
      method: 'GET',
      token,
      timeoutMs: 10000
    });
    return res.users || [];
  },

  async adminResetUserPassword(
    token: string,
    target: { userId?: number; username?: string },
    newPassword: string
  ): Promise<string> {
    const res = await callApi<{ ok: boolean; message?: string }>('admin_reset_user_password', {
      method: 'POST',
      token,
      body: { ...target, newPassword }
    });
    return res.message || 'Kata sandi pelajar berhasil direset.';
  },

  async changeAdminPin(token: string, currentPin: string, newPin: string): Promise<string> {
    const res = await callApi<{ ok: boolean; message?: string }>('change_admin_pin', {
      method: 'POST',
      token,
      body: { currentPin, newPin }
    });
    return res.message || 'PIN / kata sandi Super Admin berhasil diperbarui.';
  }
};
