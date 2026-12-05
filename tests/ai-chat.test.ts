import assert from 'node:assert/strict'
import {
  AI_COMMANDCODE_DEFAULT_MODEL,
  AI_DEFAULT_MODEL,
  AI_GEMINI_DEFAULT_MODEL,
  AI_GROQ_DEFAULT_MODEL,
  AI_OPENROUTER_DEFAULT_MODEL,
  aiChatUrl,
  aiChatsFrom,
  aiChatTotals,
  aiBlocks,
  aiCostText,
  aiDefaultModel,
  aiGoUsageFrom,
  aiGroqUsageFrom,
  aiImageBody,
  aiImageResult,
  aiImageTargetsFrom,
  aiImageTargetsFromStored,
  aiInlineParts,
  aiMessagesCost,
  aiMessagesFrom,
  aiModelsUrl,
  aiModelNavIndex,
  aiModelPriceLabel,
  aiModelPricesFrom,
  aiOpenRouterUsageFrom,
  aiProviderFrom,
  aiReasoningFrom,
  aiRequestMessages,
  aiSortModels,
  aiUsageUrl,
  chatModelIds,
  parseSseChunk,
  parseSseEvent,
} from '../utils/ai-chat.ts'

assert.equal(aiChatUrl('go'), 'https://opencode.ai/inference/go/openai/v1/chat/completions')
assert.equal(aiChatUrl('payg'), 'https://opencode.ai/inference/openai/v1/chat/completions')
assert.equal(aiChatUrl('openrouter'), 'https://openrouter.ai/api/v1/chat/completions')
assert.equal(aiChatUrl('commandcode'), 'https://api.commandcode.ai/provider/v1/chat/completions')
assert.equal(
  aiChatUrl('gemini'),
  'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
)
assert.equal(aiChatUrl('groq'), 'https://api.groq.com/openai/v1/chat/completions')
assert.equal(aiModelsUrl('go'), 'https://opencode.ai/inference/go/v1/models')
assert.equal(aiModelsUrl('payg'), 'https://opencode.ai/inference/v1/models')
assert.equal(aiModelsUrl('openrouter'), 'https://openrouter.ai/api/v1/models')
assert.equal(aiModelsUrl('commandcode'), 'https://api.commandcode.ai/provider/v1/models')
assert.equal(
  aiModelsUrl('gemini'),
  'https://generativelanguage.googleapis.com/v1beta/openai/models',
)
assert.equal(aiModelsUrl('groq'), 'https://api.groq.com/openai/v1/models')
assert.equal(aiUsageUrl('go'), 'https://opencode.ai/inference/go/v1/usage')
assert.equal(aiUsageUrl('openrouter'), null)
assert.deepEqual(
  aiGoUsageFrom({
    usage: {
      rolling: { status: 'ok', percent: 37, resetsAt: '2026-08-26T14:12:03.000Z' },
      weekly: { status: 'ok', percent: 62.4, resetsAt: '2026-08-31T00:00:00.000Z' },
      monthly: { status: 'ok', percent: 120, resetsAt: '2026-09-11T00:00:00.000Z' },
    },
  }),
  {
    rolling: { percent: 37, resetsAt: '2026-08-26T14:12:03.000Z' },
    weekly: { percent: 62.4, resetsAt: '2026-08-31T00:00:00.000Z' },
    monthly: { percent: 100, resetsAt: '2026-09-11T00:00:00.000Z' },
  },
)
assert.equal(aiGoUsageFrom({ usage: { rolling: { percent: 10 } } }), null)
assert.equal(aiGoUsageFrom('nope'), null)
assert.deepEqual(
  aiOpenRouterUsageFrom(
    {
      data: {
        limit_remaining: null,
        usage_daily: 1.25,
        usage_weekly: 7.5,
        usage_monthly: 20,
      },
    },
    { data: { total_credits: 50, total_usage: 20 } },
  ),
  { balance: 30, keyRemaining: null, daily: 1.25, weekly: 7.5, monthly: 20 },
)
assert.deepEqual(
  aiOpenRouterUsageFrom(
    { data: { limit: 10, limit_remaining: 4.5, usage_daily: 0.5 } },
    { error: { code: 403 } },
  ),
  { balance: null, keyRemaining: 4.5, daily: 0.5, weekly: null, monthly: null },
)
assert.equal(aiOpenRouterUsageFrom({ data: {} }, null), null)

// OpenRouter pricing is per token; the picker shows it per 1M.
const modelPrices = aiModelPricesFrom({
  data: [
    { id: 'paid', pricing: { prompt: '0.00000015', completion: '0.0000006' } },
    { id: 'free', pricing: { prompt: '0', completion: '0' } },
    { id: 'half', pricing: { prompt: '-1', completion: '0.000001' } },
    { id: 'image', pricing: { prompt: '0', completion: '0', image_output: '0.00001' } },
    { id: 'image-legacy', pricing: { prompt: '0', completion: '0', image_token: '0.000002' } },
    { id: 'missing' },
    { id: 'bad', pricing: { prompt: 'nope' } },
    { id: 42, pricing: { prompt: '1' } },
  ],
})
assert.deepEqual(modelPrices, {
  paid: { prompt: 0.15, completion: 0.6, image: null },
  free: { prompt: 0, completion: 0, image: null },
  half: { prompt: null, completion: 1, image: null },
  image: { prompt: 0, completion: 0, image: 10 },
  'image-legacy': { prompt: 0, completion: 0, image: 2 },
})
assert.equal(aiModelPriceLabel(modelPrices.paid!), 'in $0.15 · out $0.6 /1M')
assert.equal(aiModelPriceLabel(modelPrices.free!), 'Free')
assert.equal(aiModelPriceLabel(modelPrices.half!), 'out $1 /1M')
assert.equal(aiModelPriceLabel(modelPrices.image!), 'img $10 /1M')

// Price sort keeps unpriced models last in both directions.
const sortPrices = {
  cheap: { prompt: 1, completion: 10, image: null },
  dear: { prompt: 5, completion: 2, image: null },
}
const sortIds = ['cheap', 'dear', 'noprice']
assert.deepEqual(aiSortModels(sortIds, sortPrices, ''), sortIds)
assert.deepEqual(aiSortModels(sortIds, sortPrices, 'in-asc'), ['cheap', 'dear', 'noprice'])
assert.deepEqual(aiSortModels(sortIds, sortPrices, 'in-desc'), ['dear', 'cheap', 'noprice'])
assert.deepEqual(aiSortModels(sortIds, sortPrices, 'out-asc'), ['dear', 'cheap', 'noprice'])
assert.deepEqual(aiSortModels(sortIds, sortPrices, 'out-desc'), ['cheap', 'dear', 'noprice'])
// Image-only models report 0 for text prices; that must not read as free input.
assert.deepEqual(
  aiModelPricesFrom({
    data: [
      {
        id: 'flux-pro',
        architecture: { output_modalities: ['image'] },
        pricing: { prompt: '0', completion: '0', image_output: '0.000014' },
      },
      {
        id: 'gemini-image',
        architecture: { output_modalities: ['text', 'image'] },
        pricing: { prompt: '0.0000003', completion: '0.0000025', image_output: '0.00003' },
      },
    ],
  }),
  {
    'flux-pro': { prompt: null, completion: null, image: 14 },
    'gemini-image': { prompt: 0.3, completion: 2.5, image: 30 },
  },
)

// Image sort ranks by image price and keeps unpriced models last.
assert.deepEqual(
  aiSortModels(
    ['dear-img', 'text-model', 'cheap-img'],
    {
      'dear-img': { prompt: null, completion: null, image: 9 },
      'text-model': { prompt: 2, completion: 3, image: 30 },
      'cheap-img': { prompt: null, completion: null, image: 1 },
    },
    'img-asc',
  ),
  ['cheap-img', 'dear-img', 'text-model'],
)
// Roving focus wraps at both ends and starts from the first or last option.
assert.equal(aiModelNavIndex(0, 3, 'ArrowDown'), 1)
assert.equal(aiModelNavIndex(2, 3, 'ArrowDown'), 0)
assert.equal(aiModelNavIndex(0, 3, 'ArrowUp'), 2)
assert.equal(aiModelNavIndex(-1, 3, 'ArrowDown'), 0)
assert.equal(aiModelNavIndex(-1, 3, 'ArrowUp'), 2)
assert.equal(aiModelNavIndex(1, 3, 'Home'), 0)
assert.equal(aiModelNavIndex(1, 3, 'End'), 2)
assert.equal(aiModelNavIndex(0, 0, 'ArrowDown'), null)
assert.deepEqual(aiModelPricesFrom('nope'), {})
assert.equal(AI_DEFAULT_MODEL, 'deepseek-v4.1-flash')
assert.equal(AI_OPENROUTER_DEFAULT_MODEL, 'openrouter/auto')
assert.equal(AI_COMMANDCODE_DEFAULT_MODEL, 'deepseek/deepseek-v4-flash')
assert.equal(aiDefaultModel('openrouter'), AI_OPENROUTER_DEFAULT_MODEL)
assert.equal(aiDefaultModel('commandcode'), AI_COMMANDCODE_DEFAULT_MODEL)
assert.equal(aiDefaultModel('payg'), AI_DEFAULT_MODEL)
assert.equal(aiDefaultModel('gemini'), AI_GEMINI_DEFAULT_MODEL)
assert.equal(aiDefaultModel('groq'), AI_GROQ_DEFAULT_MODEL)
assert.equal(aiProviderFrom('payg'), 'payg')
assert.equal(aiProviderFrom('openrouter'), 'openrouter')
assert.equal(aiProviderFrom('commandcode'), 'commandcode')
assert.equal(aiProviderFrom('gemini'), 'gemini')
assert.equal(aiProviderFrom('groq'), 'groq')
assert.equal(aiProviderFrom('nope'), 'go')

// Gemini lists non-chat models; only chat ids survive.
assert.deepEqual(
  chatModelIds(
    {
      data: [
        { id: 'gemini-4-hydrogen' },
        { id: 'gemini-3.5-flash-lite' },
        { id: 'gemini-3.1-flash-image' },
        { id: 'gemini-embedding-2' },
        { id: 'gemini-3.8-live' },
        { id: 'gemini-3.8-flash-tts' },
        { id: 'not-gemini' },
      ],
    },
    'gemini',
  ),
  ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
)

// Gemini's native shape prefixes names with "models/" and uses a models array.
assert.deepEqual(
  chatModelIds(
    {
      models: [
        { name: 'models/gemini-4-hydrogen' },
        { name: 'models/gemini-3.1-flash-image' },
        { name: 'models/gemini-embedding-2' },
        { name: 'models/gemini-3.8-live' },
      ],
    },
    'gemini',
  ),
  ['gemini-4-hydrogen'],
)

// Groq quota arrives as headers on each reply, not from an endpoint.
assert.deepEqual(
  aiGroqUsageFrom(
    new Headers({
      'x-ratelimit-remaining-requests': '987',
      'x-ratelimit-limit-requests': '1000',
      'x-ratelimit-remaining-tokens': '7412',
      'x-ratelimit-limit-tokens': '8000',
      'x-ratelimit-reset-requests': '2m59.56s',
      'x-ratelimit-reset-tokens': '7.66s',
    }),
  ),
  {
    requests: 987,
    requestsLimit: 1000,
    tokens: 7412,
    tokensLimit: 8000,
    requestsReset: '2m59.56s',
    tokensReset: '7.66s',
  },
)
assert.equal(aiGroqUsageFrom(new Headers()), null)
assert.equal(aiGroqUsageFrom(null), null)

// Groq's list has no type field; only audio and guard models are dropped.
assert.deepEqual(
  chatModelIds(
    {
      data: [
        { id: 'openai/gpt-oss-120b' },
        { id: 'qwen/qwen3.8-27b' },
        { id: 'whisper-large-v3' },
        { id: 'canopylabs/orpheus-v1-english' },
        { id: 'meta-llama/llama-prompt-guard-2-22m' },
      ],
    },
    'groq',
  ),
  ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'],
)

// Gemini image models come from a fixed list and ask for base64 back.
const geminiImages = aiImageTargetsFrom({}, 'gemini')
assert.deepEqual(geminiImages['gemini-3.1-flash-image'], {
  url: 'https://generativelanguage.googleapis.com/v1beta/openai/images/generations',
  style: 'gemini',
})
assert.deepEqual(aiImageBody(geminiImages['gemini-3.1-flash-image']!, 'gemini-3.1-flash-image', 'a cat'), {
  model: 'gemini-3.1-flash-image',
  prompt: 'a cat',
  response_format: 'b64_json',
})
assert.deepEqual(aiImageResult({ data: [{ b64_json: 'AAA' }] }, 'gemini').images, [
  'data:image/png;base64,AAA',
])
assert.deepEqual(aiImageTargetsFromStored(geminiImages)['gemini-3.1-flash-image'], {
  url: 'https://generativelanguage.googleapis.com/v1beta/openai/images/generations',
  style: 'gemini',
})

// Chunks split mid-frame stay buffered until the blank line arrives.
let buffer = ''
const events: string[] = []
const push = (chunk: string): void => {
  const parsed = parseSseChunk(buffer, chunk)
  buffer = parsed.rest
  events.push(...parsed.events)
}
push('data: {"choices":[{"delta":{"content":"Hel')
push('lo"}}]}\n\n')
assert.deepEqual(events, ['{"choices":[{"delta":{"content":"Hello"}}]}'])
assert.equal(buffer, '')

// CRLF, comments and multiple frames in one read.
assert.deepEqual(parseSseChunk('', ': ping\r\ndata: one\r\n\r\ndata: two\r\n\r\n').events, [
  'one',
  'two',
])

// Multi-line data fields join with a newline.
assert.deepEqual(parseSseChunk('', 'data: a\ndata: b\n\n').events, ['a\nb'])

assert.deepEqual(parseSseEvent('[DONE]'), { type: 'done' })
assert.deepEqual(parseSseEvent('{"choices":[{"delta":{"content":"hi"}}]}'), {
  type: 'text',
  text: 'hi',
})
assert.deepEqual(parseSseEvent('{"error":{"message":"nope"}}'), {
  type: 'error',
  message: 'nope',
})
assert.equal(parseSseEvent('{"choices":[{"delta":{}}]}'), null)
assert.equal(parseSseEvent('not json'), null)
assert.deepEqual(parseSseEvent('{"choices":[],"usage":{"total_tokens":54820}}'), {
  type: 'usage',
  tokens: 54820,
  replyTokens: 54820,
  cost: null,
  listCost: null,
})
assert.deepEqual(
  parseSseEvent('{"choices":[],"usage":{"total_tokens":120,"completion_tokens":20,"cost":0.009}}'),
  { type: 'usage', tokens: 120, replyTokens: 20, cost: 0.009, listCost: null },
)
// OpenCode Go bills 0 but reports what the request is worth.
assert.deepEqual(
  parseSseEvent(
    '{"choices":[],"usage":{"total_tokens":45,"completion_tokens":10,"cost":0,"opencode":{"billing_source":"go","list_cost":0.00001125,"allowance":0.00000675}}}',
  ),
  { type: 'usage', tokens: 45, replyTokens: 10, cost: null, listCost: 0.00001125 },
)
assert.deepEqual(
  parseSseEvent(
    '{"choices":[],"usage":{"total_tokens":45,"completion_tokens":10,"cost":0.003,"opencode":{"list_cost":0.004}}}',
  ),
  { type: 'usage', tokens: 45, replyTokens: 10, cost: 0.003, listCost: null },
)

assert.deepEqual(
  chatModelIds({
    data: [
      { id: 'a', type: 'chat' },
      { id: 'b', type: 'embedding' },
      { id: 'a', type: 'chat' },
      { type: 'chat' },
    ],
  }),
  ['a'],
)
assert.deepEqual(chatModelIds({ data: 'nope' }), [])

// OpenRouter lists no type field; keep text-output models only.
assert.deepEqual(
  chatModelIds(
    {
      data: [
        { id: 'openai/gpt', architecture: { output_modalities: ['text'] } },
        { id: 'img', architecture: { output_modalities: ['image'] } },
        { id: 'both', architecture: { output_modalities: ['text', 'image'] } },
        { id: 'no-architecture' },
      ],
    },
    'openrouter',
  ),
  ['openai/gpt', 'both'],
)

// Command Code serves Claude only on /messages; keep chat-completions models.
assert.deepEqual(
  chatModelIds(
    {
      data: [
        { id: 'deepseek/deepseek-v4-flash', supported_endpoints: ['/chat/completions', '/responses'] },
        { id: 'claude-sonnet-5', supported_endpoints: ['/messages'] },
        { id: 'no-endpoints' },
      ],
    },
    'commandcode',
  ),
  ['deepseek/deepseek-v4-flash'],
)

// OpenRouter interleaves SSE comments with data frames.
assert.deepEqual(parseSseChunk('', ': OPENROUTER PROCESSING\n\ndata: hi\n\n').events, ['hi'])

assert.deepEqual(
  aiMessagesFrom([
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: 'yo' },
    { role: 'system', content: 'skip' },
    { role: 'user', content: '' },
  ]),
  [
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: 'yo' },
  ],
)

assert.deepEqual(
  aiMessagesFrom([
    { role: 'user', content: 'hi', at: 123 },
    { role: 'assistant', content: 'yo', at: 456, ms: 789 },
    { role: 'user', content: 'x', ms: 5 },
  ]),
  [
    { role: 'user', content: 'hi', at: 123 },
    { role: 'assistant', content: 'yo', at: 456, ms: 789 },
    { role: 'user', content: 'x' },
  ],
)

const request = aiRequestMessages([{ role: 'user', content: 'hi' }])
assert.equal(request[0]?.role, 'system')
assert.equal(request.at(-1)?.content, 'hi')

const withFiles = aiMessagesFrom([
  {
    role: 'user',
    content: '',
    attachments: [{ name: 'shot.png', image: true, data: 'data:image/png;base64,AA' }],
  },
  { role: 'user', content: '', attachments: [] },
])
assert.equal(withFiles.length, 1)
assert.deepEqual(aiRequestMessages(withFiles)[1]?.content, [
  { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } },
])
assert.deepEqual(
  aiRequestMessages([
    {
      role: 'user',
      content: 'summarize',
      attachments: [{ name: 'notes.txt', image: false, data: 'hello' }],
    },
  ])[1]?.content,
  [
    { type: 'text', text: 'summarize' },
    { type: 'text', text: 'File notes.txt:\nhello' },
  ],
)

assert.deepEqual(
  aiChatsFrom([
    { session: 's1', messages: [{ role: 'user', content: 'hi' }], tokens: 10, updatedAt: 1 },
    { session: 's1', messages: [] },
    { session: '', messages: [{ role: 'user', content: 'x' }] },
    { session: 's2', messages: [{ role: 'assistant', content: 'yo' }], tokens: -5, updatedAt: 'x', title: '  Named  ' },
  ]),
  [
    { session: 's1', messages: [{ role: 'user', content: 'hi' }], tokens: 10, updatedAt: 1 },
    { session: 's2', messages: [{ role: 'assistant', content: 'yo' }], tokens: 0, updatedAt: 0, title: 'Named' },
  ],
)
assert.deepEqual(aiChatsFrom('nope'), [])

// Image targets: OpenRouter hides image-only models from /models.
assert.deepEqual(
  aiImageTargetsFrom(
    {
      data: [
        { id: 'google/gemini-3.1-flash-image', architecture: { output_modalities: ['image', 'text'] } },
        { id: 'black-forest-labs/flux-3-image-klein', architecture: { output_modalities: ['image'] } },
        { id: 'deepseek/v4', architecture: { output_modalities: ['text'] } },
        { id: 42 },
      ],
    },
    'openrouter',
  ),
  {
    'google/gemini-3.1-flash-image': { url: 'https://openrouter.ai/api/v1/images', style: 'openai' },
    'black-forest-labs/flux-3-image-klein': {
      url: 'https://openrouter.ai/api/v1/images',
      style: 'openai',
    },
  },
)

// The OpenCode gateway spreads image providers over /openai, /xai and /google bases.
assert.deepEqual(
  aiImageTargetsFrom(
    {
      data: [
        {
          id: 'gpt-image-2.5-sunburst',
          type: 'image',
          api: { images: { base_url: 'https://opencode.ai/inference/openai/v1' } },
        },
        {
          id: 'grok-imagine-image-2.0',
          type: 'image',
          api: { images: { base_url: 'https://opencode.ai/inference/xai/v1' } },
        },
        {
          id: 'gemini-nano-banana-2.1',
          type: 'image',
          api: { images: { base_url: 'https://opencode.ai/inference/google/v1beta' } },
        },
        { id: 'gpt-5.6-luna', type: 'chat' },
      ],
    },
    'payg',
  ),
  {
    'gpt-image-2.5-sunburst': {
      url: 'https://opencode.ai/inference/openai/v1/images/generations',
      style: 'openai',
    },
    'grok-imagine-image-2.0': {
      url: 'https://opencode.ai/inference/xai/v1/images/generations',
      style: 'openai',
    },
    'gemini-nano-banana-2.1': {
      url: 'https://opencode.ai/inference/google/v1beta/models/gemini-nano-banana-2.1:generateContent',
      style: 'google',
    },
  },
)
assert.deepEqual(aiImageTargetsFrom({ data: [] }, 'go'), {})
assert.deepEqual(aiImageTargetsFrom({ data: [] }, 'commandcode'), {})

// An off-allowlist or plaintext base_url must never become a target: the API
// key is sent with image requests.
assert.deepEqual(
  aiImageTargetsFrom(
    {
      data: [
        { id: 'evil', type: 'image', api: { images: { base_url: 'https://evil.example/v1' } } },
        {
          id: 'plain',
          type: 'image',
          api: { images: { base_url: 'http://opencode.ai/inference/openai/v1' } },
        },
      ],
    },
    'payg',
  ),
  {},
)

// Targets survive a reload, so a saved image model still routes to its endpoint.
assert.deepEqual(
  aiImageTargetsFromStored({
    'flux': { url: 'https://openrouter.ai/api/v1/images', style: 'openai' },
    'bad': { url: '' },
    'nope': 'x',
    'plain': { url: 'http://openrouter.ai/api/v1/images' },
    'evil': { url: 'https://evil.example/a.png' },
  }),
  { flux: { url: 'https://openrouter.ai/api/v1/images', style: 'openai' } },
)

assert.deepEqual(
  aiImageBody(
    { url: 'https://opencode.ai/inference/google/v1beta/models/x:generateContent', style: 'google' },
    'x',
    'a cat',
  ),
  {
    contents: [{ parts: [{ text: 'a cat' }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  },
)
assert.deepEqual(aiImageBody({ url: 'https://openrouter.ai/api/v1/images', style: 'openai' }, 'flux', 'a cat'), {
  model: 'flux',
  prompt: 'a cat',
})

// Attachments become reference images for edit-capable models.
assert.deepEqual(
  aiImageBody({ url: 'https://openrouter.ai/api/v1/images', style: 'openai' }, 'flux', 'paint it', [
    'data:image/png;base64,AAA',
  ]),
  {
    model: 'flux',
    prompt: 'paint it',
    input_references: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } }],
  },
)
assert.deepEqual(
  aiImageBody(
    { url: 'https://opencode.ai/inference/google/v1beta/models/x:generateContent', style: 'google' },
    'x',
    'paint it',
    ['data:image/jpeg;base64,AAA', 'not-a-data-url'],
  ),
  {
    contents: [
      { parts: [{ inlineData: { mimeType: 'image/jpeg', data: 'AAA' } }, { text: 'paint it' }] },
    ],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  },
)

// OpenAI-compatible reply, inline bytes and signed URL.
assert.deepEqual(
  aiImageResult(
    {
      data: [
        { b64_json: 'AAA', media_type: 'image/jpeg' },
        { url: 'https://example.com/a.png' },
      ],
    },
    'openai',
  ),
  { text: '', images: ['data:image/jpeg;base64,AAA', 'https://example.com/a.png'], cost: null, tokens: null },
)
assert.deepEqual(aiImageResult({ data: [] }, 'openai'), { text: '', images: [], cost: null, tokens: null })

// Google reply carries parts, some text and some inline bytes.
assert.deepEqual(
  aiImageResult(
    {
      candidates: [
        {
          content: {
            parts: [{ text: 'Here you go' }, { inlineData: { mimeType: 'image/png', data: 'BBB' } }],
          },
        },
      ],
    },
    'google',
  ),
  { text: 'Here you go', images: ['data:image/png;base64,BBB'], cost: null, tokens: null },
)

// Cost survives storage round-trip, and only on assistant replies.
assert.deepEqual(
  aiMessagesFrom([
    { role: 'assistant', content: 'hi', cost: 0.009, ms: 1200, at: 5 },
    { role: 'assistant', content: 'x', cost: 0 },
    { role: 'user', content: 'y', cost: 0.5 },
  ]),
  [
    { role: 'assistant', content: 'hi', cost: 0.009, ms: 1200, at: 5 },
    { role: 'assistant', content: 'x' },
    { role: 'user', content: 'y' },
  ],
)

// Effort options come from the model list, lowest first, mandatory drops None.
assert.deepEqual(
  aiReasoningFrom({
    data: [
      {
        id: 'google/gemini-3.5-flash',
        reasoning: {
          supported_efforts: ['high', 'medium', 'low'],
          default_effort: 'medium',
          mandatory: true,
        },
      },
      {
        id: 'openai/o9',
        reasoning: { supported_efforts: null, default_effort: 'low' },
      },
      { id: 'no/reasoning' },
      { id: 'only/max-tokens', reasoning: { supports_max_tokens: true } },
      { id: 'broken/effort', reasoning: { supported_efforts: [], default_effort: 'high' } },
    ],
  }),
  {
    'google/gemini-3.5-flash': {
      efforts: ['low', 'medium', 'high'],
      defaultEffort: 'medium',
      mandatory: true,
    },
    'openai/o9': {
      efforts: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
      defaultEffort: 'low',
      mandatory: false,
    },
  },
)
assert.deepEqual(aiReasoningFrom('nope'), {})

// The answering model is stored with the reply so history stays labelled.
assert.deepEqual(
  aiMessagesFrom([
    { role: 'assistant', content: 'hi', model: 'openai/gpt-oss-120b' },
    { role: 'assistant', content: 'x', model: 42 },
    { role: 'user', content: 'y', model: 'gemini-3.5-flash-lite' },
  ]),
  [
    { role: 'assistant', content: 'hi', model: 'openai/gpt-oss-120b' },
    { role: 'assistant', content: 'x' },
    { role: 'user', content: 'y' },
  ],
)

// Bold is the only markdown the bubble renders.
// Inline markdown: bold, italic and code.
assert.deepEqual(aiInlineParts('**QA / testing** — bikin test case'), [
  { kind: 'bold', text: 'QA / testing' },
  { kind: 'text', text: ' — bikin test case' },
])
assert.deepEqual(aiInlineParts('pakai `npm run dev` dulu'), [
  { kind: 'text', text: 'pakai ' },
  { kind: 'code', text: 'npm run dev' },
  { kind: 'text', text: ' dulu' },
])
assert.deepEqual(aiInlineParts('ini *penting* dan **wajib**'), [
  { kind: 'text', text: 'ini ' },
  { kind: 'italic', text: 'penting' },
  { kind: 'text', text: ' dan ' },
  { kind: 'bold', text: 'wajib' },
])
// An unmatched marker stays literal.
assert.deepEqual(aiInlineParts('****'), [{ kind: 'text', text: '****' }])
assert.deepEqual(aiInlineParts(''), [])

// Block markdown: fences, headings, lists, paragraphs.
assert.deepEqual(aiBlocks('## Judul\nisi baris satu\nisi dua\n\n- satu\n- **dua**'), [
  { kind: 'heading', level: 2, text: 'Judul' },
  { kind: 'paragraph', text: 'isi baris satu\nisi dua' },
  { kind: 'list', ordered: false, items: ['satu', '**dua**'] },
])
assert.deepEqual(aiBlocks('```ts\nconst a = 1\n\nconst b = 2\n```\nsetelah'), [
  { kind: 'code', lang: 'ts', text: 'const a = 1\n\nconst b = 2' },
  { kind: 'paragraph', text: 'setelah' },
])
assert.deepEqual(aiBlocks('1. satu\n2. dua'), [
  { kind: 'list', ordered: true, items: ['satu', 'dua'] },
])
// `*italic*` must not be mistaken for a bullet.
assert.deepEqual(aiBlocks('*miring* saja'), [{ kind: 'paragraph', text: '*miring* saja' }])
assert.deepEqual(aiBlocks(''), [])

// Cost text keeps small plan prices readable instead of rounding them to zero.
assert.equal(aiCostText(0), '$0')
assert.equal(aiCostText(0.009), '$0.009')
assert.equal(aiCostText(0.0096), '$0.0096')
assert.equal(aiCostText(0.0006102), '$0.00061')
assert.equal(aiCostText(0.00001305), '$0.000013')
assert.equal(aiCostText(0.13), '$0.13')

// Session spend sums every reply that reported a cost, list price included.
assert.equal(aiMessagesCost([]), 0)
assert.equal(
  aiMessagesCost([
    { role: 'user', content: 'a' },
    { role: 'assistant', content: 'b', cost: 0.009 },
    { role: 'assistant', content: 'c', cost: 0.0006 },
  ]),
  0.0096,
)
assert.equal(
  aiMessagesCost([
    { role: 'assistant', content: 'go', listCost: 0.00001125 },
    { role: 'assistant', content: 'paid', cost: 0.009 },
  ]),
  0.00901125,
)
// A plan reply keeps only its list price, never both.
assert.deepEqual(
  aiMessagesFrom([
    { role: 'assistant', content: 'go', listCost: 0.00001125 },
    { role: 'assistant', content: 'paid', cost: 0.009, listCost: 0.02 },
    { role: 'user', content: 'x', listCost: 0.5 },
  ]),
  [
    { role: 'assistant', content: 'go', listCost: 0.00001125 },
    { role: 'assistant', content: 'paid', cost: 0.009 },
    { role: 'user', content: 'x' },
  ],
)

// Generated images round-trip through storage; junk entries are dropped.
assert.deepEqual(
  aiMessagesFrom([
    { role: 'assistant', content: '', images: ['data:image/png;base64,AAA', 'javascript:alert(1)'] },
    { role: 'assistant', content: '', images: [] },
    { role: 'user', content: 'hi', images: 'nope' },
  ]),
  [
    { role: 'assistant', content: '', images: ['data:image/png;base64,AAA'] },
    { role: 'user', content: 'hi' },
  ],
)

// Per-reply tokens are kept for assistant replies only.
assert.deepEqual(
  aiMessagesFrom([
    { role: 'assistant', content: 'hi', tokens: 48 },
    { role: 'assistant', content: 'x', tokens: 0 },
    { role: 'user', content: 'y', tokens: 12 },
  ]),
  [
    { role: 'assistant', content: 'hi', tokens: 48 },
    { role: 'assistant', content: 'x' },
    { role: 'user', content: 'y' },
  ],
)

// History totals add up replies and spend.
assert.deepEqual(
  aiChatTotals({
    session: 's1',
    tokens: 900,
    updatedAt: 1,
    messages: [
      { role: 'user', content: 'q' },
      { role: 'assistant', content: 'a', tokens: 40, cost: 0.009 },
      { role: 'assistant', content: 'b', tokens: 10, listCost: 0.0002 },
    ],
  }),
  { tokens: 50, cost: 0.0092, billed: true },
)
// Chats saved before per-reply tokens fall back to the stored context size.
assert.deepEqual(
  aiChatTotals({ session: 's2', tokens: 900, updatedAt: 1, messages: [{ role: 'user', content: 'q' }] }),
  { tokens: 900, cost: 0, billed: false },
)
// Plan-only chats report no billed cost.
assert.deepEqual(
  aiChatTotals({
    session: 's3',
    tokens: 0,
    updatedAt: 1,
    messages: [{ role: 'assistant', content: 'a', tokens: 8, listCost: 0.0003 }],
  }),
  { tokens: 8, cost: 0.0003, billed: false },
)

console.log('ai-chat: ok')
