import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { handleWhatsAppCommand } from './commands.mjs';
import { loadConfig } from './config.mjs';
import { GiteaClient } from './gitea.mjs';
import { createWebhookServer } from './server.mjs';
import { OrchestratorState } from './state.mjs';
import { createWhatsAppClient } from './whatsapp/client.mjs';

const envPath = resolve('.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const config = loadConfig(process.env);
const state = new OrchestratorState(config.stateFile);
const gitea = new GiteaClient(config.gitea);

let whatsapp;
whatsapp = await createWhatsAppClient({
  mode: config.whatsapp.mode,
  authDir: config.whatsapp.authDir,
  onGroupMessage: ({ text, media, mentionedJids, groupJid, senderId, senderName }) =>
    handleWhatsAppCommand({
      text,
      media,
      mentionedJids,
      groupJid,
      senderId,
      senderName,
      config,
      state,
      gitea,
      sendMessage: (jid, message) => whatsapp.sendMessage(jid, message)
    })
});

const server = createWebhookServer({
  config,
  state,
  gitea,
  sendMessage: (jid, message) => whatsapp.sendMessage(jid, message)
});

server.listen(config.port, config.host, () => {
  console.log(
    `ZENRES Local Gitea Orchestrator listening on http://${config.host}:${config.port} (gitea=${config.gitea.baseUrl}, mode=${config.whatsapp.mode}, vision=${config.vision.provider}, quorum=${config.whatsapp.approvalQuorum})`
  );
});

const shutdown = async () => {
  server.close();
  await whatsapp.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
