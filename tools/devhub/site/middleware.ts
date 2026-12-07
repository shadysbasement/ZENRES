// Password gate for the whole site, run by Vercel on every request before anything is served.
// Secrets live in Vercel environment variables, never in this code:
//   SITE_PASSWORD     the password teammates type
//   SESSION_SECRET    signs the "logged in" cookie
//   DOWNLOAD_SECRET   shared with the hub; signs short-lived download links
import { next } from '@vercel/functions';

export const config = { matcher: '/:path*' };

const HUB = 'https://139-84-168-113.sslip.io';
const FILE = 'ZENRES-Development-Hub.AppImage';
const COOKIE = 'zdh_session';
const SESSION_DAYS = 30;

const enc = new TextEncoder();
async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Constant-time-ish comparison: compare HMACs of both values.
async function same(secret: string, a: string, b: string) {
  const [x, y] = await Promise.all([hmac(secret, `cmp:${a}`), hmac(secret, `cmp:${b}`)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
function cookieValue(req: Request, name: string) {
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}
async function validSession(req: Request, secret: string) {
  const [exp, sig] = cookieValue(req, COOKIE).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return same(secret, sig, await hmac(secret, `session:${exp}`));
}
async function signedDownload(secret: string, minutes: number) {
  const exp = Math.floor(Date.now() / 1000) + minutes * 60;
  return `${HUB}/download/${FILE}?exp=${exp}&sig=${await hmac(secret, `${FILE}:${exp}`)}`;
}
const PRIVATE = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' };

export default async function middleware(req: Request) {
  const url = new URL(req.url);
  const { SITE_PASSWORD, SESSION_SECRET, DOWNLOAD_SECRET } = process.env;
  if (!SITE_PASSWORD || !SESSION_SECRET) {
    return new Response('This site is not configured yet.', { status: 503, headers: PRIVATE });
  }

  if (url.pathname === '/__login' && req.method === 'POST') {
    const form = await req.formData().catch(() => null);
    const given = String(form?.get('password') ?? '');
    if (await same(SESSION_SECRET, given, SITE_PASSWORD)) {
      const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
      const cookie = `${COOKIE}=${exp}.${await hmac(SESSION_SECRET, `session:${exp}`)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
      return new Response(null, { status: 303, headers: { ...PRIVATE, location: '/', 'set-cookie': cookie } });
    }
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return new Response(null, { status: 303, headers: { ...PRIVATE, location: '/?denied=1' } });
  }
  if (url.pathname === '/__logout') {
    return new Response(null, { status: 303, headers: { ...PRIVATE, location: '/', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });
  }

  if (!(await validSession(req, SESSION_SECRET))) {
    return new Response(loginPage(url.searchParams.has('denied')), { status: 401, headers: { ...PRIVATE, 'content-type': 'text/html; charset=utf-8' } });
  }

  // Signed in from here on.
  if (url.pathname === '/__download') {
    if (!DOWNLOAD_SECRET) return new Response('Downloads are not configured yet.', { status: 503, headers: PRIVATE });
    return new Response(null, { status: 302, headers: { ...PRIVATE, location: await signedDownload(DOWNLOAD_SECRET, 15) } });
  }
  if (url.pathname === '/__install') {
    if (!DOWNLOAD_SECRET) return Response.json({ error: 'not configured' }, { status: 503, headers: PRIVATE });
    const link = await signedDownload(DOWNLOAD_SECRET, 60);
    const cmd = `curl -L -o ${FILE} "${link}" && chmod +x ${FILE} && ./${FILE}`;
    return Response.json({ link, cmd, expiresInMinutes: 60 }, { headers: PRIVATE });
  }
  return next({ headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' } });
}

const MARK = `<svg viewBox="-2 -2 104 104" width="44" height="44" aria-hidden="true"><g stroke-width="5" stroke-linejoin="round"><polygon points="2.5,2.5 76,2.5 2.5,76" fill="#F5F5F6" stroke="#F5F5F6"/><polygon points="97.5,24 97.5,97.5 24,97.5" fill="#8A8F98" stroke="#8A8F98"/></g><rect x="41" y="41" width="18" height="18" rx="2" transform="rotate(45 50 50)" fill="#9BBDF1"/></svg>`;

function loginPage(denied: boolean) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>ZENRES Development Hub</title>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(MARK.replace('width="44" height="44" ', ''))}">
<style>
  *{box-sizing:border-box} html,body{height:100%;margin:0}
  body{background:radial-gradient(1200px 600px at 50% -10%,#1b2433 0%,#07070a 60%);color:#e7e7ea;font:15px/1.5 ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px}
  .card{width:100%;max-width:380px;border:1px solid rgba(255,255,255,.1);background:rgba(17,17,17,.75);backdrop-filter:blur(12px);border-radius:20px;padding:32px;box-shadow:0 30px 80px -30px rgba(0,0,0,.8)}
  .brand{display:flex;align-items:center;gap:14px;margin-bottom:22px}
  .word{letter-spacing:.16em;font-weight:600;font-size:18px;color:#f5f5f6}
  .tag{display:inline-block;margin-top:4px;font-size:10px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#9bbdf1;border:1px solid rgba(155,189,241,.4);border-radius:4px;padding:0 6px}
  h1{font-size:20px;margin:0 0 6px;color:#fff;font-weight:600} p{margin:0 0 20px;color:#a1a1aa;font-size:14px}
  label{display:block;font-size:13px;color:#a1a1aa;margin-bottom:6px}
  input{width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:#0c0c0e;color:#fff;font-size:15px;outline:none}
  input:focus{border-color:#9bbdf1;box-shadow:0 0 0 3px rgba(155,189,241,.2)}
  button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:999px;background:#f5f5f6;color:#0c0c0e;font-weight:600;font-size:15px;cursor:pointer}
  button:hover{background:#dcdce0}
  .err{margin:0 0 14px;padding:10px 12px;border-radius:10px;background:rgba(229,72,77,.12);border:1px solid rgba(229,72,77,.35);color:#f3b1b3;font-size:13px}
  .foot{margin-top:18px;font-size:12px;color:#71717a;text-align:center}
</style></head><body>
<main class="card">
  <div class="brand">${MARK}<div><div class="word">ZENRES</div><span class="tag">Development Hub</span></div></div>
  <h1>Team access only</h1>
  <p>Enter the team password to download the app and read the setup guide.</p>
  ${denied ? '<div class="err" role="alert">That password is not right. Try again.</div>' : ''}
  <form method="post" action="/__login">
    <label for="pw">Password</label>
    <input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
    <button type="submit">Continue</button>
  </form>
  <div class="foot">Don't have it? Ask Sufyan.</div>
</main></body></html>`;
}
