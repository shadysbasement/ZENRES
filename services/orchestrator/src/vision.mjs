const AREA_HINTS = [
  { area: 'services', agent: 'sufiyan', keywords: /\b(api|auth|login|otp|pgp|token|postgres|sql|go|backend|500|database|worker|ocr)\b/i },
  { area: 'web-app', agent: 'arpana', keywords: /\b(dashboard|twin|3d|three|chart|table|cbam|freight|qr|sidebar|modal|tooltip|ui|css|layout)\b/i },
  { area: 'web-public', agent: 'juned', keywords: /\b(landing|home|pricing|footer|header|hero|preloader|public|seo|mobile|button|vercel)\b/i }
];

const BUG_SIGNAL = /\b(bug|error|fail|failed|failing|crash|crashed|broken|fix|issue|wrong|overlap|broken|500|404|exception|glitch|stuck|not working)\b/i;

function extractJsonObject(raw) {
  if (!raw) return null;
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

/**
 * Heuristic fallback triage when no multimodal API key is configured.
 */
export function heuristicAnalyzeBug({ text = '', media = null, defaultAgent = 'juned', explicitAgent = null }) {
  const hasMedia = Boolean(media?.buffer?.length);
  const isBugOrTask = hasMedia || BUG_SIGNAL.test(text);

  let area = 'general';
  let recommendedAgent = explicitAgent || defaultAgent;
  for (const hint of AREA_HINTS) {
    if (hint.keywords.test(text)) {
      area = hint.area;
      if (!explicitAgent) recommendedAgent = hint.agent;
      break;
    }
  }

  const firstLine = text.trim().split('\n')[0] || (media?.mimeType?.startsWith('video/') ? 'Video bug report' : 'Screenshot bug report');
  return {
    isBugOrTask,
    title: firstLine.slice(0, 80),
    severity: /\b(crash|500|broken|auth|blocker|down)\b/i.test(text) ? 'high' : 'medium',
    area,
    summary: text.trim() || 'Visual bug submitted via WhatsApp media.',
    suspectedCause: hasMedia
      ? 'Attached screenshot/video provided; configure GEMINI_API_KEY or OPENAI_API_KEY for automatic visual inspection.'
      : 'Reported via WhatsApp text.',
    suggestedFix: `Inspect ${area === 'general' ? 'affected module' : area} and add regression test coverage.`,
    recommendedAgent
  };
}

function buildAnalysisPrompt({ text, mediaType, defaultAgent }) {
  return [
    'You are the triage lead for the ZENRES monorepo (apps/web-public, apps/web-app, services/auth-api, services/core-api, services/intel-worker).',
    'Team routing defaults: juned -> web-public/deployment, sufiyan -> services/backend/auth, arpana -> web-app/UI/3D twin.',
    `Default fallback agent: ${defaultAgent}.`,
    `WhatsApp message text: ${text || '(none)'}`,
    `Attached media type: ${mediaType || 'none'}`,
    'Respond ONLY with valid JSON matching:',
    '{"isBugOrTask":boolean,"title":string,"severity":"high"|"medium"|"low","area":"web-public"|"web-app"|"services"|"general","summary":string,"suspectedCause":string,"suggestedFix":string,"recommendedAgent":"juned"|"sufiyan"|"arpana"}'
  ].join('\n');
}

async function analyzeWithGemini({ text, media, config, fetchImpl }) {
  const parts = [{ text: buildAnalysisPrompt({ text, mediaType: media?.mimeType, defaultAgent: config.autoTriage.defaultAgent }) }];
  if (media?.buffer?.length && media?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: media.mimeType,
        data: media.buffer.toString('base64')
      }
    });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.vision.geminiModel}:generateContent?key=${encodeURIComponent(config.vision.geminiApiKey)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
    })
  });
  if (!res.ok) {
    throw new Error(`Gemini vision API failed (${res.status})`);
  }
  const json = await res.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  return extractJsonObject(rawText);
}

async function analyzeWithOpenAI({ text, media, config, fetchImpl }) {
  const userContent = [
    { type: 'text', text: buildAnalysisPrompt({ text, mediaType: media?.mimeType, defaultAgent: config.autoTriage.defaultAgent }) }
  ];
  if (media?.buffer?.length && media?.mimeType?.startsWith('image/')) {
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${media.mimeType};base64,${media.buffer.toString('base64')}` }
    });
  }

  const res = await fetchImpl(`${config.vision.openaiBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.vision.openaiApiKey}`
    },
    body: JSON.stringify({
      model: config.vision.openaiModel,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: userContent }]
    })
  });
  if (!res.ok) {
    throw new Error(`OpenAI vision API failed (${res.status})`);
  }
  const json = await res.json();
  const rawText = json?.choices?.[0]?.message?.content ?? '';
  return extractJsonObject(rawText);
}

/**
 * Analyze an incoming WhatsApp bug report (text + optional image or video) using Gemini/OpenAI or heuristic fallback.
 */
export async function analyzeBugReport({
  text = '',
  media = null,
  explicitAgent = null,
  config,
  fetchImpl = fetch,
  logger = console
}) {
  const fallback = heuristicAnalyzeBug({
    text,
    media,
    defaultAgent: config.autoTriage.defaultAgent,
    explicitAgent
  });

  if (!fallback.isBugOrTask && !explicitAgent) {
    return fallback;
  }

  const provider = config.vision.provider;
  if (provider === 'none') return fallback;

  try {
    const parsed =
      provider === 'gemini'
        ? await analyzeWithGemini({ text, media, config, fetchImpl })
        : await analyzeWithOpenAI({ text, media, config, fetchImpl });

    if (!parsed || typeof parsed !== 'object') return fallback;

    const agent = ['juned', 'sufiyan', 'arpana'].includes(parsed.recommendedAgent)
      ? parsed.recommendedAgent
      : fallback.recommendedAgent;

    return {
      isBugOrTask: parsed.isBugOrTask !== false,
      title: String(parsed.title || fallback.title).slice(0, 80),
      severity: ['high', 'medium', 'low'].includes(parsed.severity) ? parsed.severity : fallback.severity,
      area: ['web-public', 'web-app', 'services', 'general'].includes(parsed.area) ? parsed.area : fallback.area,
      summary: String(parsed.summary || fallback.summary),
      suspectedCause: String(parsed.suspectedCause || fallback.suspectedCause),
      suggestedFix: String(parsed.suggestedFix || fallback.suggestedFix),
      recommendedAgent: explicitAgent || agent
    };
  } catch (err) {
    logger.warn?.(`Vision triage fallback used: ${err.message}`);
    return fallback;
  }
}
