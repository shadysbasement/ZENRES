import { createServer } from 'node:http';
import { verifyGiteaSignature, verifyVercelSignature, verifyWorkerSignature } from './gitea.mjs';
import { handleGiteaEvent, handleVercelEvent } from './orchestrator.mjs';

const MAX_BODY_BYTES = 1024 * 1024;

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

/**
 * Create HTTP webhook server for local Gitea, Vercel, and Agent Worker progress events plus /healthz.
 */
export function createWebhookServer({ config, state, gitea, sendMessage, logger = console }) {
  return createServer(async (req, res) => {
    const path = (req.url ?? '/').split('?')[0];

    if (req.method === 'GET' && path === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        forge: 'gitea',
        giteaUrl: config.gitea.baseUrl,
        groupBound: Boolean(state.getGroupJid(config.whatsapp.groupJid)),
        openPrs: state.listOpenPrs().length
      });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    let rawBody;
    try {
      rawBody = await readRawBody(req);
    } catch {
      return sendJson(res, 413, { error: 'Payload too large' });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON body' });
    }

    if (path === '/webhooks/gitea') {
      const sig = req.headers['x-gitea-signature'];
      if (!verifyGiteaSignature(rawBody, typeof sig === 'string' ? sig : undefined, config.gitea.webhookSecret)) {
        return sendJson(res, 401, { error: 'Invalid Gitea webhook signature' });
      }
      const event = String(req.headers['x-gitea-event'] ?? '');
      sendJson(res, 202, { accepted: true, event });
      handleGiteaEvent({ event, payload, config, state, gitea, sendMessage }).catch((err) => {
        logger.error('Gitea webhook processing error:', err);
      });
      return;
    }

    if (path === '/webhooks/vercel') {
      const sig = req.headers['x-vercel-signature'];
      if (!verifyVercelSignature(rawBody, typeof sig === 'string' ? sig : undefined, config.vercel.webhookSecret)) {
        return sendJson(res, 401, { error: 'Invalid Vercel webhook signature' });
      }
      sendJson(res, 202, { accepted: true, type: payload?.type ?? '' });
      handleVercelEvent({ payload, config, state, gitea, sendMessage }).catch((err) => {
        logger.error('Vercel webhook processing error:', err);
      });
      return;
    }

    if (path === '/webhooks/worker-progress') {
      const sig = req.headers['x-orchestrator-signature'];
      if (!verifyWorkerSignature(rawBody, typeof sig === 'string' ? sig : undefined, config.autoTriage?.workerSecret)) {
        return sendJson(res, 401, { error: 'Invalid worker signature' });
      }
      const groupJid = state.getGroupJid(config.whatsapp.groupJid);
      if (groupJid && payload?.message) {
        sendMessage(groupJid, String(payload.message)).catch((err) => {
          logger.error('Failed to forward worker progress:', err);
        });
      }
      return sendJson(res, 202, { accepted: true });
    }

    return sendJson(res, 404, { error: 'Not found' });
  });
}
