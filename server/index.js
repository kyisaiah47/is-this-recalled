import * as Sentry from '@sentry/cloudflare';
import { TillBase } from './till.js';

const BASE = '/hackathons/is-this-recalled';
const options = (env) => ({
  dsn: env.SENTRY_DSN, tracesSampleRate: 1, environment: env.STAGE || 'live', release: `recall-agent@${env.AGENT_VERSION}`, sendDefaultPii: false,
});
export const Till = Sentry.instrumentDurableObjectWithSentry(options, TillBase);

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const SAFE = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(self), microphone=(), geolocation=()',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob: https://www.cpsc.gov; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
};

// Not wrapped in Sentry on purpose: page views would only bury the agent runs. Every check is traced inside the Durable Object.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === BASE) return Response.redirect(url.origin + BASE + '/', 301);
    if (!url.pathname.startsWith(BASE + '/')) return new Response('Not found', { status: 404 });
    const path = url.pathname.slice(BASE.length);
    if (path.startsWith('/api/')) {
      const till = env.TILL.get(env.TILL.idFromName('till'));
      if (path === '/api/status' && request.method === 'GET') return till.fetch('https://till/status');
      if (path === '/api/check' && request.method === 'POST') {
        if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({ error: 'This page can only be used from its own site.' }, 403);
        if (+(request.headers.get('content-length') || 0) > 4_500_000) return json({ error: 'That photo is too large.' }, 413);
        return till.fetch('https://till/check', { method: 'POST', body: request.body, headers: { 'content-type': 'application/json', 'x-visitor': request.headers.get('cf-connecting-ip') || 'local' } });
      }
      return json({ error: 'Not found.' }, 404);
    }
    const r = await env.ASSETS.fetch(new Request(url.origin + (path || '/'), request));
    const out = new Response(r.body, r);
    for (const [k, v] of Object.entries(SAFE)) out.headers.set(k, v);
    return out;
  },
};
