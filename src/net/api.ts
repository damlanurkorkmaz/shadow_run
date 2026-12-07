import type { Profile } from './protocol';

export const SERVER = 'https://shadowrun.omergocmen.com';
export const WS_URL = 'wss://shadowrun.omergocmen.com/v1/ws';
export const inviteLink = (code: string) => `${SERVER}/oda/${code}`;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const call = async <T,>(method: string, path: string, body?: unknown, token?: string): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(SERVER + path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.', 0);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // empty or non-JSON body
  }
  if (!res.ok) {
    const msg = (data as { error?: unknown } | null)?.error;
    throw new ApiError(typeof msg === 'string' ? msg : 'Bir şeyler ters gitti.', res.status);
  }
  return data as T;
};

export const createAccount = (name: string, kacakChar: string, golgeChar: string) =>
  call<{ token: string; profile: Profile }>('POST', '/v1/hesap', { name, kacakChar, golgeChar });

export const fetchMe = (token: string) => call<{ profile: Profile }>('GET', '/v1/ben', undefined, token);

export const updateMe = (token: string, patch: Partial<Pick<Profile, 'name' | 'kacakChar' | 'golgeChar'>>) =>
  call<{ profile: Profile }>('PATCH', '/v1/ben', patch, token);

export const deleteMe = (token: string) => call<{ deleted: boolean }>('DELETE', '/v1/ben', undefined, token);

export const reportOffline = (token: string, points: number) =>
  call<{ profile: Profile }>('POST', '/v1/ben/isik', { points }, token);
