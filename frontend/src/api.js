import { API_BASE } from './config.js';

const KEY = 'kairos.token';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let token = read();

export const hasToken = () => Boolean(token);
export function setToken(value) {
  token = value;
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch { /* private browsing: stay signed in until the tab closes */ }
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status; // 0 means the server could not be reached
  }
}

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(90000) // a sleeping free server can take a minute to wake
    });
  } catch {
    throw new ApiError(0, 'Kairos could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(res.ok ? 502 : res.status, data?.message || `The server answered with an error (${res.status}).`);
  return data;
}
