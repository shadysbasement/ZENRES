const STATIC_RULES = [
  {
    id: 'merge-conflict',
    pattern: /^\+(<{7}|={7}|>{7})/m,
    message: 'Unresolved Git merge conflict marker'
  },
  {
    id: 'debugger-statement',
    pattern: /^\+.*\bdebugger\s*;?/m,
    message: 'Leftover debugger statement'
  },
  {
    id: 'secret-leak',
    pattern: /^\+.*(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA|EC|OPENSSH|PGP) PRIVATE KEY-----)/m,
    message: 'Possible hardcoded credential or private key'
  }
];

/**
 * Inspect changed PR file patches for deterministic bugs/hazards.
 * @param {Array<{ filename: string, status?: string, additions?: number, deletions?: number, patch?: string }>} files
 */
export function scanFilesForIssues(files) {
  const issues = [];
  for (const file of files ?? []) {
    if (!file.patch) continue;
    for (const rule of STATIC_RULES) {
      if (rule.pattern.test(file.patch)) {
        issues.push(`${rule.message} in ${file.filename}`);
      }
    }
  }
  return issues;
}

/**
 * Summarize changed files concisely for WhatsApp messages.
 * @param {Array<{ filename: string, status?: string, additions?: number, deletions?: number }>} files
 */
export function summarizeChangedFiles(files) {
  if (!files?.length) return 'No file changes reported.';
  const top = files.slice(0, 8).map(
    (f) => `• ${f.filename} (+${f.additions ?? 0}/-${f.deletions ?? 0})`
  );
  if (files.length > 8) {
    top.push(`• ...and ${files.length - 8} more file(s)`);
  }
  return top.join('\n');
}

/**
 * Evaluate GitHub check runs and commit statuses (including Vercel checks).
 * @param {{ checkRuns?: Array<any>, statuses?: Array<any> }} checks
 */
export function evaluateChecks({ checkRuns = [], statuses = [] }) {
  const ciFailures = [];
  let pendingCount = 0;
  let vercelState = 'pending';
  let vercelPreviewUrl = '';
  let vercelError = '';

  for (const run of checkRuns) {
    const name = run.name ?? 'check';
    const isVercel = /vercel/i.test(name);
    if (run.status !== 'completed') {
      pendingCount += 1;
      continue;
    }
    if (run.conclusion === 'failure' || run.conclusion === 'timed_out' || run.conclusion === 'cancelled') {
      const msg = `${name}: ${run.conclusion}`;
      if (isVercel) {
        vercelState = 'error';
        vercelError = msg;
      } else {
        ciFailures.push(msg);
      }
    } else if (isVercel && run.conclusion === 'success') {
      vercelState = 'ready';
      if (run.details_url) vercelPreviewUrl = run.details_url;
    }
  }

  for (const st of statuses) {
    const ctx = st.context ?? 'status';
    const isVercel = /vercel/i.test(ctx);
    if (st.state === 'pending') {
      pendingCount += 1;
      continue;
    }
    if (st.state === 'failure' || st.state === 'error') {
      const msg = `${ctx}: ${st.description || st.state}`;
      if (isVercel) {
        vercelState = 'error';
        vercelError = msg;
      } else {
        ciFailures.push(msg);
      }
    } else if (isVercel && st.state === 'success') {
      vercelState = 'ready';
      if (st.target_url) vercelPreviewUrl = st.target_url;
    }
  }

  const ciStatus = ciFailures.length > 0 ? 'failure' : pendingCount > 0 ? 'pending' : 'success';
  return { ciStatus, ciFailures, vercelState, vercelPreviewUrl, vercelError };
}

/**
 * Optionally ask an OpenAI-compatible model for a short plain-English summary of changes and risks.
 */
export async function generateAiReviewSummary({ llm, title, filesSummary, caughtIssues }) {
  if (!llm?.apiKey) return '';
  try {
    const res = await fetch(`${llm.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${llm.apiKey}`
      },
      body: JSON.stringify({
        model: llm.model,
        temperature: 0.2,
        max_tokens: 180,
        messages: [
          {
            role: 'system',
            content: 'Summarize PR changes and any bugs in 2 short bullet lines for a WhatsApp approval message.'
          },
          {
            role: 'user',
            content: `PR: ${title}\nFiles:\n${filesSummary}\nCaught issues: ${caughtIssues.join('; ') || 'None'}`
          }
        ]
      })
    });
    if (!res.ok) return '';
    const json = await res.json();
    return json?.choices?.[0]?.message?.content?.trim() ?? '';
  } catch {
    return '';
  }
}

/**
 * Compute updated caughtIssues and resolvedIssues when evaluating a PR at a new or existing headSha.
 */
export function reconcileIssues({ previousCaught = [], previousResolved = [], currentIssues = [] }) {
  const nextCaught = [...new Set([...previousCaught, ...currentIssues])];
  const currentSet = new Set(currentIssues);
  const newlySolved = previousCaught.filter((issue) => !currentSet.has(issue));
  const nextResolved = [...new Set([...previousResolved, ...newlySolved])];
  return {
    caughtIssues: nextCaught,
    resolvedIssues: nextResolved,
    activeIssues: currentIssues
  };
}
