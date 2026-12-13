// Runs on Vercel before the site is served. The site is public: there is no password.
// It does three small jobs:
//   1. Sends visitors on the old address (hub.zenres.in) to podspace-hub.vercel.app.
//   2. /__download  redirects to a short-lived signed link for the app on the hub.
//   3. /__install   returns a one-line install command with a signed link (valid one hour).
// Secret, set in Vercel environment variables (never in this code):
//   DOWNLOAD_SECRET   shared with the hub; signs the download links
import { next } from '@vercel/functions';

export const config = { matcher: '/:path*' };

const SITE_HOST = 'podspace-hub.vercel.app';
const OLD_HOSTS = new Set(['hub.zenres.in', 'www.hub.zenres.in']);
const HUB = 'https://139-84-168-113.sslip.io';
// The file name on the hub stays the same until a renamed build is published there.
const FILE = 'ZENRES-Development-Hub.AppImage';

const enc = new TextEncoder();
async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function signedDownload(secret: string, minutes: number) {
  const exp = Math.floor(Date.now() / 1000) + minutes * 60;
  return `${HUB}/download/${FILE}?exp=${exp}&sig=${await hmac(secret, `${FILE}:${exp}`)}`;
}
const NO_STORE = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };

export default async function middleware(req: Request) {
  const url = new URL(req.url);

  if (OLD_HOSTS.has(url.hostname)) {
    return Response.redirect(`https://${SITE_HOST}${url.pathname}${url.search}`, 308);
  }

  const { DOWNLOAD_SECRET } = process.env;
  if (url.pathname === '/__download') {
    if (!DOWNLOAD_SECRET) return new Response('Downloads are not configured yet.', { status: 503, headers: NO_STORE });
    return new Response(null, { status: 302, headers: { ...NO_STORE, location: await signedDownload(DOWNLOAD_SECRET, 15) } });
  }
  if (url.pathname === '/__install') {
    if (!DOWNLOAD_SECRET) return Response.json({ error: 'not configured' }, { status: 503, headers: NO_STORE });
    const link = await signedDownload(DOWNLOAD_SECRET, 60);
    const cmd = `curl -L -o ${FILE} "${link}" && chmod +x ${FILE} && ./${FILE}`;
    return Response.json({ link, cmd, expiresInMinutes: 60 }, { headers: NO_STORE });
  }
  // Old sign-in and sign-out links from the password era go home.
  if (url.pathname === '/__login' || url.pathname === '/__logout') {
    return new Response(null, { status: 303, headers: { location: '/' } });
  }
  return next();
}
