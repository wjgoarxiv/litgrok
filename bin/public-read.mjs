// C11: `litgrok public-read <url|query> [--json]` — SSRF-safe public reader with fetch verdicts.
// Built on lit-hijack's safe-fetch (https-only, pinned DNS, hop cap, byte cap, no cookies or credentials).
// Never presents a login wall, bot challenge, or error body as source content.

import { safeFetch } from '../.grok/skills/lit-hijack/scripts/lib/safe-fetch.mjs';

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 15_000;

const CHALLENGE_RE = /verify you are human|cloudflare turnstile|cf-browser-verification|attention required!?\s*\|\s*cloudflare|enable javascript and cookies to continue|hcaptcha|g-recaptcha|just a moment\.\.\./iu;
const LOGIN_FORM_RE = /<input[^>]+type\s*=\s*["']password["']/iu;
const LOGIN_TITLE_RE = /\b(?:sign in|log in|login|authenticate|sso)\b/iu;

function extractTitle(html) {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/iu.exec(html);
  return match ? match[1].replace(/\s+/gu, ' ').trim() : '';
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/giu, ' ')
    .replace(/<style[\s\S]*?<\/style>/giu, ' ')
    .replace(/<[^>]+>/gu, ' ')
    .replace(/&nbsp;/gu, ' ')
    .replace(/&amp;/gu, '&')
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function classifyResponse({ url, status, contentType, body }) {
  if (status === 401 || status === 403) {
    return { ok: false, status: 'auth-required', reason: `http-${status}`, message: `Access refused (HTTP ${status}); sign-in or authorization required.` };
  }
  if (status === 404 || status === 410) {
    return { ok: false, status: 'not-found', reason: `http-${status}`, message: `Resource not found (HTTP ${status}).` };
  }
  if (status === 429) {
    return { ok: false, status: 'rate-limited', reason: 'http-429', message: 'Rate limited by origin (HTTP 429).' };
  }
  if (status < 200 || status >= 300) {
    return { ok: false, status: 'fetch-error', reason: `http-${status}`, message: `Origin returned HTTP ${status}.` };
  }
  const text = String(body ?? '');
  if (!text.trim()) {
    return { ok: false, status: 'fetch-error', reason: 'empty-body', message: 'Origin returned an empty body.' };
  }
  if (CHALLENGE_RE.test(text)) {
    return { ok: false, status: 'blocked', reason: 'challenge-detected', message: 'Origin returned a bot challenge page.' };
  }
  const isHtml = /html/iu.test(contentType || '') || /<html\b/iu.test(text);
  const title = isHtml ? extractTitle(text) : '';
  if (isHtml && LOGIN_FORM_RE.test(text) && (LOGIN_TITLE_RE.test(title) || /\/login\b|\/signin\b/iu.test(url))) {
    return { ok: false, status: 'auth-required', reason: 'login-wall', message: 'Origin returned a login page.' };
  }
  const cleanText = isHtml ? htmlToText(text) : text.trim();
  if (!cleanText) {
    return { ok: false, status: 'fetch-error', reason: 'empty-text', message: 'No readable text extracted from response.' };
  }
  return { ok: true, status: 'strong', reason: 'ok', url, title, text: cleanText };
}

export async function runPublicRead(args, { stdout = process.stdout, stderr = process.stderr, fetchImpl, dnsImpl, requestImpl } = {}) {
  let json = false;
  const positional = [];
  for (const arg of args) {
    if (arg === '--json') json = true;
    else if (arg.startsWith('--')) {
      stderr.write('Usage: litgrok public-read <url|query> [--json]\n');
      return 64;
    } else positional.push(arg);
  }
  const input = positional.join(' ').trim();
  if (!input) {
    stderr.write('litgrok public-read requires a URL or query.\n');
    return 64;
  }
  let targetUrl;
  try {
    const parsed = new URL(input);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Only http(s) URLs are supported.');
    }
    targetUrl = parsed.href;
  } catch {
    const payload = { attempt: { input }, verdict: { ok: false, status: 'invalid-input', reason: 'not-a-url', message: 'Provide a full https:// URL.' } };
    if (json) stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    else stdout.write(`PUBLIC_READ_STOP: invalid-input not-a-url\n${payload.verdict.message}\n`);
    return 64;
  }

  let fetched;
  try {
    fetched = await safeFetch(targetUrl, {
      limit: MAX_BYTES,
      timeoutMs: TIMEOUT_MS,
      headers: { accept: 'text/html, text/plain, application/json;q=0.8' },
      fetchImpl,
      dnsImpl,
      requestImpl,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const httpMatch = /answered HTTP (\d{3})\b/u.exec(message);
    const verdict = httpMatch
      ? classifyResponse({ url: targetUrl, status: Number(httpMatch[1]), contentType: '', body: '' })
      : { ok: false, status: 'fetch-error', reason: 'network-or-policy', message };
    const payload = { attempt: { url: targetUrl, httpStatus: httpMatch ? Number(httpMatch[1]) : null }, verdict };
    if (json) stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    else stdout.write(`PUBLIC_READ_STOP: ${verdict.status} ${verdict.reason}\n${verdict.message}\n`);
    return 2;
  }

  const contentType = fetched.contentType ?? '';
  const bodyText = Buffer.from(fetched.buffer).toString('utf8');
  const resolvedUrl = fetched.finalUrl || targetUrl;
  const verdict = classifyResponse({ url: resolvedUrl, status: 200, contentType, body: bodyText });
  const payload = {
    attempt: { url: targetUrl, resolvedUrl, httpStatus: 200, contentType },
    verdict: verdict.ok
      ? { ok: true, status: verdict.status, title: verdict.title, text: verdict.text }
      : { ok: false, status: verdict.status, reason: verdict.reason, message: verdict.message },
  };
  if (json) {
    stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return verdict.ok ? 0 : 2;
  }
  if (!verdict.ok) {
    stdout.write(`PUBLIC_READ_STOP: ${verdict.status} ${verdict.reason}\n${verdict.message}\n`);
    return 2;
  }
  stdout.write(`PUBLIC_READ_PASS: ${verdict.url}\n`);
  if (verdict.title) stdout.write(`# ${verdict.title}\n`);
  stdout.write(`${verdict.text}\n`);
  return 0;
}
