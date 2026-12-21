const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { secrets } from 'base44:runtime';

const encoder = new TextEncoder();
const JWT_TTL_SECONDS = 300;

function base64url(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64url(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function getAppId() {
  return Deno.env.get('BASE44_APP_ID') || secrets.get('BASE44_APP_ID') || '';
}

async function signingKey() {
  const secret = secrets.get('AGENT_EXECUTION_SECRET') || '';
  if (secret.length < 32) throw new Error('AGENT_EXECUTION_SECRET must contain at least 32 characters.');
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function createAgentJwt() {
  const appId = getAppId();
  if (!appId) throw new Error('BASE44_APP_ID is not configured for agent JWT audience validation.');

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = base64url(encoder.encode(JSON.stringify({
    iss: 'base44-agent-runtime',
    aud: appId,
    sub: 'autonomous-agent',
    scope: ['agent:execute'],
    iat: now,
    exp: now + JWT_TTL_SECONDS,
    jti: crypto.randomUUID(),
  })));
  const signingInput = encoder.encode(header + '.' + payload);
  const key = await signingKey();
  const signature = await crypto.subtle.sign('HMAC', key, signingInput);
  return header + '.' + payload + '.' + base64url(new Uint8Array(signature));
}

function isAgentJwtCandidate(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64url(parts[1])));
    return payload.iss === 'base44-agent-runtime';
  } catch {
    return false;
  }
}

async function verifyAgentJwt(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [headerPart, payloadPart, signaturePart] = parts;
    const header = JSON.parse(new TextDecoder().decode(decodeBase64url(headerPart)));
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64url(payloadPart)));
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return false;

    const key = await signingKey();
    const validSignature = await crypto.subtle.verify(
      'HMAC',
      key,
      decodeBase64url(signaturePart),
      encoder.encode(headerPart + '.' + payloadPart),
    );
    if (!validSignature) return false;

    const appId = getAppId();
    const now = Math.floor(Date.now() / 1000);
    if (payload.iss !== 'base44-agent-runtime' || payload.aud !== appId || payload.sub !== 'autonomous-agent') return false;
    if (!Array.isArray(payload.scope) || !payload.scope.includes('agent:execute')) return false;
    if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.exp)) return false;
    if (payload.iat > now + 30 || payload.exp <= now || payload.exp - payload.iat > JWT_TTL_SECONDS) return false;
    if (typeof payload.jti !== 'string' || payload.jti.length < 16) return false;
    return true;
  } catch {
    return false;
  }
}

export async function authorizeAgentOrAdmin(base44: any, req: Request) {
  const authorization = req.headers.get('Authorization') || '';
  const bearer = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (bearer && isAgentJwtCandidate(bearer)) {
    return await verifyAgentJwt(bearer)
      ? { ok: true, mode: 'agent', user: null }
      : { ok: false, status: 401, user: null };
  }

  const user = await db.auth.me().catch((error: any) =>
    error.status === 401 ? null : Promise.reject(error)
  );
  if (!user) return { ok: false, status: 401, user: null };
  if (user.role !== 'admin') return { ok: false, status: 403, user };
  return { ok: true, mode: 'admin', user };
}

export async function invokeAgentFunction(req: Request, functionName: string, payload: Record<string, unknown>) {
  const appUrl = req.headers.get('X-Base44-App-Url') || '';
  if (!appUrl) throw new Error('Base44 app URL context is unavailable for internal agent execution');

  const token = await createAgentJwt();
  const origin = new URL(appUrl).origin;
  const response = await fetch(origin + '/functions/' + encodeURIComponent(functionName), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + token,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(240000),
  });
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error: raw }; }
  if (!response.ok) {
    throw new Error(data?.error || 'Internal ' + functionName + ' failed (' + response.status + ')');
  }
  return data;
}
