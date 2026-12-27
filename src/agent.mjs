// The recall-checking agent. One loop, shared by the test runner (Node) and the live demo (Cloudflare Worker).
// `Sentry` is passed in so both runtimes use their own SDK.
import { VERSIONS } from './versions.mjs';
import { liveSearch, liveGet } from './live-api.mjs';

export const AGENT = 'recall-checker';
export const MODEL = 'claude-haiku-5-5';
const PRICE = { input: 0.10, output: 0.50, cacheRead: 0.01, cacheWrite: 0.125 }; // US$ per million, from Anthropic's price list
const LONG = 5; // a single call above 100,000 tokens costs five times as much
const J = JSON.stringify;
const clip = (s, n = 12000) => (s.length > n ? s.slice(0, n) + `… [${s.length - n} more characters]` : s);

export function costOf(u) {
  const times = u.fresh + u.cacheRead + u.cacheWrite > 100_000 ? LONG : 1;
  return times * (u.fresh * PRICE.input + u.cacheRead * PRICE.cacheRead + u.cacheWrite * PRICE.cacheWrite + u.output * PRICE.output) / 1e6;
}

// Photos never go to Sentry. The trace keeps a short stand-in instead.
const forTrace = (messages) => messages.map((m) => ({
  role: m.role,
  parts: (typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content).map((b) => {
    if (b.type === 'text') return { type: 'text', content: b.text };
    if (b.type === 'image') return { type: 'text', content: `[photo, ${Math.round(b.source.data.length * 0.75 / 1024)} KB, not stored]` };
    if (b.type === 'tool_use') return { type: 'tool_call', id: b.id, name: b.name, arguments: b.input };
    if (b.type === 'tool_result') return { type: 'tool_call_response', id: b.tool_use_id, result: clip(b.content, 3000) };
    return { type: b.type };
  }),
}));

/**
 * @param {{Sentry:any, apiKey:string, photos:{data:string,type:string}[], version?:string, caseId?:string,
 *   conversationId?:string, index?:any, onStep?:(s:any)=>void, fetchImpl?:typeof fetch}} o
 */
export async function checkRecall(o) {
  const { Sentry, photos, version = 'v1', caseId = 'visitor', onStep = () => {} } = o;
  const v = VERSIONS[version];
  const f = o.fetchImpl || fetch;
  const started = Date.now();
  const total = { fresh: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
  const steps = [];
  const step = (s) => { s.at = Date.now() - started; steps.push(s); onStep(s); };
  const ctx = { f, index: o.index, seen: new Map(), hits: 0, searches: 0, liveSearch, liveGet };

  return Sentry.startSpan({
    name: `invoke_agent ${AGENT}`, op: 'gen_ai.invoke_agent',
    attributes: {
      'gen_ai.operation.name': 'invoke_agent', 'gen_ai.provider.name': 'anthropic', 'gen_ai.agent.name': AGENT,
      'gen_ai.request.model': MODEL, 'recall.version': version, 'recall.case': caseId, 'recall.photos': photos.length,
      ...(o.conversationId ? { 'gen_ai.conversation.id': o.conversationId } : {}),
    },
  }, async (root) => {
    const traceId = root.spanContext().traceId;
    const messages = [{
      role: 'user',
      content: [
        ...photos.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } })),
        { type: 'text', text: 'Is this thing recalled?' },
      ],
    }];
    let answer = null, turns = 0, stop = '', cost = 0;

    while (!answer && turns < v.maxTurns) {
      turns++;
      const res = await chat({ Sentry, f, apiKey: o.apiKey, v, messages, turns, conversationId: o.conversationId });
      for (const k in total) total[k] += res.use[k];
      cost += costOf(res.use);
      stop = res.body.stop_reason;
      const said = res.body.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      step({ kind: 'model', turn: turns, ms: res.ms, input: res.use.fresh + res.use.cacheRead + res.use.cacheWrite, output: res.use.output, cost: costOf(res.use), text: said, stop, calls: res.body.content.filter((b) => b.type === 'tool_use').map((b) => b.name), span: res.span });
      messages.push({ role: 'assistant', content: res.body.content });
      const calls = res.body.content.filter((b) => b.type === 'tool_use');
      if (!calls.length) break;
      const results = await Promise.all(calls.map((c) => runTool({ Sentry, v, c, ctx, step, conversationId: o.conversationId })));
      answer = results.find((r) => r.answer)?.answer || null;
      messages.push({ role: 'user', content: results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.text, ...(r.error ? { is_error: true } : {}) })) });
    }

    const input = total.fresh + total.cacheRead + total.cacheWrite;
    const out = {
      traceId, version, caseId, turns, stop, steps, answer,
      verdict: answer?.verdict || 'NO_ANSWER', recallNumber: answer?.recall_number || null,
      searches: ctx.searches, hits: ctx.hits,
      tokens: { input, output: total.output, cached: total.cacheRead }, cost, ms: Date.now() - started,
    };
    root.setAttributes({
      'recall.verdict': out.verdict, 'recall.number': out.recallNumber || '', 'recall.searches': ctx.searches,
      'recall.records_found': ctx.hits, 'recall.turns': turns,
      'gen_ai.usage.input_tokens': input, 'gen_ai.usage.cache_read.input_tokens': total.cacheRead,
      'gen_ai.usage.output_tokens': total.output, 'gen_ai.usage.total_tokens': input + total.output,
      'gen_ai.response.model': MODEL, 'gen_ai.output.messages': J([{ role: 'assistant', parts: [{ type: 'text', content: J(answer) }] }]),
    });
    if (!answer) root.setStatus({ code: 2, message: 'internal_error' });
    return out;
  });
}

function chat({ Sentry, f, apiKey, v, messages, turns, conversationId }) {
  const request = { model: MODEL, max_tokens: v.maxTokens, system: v.system, tools: v.tools, messages, ...(v.request || {}) };
  return Sentry.startSpan({
    name: `chat ${MODEL}`, op: 'gen_ai.chat',
    attributes: {
      'gen_ai.operation.name': 'chat', 'gen_ai.provider.name': 'anthropic', 'gen_ai.agent.name': AGENT,
      'gen_ai.request.model': MODEL, 'gen_ai.request.max_tokens': v.maxTokens, 'recall.turn': turns,
      'gen_ai.system_instructions': typeof v.system === 'string' ? v.system : v.system.map((s) => s.text).join('\n'),
      'gen_ai.tool.definitions': J(v.tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.input_schema }))),
      'gen_ai.input.messages': J(forTrace(messages)),
      ...(conversationId ? { 'gen_ai.conversation.id': conversationId } : {}),
    },
  }, async (span) => {
    const t = Date.now();
    let r, body;
    for (let tries = 0; ; tries++) {
      r = await f('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, body: J(request),
      });
      if ((r.status === 429 || r.status >= 500) && tries < 3) { span.setAttribute('recall.model_retries', tries + 1); await new Promise((ok) => setTimeout(ok, 1500 * 2 ** tries)); continue; }
      body = await r.json();
      break;
    }
    if (!r.ok) { span.setStatus({ code: 2, message: 'internal_error' }); throw new Error(`Model error ${r.status}: ${body?.error?.message || 'unknown'}`); }
    const u = body.usage;
    const use = { fresh: u.input_tokens, cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, output: u.output_tokens };
    const input = use.fresh + use.cacheRead + use.cacheWrite; // Sentry wants the cached part counted inside the input total
    span.setAttributes({
      'gen_ai.response.model': body.model, 'gen_ai.response.id': body.id, 'gen_ai.response.finish_reasons': J([body.stop_reason]),
      'gen_ai.usage.input_tokens': input, 'gen_ai.usage.cache_read.input_tokens': use.cacheRead, 'gen_ai.usage.cache_creation.input_tokens': use.cacheWrite,
      'gen_ai.usage.output_tokens': use.output, 'gen_ai.usage.total_tokens': input + use.output,
      'gen_ai.output.messages': J(forTrace([{ role: 'assistant', content: body.content }])),
    });
    return { body, use, ms: Date.now() - t, span: span.spanContext().spanId };
  });
}

function runTool({ Sentry, v, c, ctx, step, conversationId }) {
  return Sentry.startSpan({
    name: `execute_tool ${c.name}`, op: 'gen_ai.execute_tool',
    attributes: {
      'gen_ai.operation.name': 'execute_tool', 'gen_ai.agent.name': AGENT, 'gen_ai.tool.name': c.name, 'gen_ai.tool.type': 'function',
      'gen_ai.tool.call.id': c.id, 'gen_ai.tool.call.arguments': J(c.input),
      ...(conversationId ? { 'gen_ai.conversation.id': conversationId } : {}),
    },
  }, async (span) => {
    const t = Date.now();
    try {
      const run = v.run[c.name];
      if (!run) throw new Error(`There is no tool called ${c.name}.`);
      const r = await run(c.input, ctx);
      span.setAttribute('gen_ai.tool.call.result', clip(r.text));
      if (r.attributes) span.setAttributes(r.attributes);
      step({ kind: 'tool', name: c.name, args: c.input, hits: r.hits, note: r.note, ms: Date.now() - t, chars: r.text.length, span: span.spanContext().spanId });
      return { id: c.id, ...r };
    } catch (e) {
      span.setStatus({ code: 2, message: 'internal_error' });
      span.setAttributes({ 'error.type': e.name || 'Error', 'gen_ai.tool.call.result': String(e.message) });
      step({ kind: 'tool', name: c.name, args: c.input, error: String(e.message), ms: Date.now() - t, span: span.spanContext().spanId });
      return { id: c.id, text: `Error: ${e.message}`, error: true };
    }
  });
}
