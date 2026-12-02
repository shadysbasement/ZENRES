import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';

function unwrapMessageContent(msg) {
  let content = msg?.message;
  if (content?.ephemeralMessage?.message) content = content.ephemeralMessage.message;
  if (content?.viewOnceMessage?.message) content = content.viewOnceMessage.message;
  if (content?.viewOnceMessageV2?.message) content = content.viewOnceMessageV2.message;
  return content ?? null;
}

function extractMessageDetails(msg) {
  const m = unwrapMessageContent(msg);
  if (!m) return { text: '', mentionedJids: [], mediaNode: null, mimeType: '' };

  const text =
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    '';

  const mentionedJids =
    m.extendedTextMessage?.contextInfo?.mentionedJid ||
    m.imageMessage?.contextInfo?.mentionedJid ||
    m.videoMessage?.contextInfo?.mentionedJid ||
    [];

  if (m.imageMessage) {
    return {
      text,
      mentionedJids,
      mediaNode: m.imageMessage,
      mimeType: m.imageMessage.mimetype || 'image/jpeg'
    };
  }
  if (m.videoMessage) {
    return {
      text,
      mentionedJids,
      mediaNode: m.videoMessage,
      mimeType: m.videoMessage.mimetype || 'video/mp4'
    };
  }
  return { text, mentionedJids, mediaNode: null, mimeType: '' };
}

/**
 * Create a WhatsApp transport (real Baileys group link or local console dry-run).
 */
export async function createWhatsAppClient({ mode, authDir, onGroupMessage, logger = console }) {
  if (mode === 'console') {
    return {
      async sendMessage(jid, text) {
        logger.log(`\n[WhatsApp -> ${jid || 'dry-run-group'}]\n${text}\n`);
      },
      async close() {}
    };
  }

  let sock = null;
  let closed = false;

  async function connect() {
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      printQRInTerminal: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
      if (qr) {
        logger.log('\nScan this QR code in WhatsApp (Linked Devices -> Link a Device):');
        qrcode.generate(qr, { small: true });
      }
      if (connection === 'open') {
        logger.log('WhatsApp connected. Send BIND_GROUP inside your 3-person group.');
      }
      if (connection === 'close' && !closed) {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        if (shouldReconnect) {
          setTimeout(() => connect().catch((err) => logger.error('Reconnect error:', err)), 3000);
        } else {
          logger.error('WhatsApp logged out. Delete auth_info/ and scan QR again.');
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const msg of messages) {
        const jid = msg.key?.remoteJid ?? '';
        if (!jid.endsWith('@g.us')) continue;

        const { text, mentionedJids, mediaNode, mimeType } = extractMessageDetails(msg);
        if (!text && !mediaNode) continue;

        let media = null;
        if (mediaNode) {
          try {
            const buffer = await downloadMediaMessage(
              msg,
              'buffer',
              {},
              { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage }
            );
            if (Buffer.isBuffer(buffer) && buffer.length > 0) {
              media = { buffer, mimeType };
            }
          } catch (err) {
            logger.warn?.(`Failed to download WhatsApp media: ${err.message}`);
          }
        }

        const senderId = msg.key.participant || (msg.key.fromMe ? sock.user?.id : jid) || '';
        const senderName = msg.pushName || senderId.split('@')[0];
        try {
          await onGroupMessage({ text, media, mentionedJids, groupJid: jid, senderId, senderName });
        } catch (err) {
          logger.error('Command handler error:', err);
        }
      }
    });
  }

  await connect();

  return {
    async sendMessage(jid, text) {
      if (!sock || !jid) {
        logger.warn(`[WhatsApp skipped — no socket or group JID] ${text}`);
        return;
      }
      await sock.sendMessage(jid, { text });
    },
    async close() {
      closed = true;
      sock?.end?.(undefined);
    }
  };
}
