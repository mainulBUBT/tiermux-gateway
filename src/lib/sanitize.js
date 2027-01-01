// Cross-model message sanitization and tool-call-safe context trimming.
//
// Coding agents replay rich OpenAI transcripts across turns. When a router
// fails over from one provider/model to another (e.g. a vision+tool model to a
// text-only or smaller-context model), raw transcripts frequently trigger 400s:
//   * `role: "developer"` rejected by non-OpenAI upstreams
//   * orphaned `role: "tool"` messages or unpaired `assistant.tool_calls`
//   * `image_url` / `input_image` parts sent to a text-only model
//   * `reasoning_content` / `thinking` / `signature` echoed to a strict upstream
//   * mid-conversation `system` messages rejected by strict chat templates
//   * prompt exceeding a fallback model's context window
//
// Both helpers return new arrays/objects and never mutate the caller's body.

export function msgChars(m) {
  if (!m) return 0;
  let n = 0;
  if (typeof m.content === 'string') n += m.content.length;
  else if (Array.isArray(m.content)) {
    for (const p of m.content) {
      if (typeof p === 'string') n += p.length;
      else if (p && typeof p.text === 'string') n += p.text.length;
      else n += 200; // conservative estimate for non-text parts
    }
  }
  if (Array.isArray(m.tool_calls)) n += JSON.stringify(m.tool_calls).length;
  return n + 20;
}

export function totalChars(messages) {
  let n = 0;
  for (const m of messages) n += msgChars(m);
  return n;
}

function flatContent(content) {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((p) => {
      if (typeof p === 'string') return p;
      if (!p || typeof p !== 'object') return '';
      if (p.type === 'text' || p.type === 'input_text') return p.text || '';
      if (p.type === 'image_url' || p.type === 'input_image') return '[image omitted]';
      return '';
    }).filter(Boolean).join('\n');
  }
  return typeof content.text === 'string' ? content.text : '';
}

function hasImagePart(content) {
  return Array.isArray(content) && content.some((p) => p && (p.type === 'image_url' || p.type === 'input_image'));
}

export function sanitizeMessagesForRoute(messages, caps = {}) {
  if (!Array.isArray(messages) || !messages.length) return messages;
  const allowVision = caps.vision !== false;
  const allowTools = caps.tools !== false;
  const mergeSystem = caps.mergeSystem !== false;

  const cleaned = [];
  for (const raw of messages) {
    if (!raw || typeof raw !== 'object') continue;
    const m = { ...raw };

    // Strip provider-specific reasoning artifacts that strict upstreams reject.
    delete m.reasoning_content;
    delete m.thinking;
    delete m.signature;

    // `developer` is OpenAI Responses / newer API wording for `system`.
    if (m.role === 'developer') m.role = 'system';

    // Downgrade tool history to plain text when falling back to a non-tool model.
    if (!allowTools) {
      if (m.role === 'tool') {
        const name = m.name ? ` (${m.name})` : '';
        cleaned.push({ role: 'user', content: `[Tool result${name}]: ${flatContent(m.content)}` });
        continue;
      }
      if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
        const txt = flatContent(m.content);
        const callSummary = m.tool_calls.map((tc) => {
          const fn = tc && tc.function ? tc.function.name : 'tool';
          return `[Called ${fn}]`;
        }).join(' ');
        delete m.tool_calls;
        m.content = [txt, callSummary].filter(Boolean).join('\n');
      }
    }

    // Replace image parts with a short placeholder for text-only models.
    if (!allowVision && hasImagePart(m.content)) {
      m.content = flatContent(m.content);
    }

    cleaned.push(m);
  }

  if (!mergeSystem) return cleaned;

  // Merge all leading system messages into one, and convert any mid-conversation
  // system message into a user update so strict chat templates accept it.
  const leadingSys = [];
  let i = 0;
  while (i < cleaned.length && cleaned[i].role === 'system') {
    const t = flatContent(cleaned[i].content).trim();
    if (t) leadingSys.push(t);
    i++;
  }
  const out = [];
  if (leadingSys.length) out.push({ role: 'system', content: leadingSys.join('\n\n') });
  for (; i < cleaned.length; i++) {
    const m = cleaned[i];
    if (m.role === 'system') {
      const t = flatContent(m.content).trim();
      if (t) out.push({ role: 'user', content: `[System update]: ${t}` });
    } else {
      out.push(m);
    }
  }
  return out;
}

// Groups [assistant(tool_calls) + matching role:"tool"] atomically, drops
// orphaned tool results, strips unmatched tool_calls, and trims the middle
// turns when total characters exceed `maxChars`.
export function trimMessagesSafely(messages, maxChars) {
  if (!Array.isArray(messages) || !messages.length) return messages;
  if (!maxChars || maxChars <= 0) return messages;

  // First repair tool-call pairing cleanly even if trimming isn't needed.
  const systemMsgs = [];
  const rest = [];
  for (const m of messages) {
    if (!m) continue;
    if (m.role === 'system' && rest.length === 0) systemMsgs.push(m);
    else rest.push(m);
  }

  const groups = [];
  for (let i = 0; i < rest.length; i++) {
    const m = rest[i];
    if (m.role === 'tool') {
      // Orphaned tool result with no preceding assistant(tool_calls): drop it.
      continue;
    }
    if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      const expectedIds = new Set(m.tool_calls.map((tc) => tc && tc.id).filter(Boolean));
      const toolResults = [];
      let j = i + 1;
      while (j < rest.length && rest[j].role === 'tool') {
        const tm = rest[j];
        if (!expectedIds.size || expectedIds.has(tm.tool_call_id)) {
          toolResults.push(tm);
        }
        j++;
      }
      if (!toolResults.length) {
        const patched = { ...m };
        delete patched.tool_calls;
        const txt = flatContent(patched.content);
        patched.content = txt || '[Tool call omitted]';
        groups.push([patched]);
      } else {
        groups.push([m, ...toolResults]);
      }
      i = j - 1;
      continue;
    }
    groups.push([m]);
  }

  const repaired = [...systemMsgs, ...groups.flat()];
  if (totalChars(repaired) <= maxChars) return repaired;

  // Cap leading system prompt if it alone eats >45% of the budget.
  let sysOut = systemMsgs.slice();
  const sysSize = totalChars(sysOut);
  if (sysSize > maxChars * 0.45 && sysOut.length) {
    const cap = Math.max(500, Math.floor(maxChars * 0.35));
    const joined = sysOut.map((m) => flatContent(m.content)).join('\n\n').slice(0, cap) + '\n...[system trimmed]';
    sysOut = [{ role: 'system', content: joined }];
  }

  const remaining = Math.max(1000, maxChars - totalChars(sysOut));
  if (!groups.length) return sysOut;

  // Always try to keep the very first user group if it fits within 70% budget.
  let firstGroup = null;
  let tailStart = 0;
  let used = 0;
  if (groups[0] && groups[0][0] && groups[0][0].role === 'user') {
    const g0Size = totalChars(groups[0]);
    if (g0Size <= remaining * 0.7) {
      firstGroup = groups[0];
      used += g0Size;
      tailStart = 1;
    }
  }

  // Pull newest groups from the tail until the budget is reached.
  const tail = [];
  for (let i = groups.length - 1; i >= tailStart; i--) {
    const g = groups[i];
    const gSize = totalChars(g);
    if (tail.length > 0 && used + gSize > remaining) break;
    tail.unshift(g);
    used += gSize;
  }

  const droppedCount = groups.length - tail.length - (firstGroup ? 1 : 0);
  const out = [...sysOut];
  if (firstGroup) out.push(...firstGroup);
  if (droppedCount > 0) {
    out.push({ role: 'user', content: '[Earlier conversation trimmed to fit model context window]' });
  }
  for (const g of tail) out.push(...g);
  return out;
}
