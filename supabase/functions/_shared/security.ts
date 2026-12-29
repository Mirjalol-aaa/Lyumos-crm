// Shared security helpers for LUMOS Supabase Edge Functions

const DEFAULT_ALLOWED_ORIGINS = [
  'https://mirjalol-aaa.github.io',
  'https://lyumos-crm.vercel.app',
  'https://lumosuz.vercel.app',
];

function parseExtraOrigins(): string[] {
  try {
    const raw = Deno.env.get('ALLOWED_ORIGINS') || '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function isAllowedOrigin(origin: string | null | undefined, extraOrigins: string[] = []): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowlist = new Set([...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins]);
  if (allowlist.has(normalized)) return true;

  try {
    const parsed = new URL(normalized);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin');
  const extra = parseExtraOrigins();
  const allowedOrigin = isAllowedOrigin(origin, extra)
    ? origin!.trim().replace(/\/+$/, '')
    : DEFAULT_ALLOWED_ORIGINS[0];

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function getTrustedClientIp(req: Request): string {
  // Prefer platform/edge-injected headers over client-modifiable X-Forwarded-For
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const fwd = req.headers.get('x-forwarded-for') || '';
  const parts = fwd
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 0) {
    return parts[parts.length - 1].slice(0, 64);
  }

  return 'unknown';
}

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bytesA = enc.encode(a);
  const bytesB = enc.encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

export class ClientError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ClientError';
    this.status = status;
  }
}

export function toSafeClientError(
  err: unknown,
  fallbackMessage: string
): { message: string; status: number } {
  if (err instanceof ClientError) {
    return { message: err.message, status: err.status };
  }
  console.error('[Edge Internal Error]', err);
  return { message: fallbackMessage, status: 500 };
}

export function isValidReturnUrl(rawUrl: string | null | undefined, req: Request): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const extra = parseExtraOrigins();
    const reqOrigin = req.headers.get('Origin');
    if (reqOrigin && isAllowedOrigin(reqOrigin, extra)) {
      extra.push(reqOrigin.trim().replace(/\/+$/, ''));
    }
    return isAllowedOrigin(parsed.origin, extra);
  } catch {
    return false;
  }
}
