import { resolve } from 'node:path';

function parseList(raw) {
  return (raw ?? '')
    .split(',')
    .map((entry) => entry.trim().replace(/[^\d@a-zA-Z.:-]/g, ''))
    .filter(Boolean);
}

/**
 * Load orchestrator configuration from environment variables with safe defaults for local Gitea.
 * @param {NodeJS.ProcessEnv} [env=process.env]
 */
export function loadConfig(env = process.env) {
  const quorumRaw = Number.parseInt(env.APPROVAL_QUORUM ?? '1', 10);
  const approvalQuorum = Number.isFinite(quorumRaw) && quorumRaw >= 1 && quorumRaw <= 3 ? quorumRaw : 1;

  const geminiApiKey = env.GEMINI_API_KEY ?? '';
  const openaiApiKey = env.OPENAI_API_KEY ?? env.LLM_API_KEY ?? '';
  const requestedProvider = (env.VISION_PROVIDER ?? 'auto').toLowerCase();
  const visionProvider =
    requestedProvider === 'gemini' || requestedProvider === 'openai'
      ? requestedProvider
      : geminiApiKey
        ? 'gemini'
        : openaiApiKey
          ? 'openai'
          : 'none';

  return {
    port: Number.parseInt(env.PORT ?? '8787', 10) || 8787,
    host: env.HOST ?? '0.0.0.0',
    gitea: {
      token: env.GITEA_TOKEN ?? '',
      owner: env.GITEA_OWNER ?? 'team',
      repo: env.GITEA_REPO ?? 'ZENRES',
      baseUrl: (env.GITEA_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
      webhookSecret: env.GITEA_WEBHOOK_SECRET ?? ''
    },
    vercel: {
      webhookSecret: env.VERCEL_WEBHOOK_SECRET ?? ''
    },
    whatsapp: {
      mode: env.WHATSAPP_MODE === 'console' ? 'console' : 'baileys',
      groupJid: env.WHATSAPP_GROUP_JID ?? '',
      allowedApprovers: parseList(env.ALLOWED_APPROVERS),
      approvalQuorum,
      authDir: resolve(env.AUTH_DIR ?? './auth_info')
    },
    llm: {
      apiKey: openaiApiKey,
      baseUrl: (env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, ''),
      model: env.LLM_MODEL ?? 'gpt-4o-mini'
    },
    vision: {
      provider: visionProvider,
      geminiApiKey,
      geminiModel: env.GEMINI_MODEL ?? 'gemini-2.5-flash',
      openaiApiKey,
      openaiBaseUrl: (env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, ''),
      openaiModel: env.OPENAI_VISION_MODEL ?? env.LLM_MODEL ?? 'gpt-4o-mini'
    },
    autoTriage: {
      enabled: (env.AUTO_TRIAGE_BUGS ?? 'true').toLowerCase() !== 'false',
      defaultAgent: ['juned', 'sufiyan', 'arpana'].includes((env.DEFAULT_BUG_AGENT ?? '').toLowerCase())
        ? env.DEFAULT_BUG_AGENT.toLowerCase()
        : 'juned',
      mediaDir: resolve(env.MEDIA_DIR ?? './data/media'),
      workerSecret: env.AGENT_WORKER_SECRET ?? ''
    },
    stateFile: resolve(env.STATE_FILE ?? './data/state.json'),
    agentMap: {
      juned: {
        branchPrefix: 'agent/juned/',
        label: 'agent:juned',
        displayName: "Juned's agent",
        whatsappIds: parseList(env.JUNED_WHATSAPP),
        workerUrl: env.JUNED_WORKER_URL ?? ''
      },
      sufiyan: {
        branchPrefix: 'agent/sufiyan/',
        label: 'agent:sufiyan',
        displayName: "Sufiyan's agent",
        whatsappIds: parseList(env.SUFIYAN_WHATSAPP),
        workerUrl: env.SUFIYAN_WORKER_URL ?? ''
      },
      arpana: {
        branchPrefix: 'agent/arpana/',
        label: 'agent:arpana',
        displayName: "Arpana's agent",
        whatsappIds: parseList(env.ARPANA_WHATSAPP),
        workerUrl: env.ARPANA_WORKER_URL ?? ''
      }
    }
  };
}

/**
 * Determine which of the 3 team agents owns a branch name.
 */
export function resolveOwnerAgent(branchName, agentMap) {
  if (!branchName) return 'external';
  for (const [owner, meta] of Object.entries(agentMap)) {
    if (branchName.startsWith(meta.branchPrefix)) return owner;
  }
  return 'external';
}

/**
 * Resolve an explicitly mentioned agent from text (@sufiyan) or WhatsApp native JID mentions.
 */
export function resolveMentionedAgent({ text = '', mentionedJids = [] }, agentMap) {
  const textMatch = text.match(/@(juned|sufiyan|arpana)\b/i);
  if (textMatch) return textMatch[1].toLowerCase();

  for (const jid of mentionedJids ?? []) {
    const digits = String(jid).replace(/\D/g, '');
    for (const [owner, meta] of Object.entries(agentMap)) {
      const matched = (meta.whatsappIds ?? []).some((id) => {
        if (id === jid) return true;
        const idDigits = id.replace(/\D/g, '');
        return Boolean(idDigits && digits && (digits.endsWith(idDigits) || idDigits.endsWith(digits)));
      });
      if (matched) return owner;
    }
  }
  return null;
}
