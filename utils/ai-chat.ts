export type AiProvider = 'go' | 'payg' | 'openrouter' | 'commandcode' | 'gemini' | 'groq'
export type AiRole = 'user' | 'assistant'
// image attachments hold a data URL; text attachments hold the file text.
export type AiAttachment = { name: string; image: boolean; data: string }
export type AiMessage = {
  role: AiRole
  content: string
  attachments?: AiAttachment[]
  // Generated images as data URLs; history keeps them out of the request.
  images?: string[]
  // Billed USD for this reply, when the provider reports it.
  cost?: number
  // List price for a reply covered by a plan (cost stays 0).
  listCost?: number
  // Tokens billed for this reply.
  tokens?: number
  // Model that answered; kept so old replies still say who wrote them.
  model?: string
  at?: number
  ms?: number
}
export type AiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
export type AiRequestMessage = { role: AiRole | 'system'; content: string | AiContentPart[] }
export type AiChat = {
  session: string
  messages: AiMessage[]
  tokens: number
  updatedAt: number
  title?: string
}

export type AiStreamEvent =
  | { type: 'text'; text: string }
  | {
      type: 'usage'
      tokens: number
      // Tokens the reply itself produced, separate from the prompt.
      replyTokens: number | null
      cost: number | null
      listCost: number | null
    }
  | { type: 'error'; message: string }
  | { type: 'done' }

export const AI_STORE_KEY = 'qa:ai-chat'
export const AI_PROVIDERS: readonly AiProvider[] = [
  'go',
  'payg',
  'openrouter',
  'commandcode',
  'gemini',
  'groq',
]
export const AI_GO_BASE = 'https://opencode.ai/inference/go'
export const AI_PAYG_BASE = 'https://opencode.ai/inference'
export const AI_OPENROUTER_BASE = 'https://openrouter.ai/api/v1'
export const AI_COMMANDCODE_BASE = 'https://api.commandcode.ai/provider/v1'
// Gemini's OpenAI-compatible layer, not the native generateContent host.
export const AI_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai'
export const AI_GROQ_BASE = 'https://api.groq.com/openai/v1'
export const AI_DEFAULT_MODEL = 'deepseek-v4.1-flash'
export const AI_OPENROUTER_DEFAULT_MODEL = 'openrouter/auto'
export const AI_COMMANDCODE_DEFAULT_MODEL = 'deepseek/deepseek-v4-flash'
export const AI_GEMINI_DEFAULT_MODEL = 'gemini-3.5-flash-lite'
export const AI_GROQ_DEFAULT_MODEL = 'openai/gpt-oss-120b'
export const AI_MAX_MESSAGES = 40
export const AI_MAX_CHATS = 20
export const AI_MAX_ATTACHMENTS = 3
export const AI_MAX_ATTACHMENT_BYTES = 1_000_000
export const AI_MAX_IMAGES = 4
export const AI_SYSTEM_PROMPT =
  "You are the AI assistant inside MEA Toolkit, a QA & Developer helper for Linkreator. Be concise and practical. Answer in the user's language."

export function aiProviderFrom(value: unknown): AiProvider {
  return AI_PROVIDERS.includes(value as AiProvider) ? (value as AiProvider) : 'go'
}

export function aiDefaultModel(provider: AiProvider): string {
  if (provider === 'openrouter') return AI_OPENROUTER_DEFAULT_MODEL
  if (provider === 'commandcode') return AI_COMMANDCODE_DEFAULT_MODEL
  if (provider === 'gemini') return AI_GEMINI_DEFAULT_MODEL
  if (provider === 'groq') return AI_GROQ_DEFAULT_MODEL
  return AI_DEFAULT_MODEL
}

export function aiBaseUrl(provider: AiProvider): string {
  if (provider === 'openrouter') return AI_OPENROUTER_BASE
  if (provider === 'commandcode') return AI_COMMANDCODE_BASE
  if (provider === 'gemini') return AI_GEMINI_BASE
  if (provider === 'groq') return AI_GROQ_BASE
  return provider === 'payg' ? AI_PAYG_BASE : AI_GO_BASE
}

// Only the OpenCode gateway nests OpenAI's schema under /openai/v1.
export function aiChatUrl(provider: AiProvider): string {
  if (provider === 'go' || provider === 'payg')
    return `${aiBaseUrl(provider)}/openai/v1/chat/completions`
  return `${aiBaseUrl(provider)}/chat/completions`
}

export function aiModelsUrl(provider: AiProvider): string {
  if (provider === 'go' || provider === 'payg') return `${aiBaseUrl(provider)}/v1/models`
  return `${aiBaseUrl(provider)}/models`
}

export type AiUsageWindow = { percent: number; resetsAt: string | null }
export type AiGoUsage = { rolling: AiUsageWindow; weekly: AiUsageWindow; monthly: AiUsageWindow }
export type AiOpenRouterUsage = {
  balance: number | null
  keyRemaining: number | null
  daily: number | null
  weekly: number | null
  monthly: number | null
}

export function aiUsageUrl(provider: AiProvider): string | null {
  // Undocumented Go console endpoint: percentages for the 5h/week/month windows.
  return provider === 'go' ? `${AI_GO_BASE}/v1/usage` : null
}

export function aiGoUsageFrom(payload: unknown): AiGoUsage | null {
  const usage = record(record(payload)?.usage)
  const window = (value: unknown): AiUsageWindow | null => {
    const item = record(value)
    if (!item || typeof item.percent !== 'number' || !Number.isFinite(item.percent)) return null
    return {
      percent: Math.min(100, Math.max(0, item.percent)),
      resetsAt: typeof item.resetsAt === 'string' ? item.resetsAt : null,
    }
  }
  const rolling = window(usage?.rolling)
  const weekly = window(usage?.weekly)
  const monthly = window(usage?.monthly)
  return rolling && weekly && monthly ? { rolling, weekly, monthly } : null
}

export type AiGroqUsage = {
  requests: number | null
  requestsLimit: number | null
  tokens: number | null
  tokensLimit: number | null
  requestsReset: string
  tokensReset: string
}

// Groq has no usage endpoint; the last response's headers are the only signal.
export function aiGroqUsageFrom(
  headers: { get(name: string): string | null } | null,
): AiGroqUsage | null {
  if (!headers) return null
  const num = (name: string): number | null => {
    const raw = headers.get(name)
    if (raw === null) return null
    const value = Number(raw)
    return Number.isFinite(value) ? value : null
  }
  const usage: AiGroqUsage = {
    requests: num('x-ratelimit-remaining-requests'),
    requestsLimit: num('x-ratelimit-limit-requests'),
    tokens: num('x-ratelimit-remaining-tokens'),
    tokensLimit: num('x-ratelimit-limit-tokens'),
    requestsReset: headers.get('x-ratelimit-reset-requests') ?? '',
    tokensReset: headers.get('x-ratelimit-reset-tokens') ?? '',
  }
  return usage.requests === null && usage.tokens === null ? null : usage
}

export function aiOpenRouterUsageFrom(
  keyPayload: unknown,
  creditsPayload: unknown,
): AiOpenRouterUsage | null {
  const key = record(record(keyPayload)?.data)
  const credits = record(record(creditsPayload)?.data)
  const amount = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) ? value : null
  const total = amount(credits?.total_credits)
  const used = amount(credits?.total_usage)
  const balance = total !== null && used !== null ? Math.max(0, total - used) : null
  const keyRemaining = amount(key?.limit_remaining)
  const daily = amount(key?.usage_daily)
  const weekly = amount(key?.usage_weekly)
  const monthly = amount(key?.usage_monthly)
  if (balance === null && keyRemaining === null && daily === null && weekly === null && monthly === null)
    return null
  return { balance, keyRemaining, daily, weekly, monthly }
}

export type AiImageStyle = 'openai' | 'google' | 'gemini'
// Where one model generates images. OpenRouter has a single images endpoint;
// the OpenCode gateway spreads providers over /openai, /xai and /google bases.
export type AiImageTarget = { url: string; style: AiImageStyle }

export function aiImageModelsUrl(provider: AiProvider): string | null {
  // OpenRouter hides image-only models from /models, but the filtered list
  // still carries their prices.
  return provider === 'openrouter' ? `${AI_OPENROUTER_BASE}/models?output_modalities=image` : null
}

// Gemini's model list carries no output modalities, so image models are named.
const AI_GEMINI_IMAGE_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
  'gemini-nano-banana-2.1',
]

// Image requests carry the API key, so only known provider hosts are honoured.
const AI_IMAGE_HOSTS = [
  AI_GO_BASE,
  AI_PAYG_BASE,
  AI_OPENROUTER_BASE,
  AI_COMMANDCODE_BASE,
  AI_GEMINI_BASE,
  AI_GROQ_BASE,
].map((base) => new URL(base).hostname)

export function aiImageUrlAllowed(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && AI_IMAGE_HOSTS.includes(url.hostname)
  } catch {
    return false
  }
}

export function aiImageTargetsFrom(
  payload: unknown,
  provider: AiProvider,
): Record<string, AiImageTarget> {
  const data = record(payload)?.data
  const out: Record<string, AiImageTarget> = {}
  if (provider === 'gemini') {
    for (const id of AI_GEMINI_IMAGE_MODELS)
      out[id] = { url: `${AI_GEMINI_BASE}/images/generations`, style: 'gemini' }
    return out
  }
  if (!Array.isArray(data)) return out
  for (const item of data) {
    const model = record(item)
    if (!model || typeof model.id !== 'string' || !model.id) continue
    if (provider === 'openrouter') {
      const outputs = record(model.architecture)?.output_modalities
      if (!Array.isArray(outputs) || !outputs.includes('image')) continue
      out[model.id] = { url: `${AI_OPENROUTER_BASE}/images`, style: 'openai' }
      continue
    }
    if (provider !== 'payg' || model.type !== 'image') continue
    const images = record(record(model.api)?.images)
    const base = typeof images?.base_url === 'string' ? images.base_url : ''
    if (!base || !aiImageUrlAllowed(base)) continue
    out[model.id] = base.includes('/google/')
      ? { url: `${base}/models/${model.id}:generateContent`, style: 'google' }
      : { url: `${base}/images/generations`, style: 'openai' }
  }
  return out
}

export function aiImageTargetsFromStored(value: unknown): Record<string, AiImageTarget> {
  const map = record(value)
  const out: Record<string, AiImageTarget> = {}
  if (!map) return out
  for (const [id, raw] of Object.entries(map)) {
    const item = record(raw)
    const url = typeof item?.url === 'string' ? item.url : ''
    if (!id || !url || !aiImageUrlAllowed(url)) continue
    const style = item?.style
    out[id] = {
      url,
      style: style === 'google' ? 'google' : style === 'gemini' ? 'gemini' : 'openai',
    }
  }
  return out
}

function dataUrlImage(value: string): { mimeType: string; data: string } | null {
  const match = /^data:([^;,]+);base64,(.+)$/.exec(value)
  return match ? { mimeType: match[1]!, data: match[2]! } : null
}

// `images` are data URLs of the user's attachments: reference images make the
// model edit them instead of generating from the prompt alone.
export function aiImageBody(
  target: AiImageTarget,
  model: string,
  prompt: string,
  images: string[] = [],
): unknown {
  // Gemini's layer defaults to a link, and only base64 survives a download.
  if (target.style === 'gemini') return { model, prompt, response_format: 'b64_json' }
  if (target.style === 'google') {
    const parts: unknown[] = []
    for (const image of images) {
      const inline = dataUrlImage(image)
      if (inline) parts.push({ inlineData: inline })
    }
    parts.push({ text: prompt })
    return {
      contents: [{ parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }
  }
  const body: Record<string, unknown> = { model, prompt }
  if (images.length) {
    body.input_references = images.map((url) => ({ type: 'image_url', image_url: { url } }))
  }
  return body
}

export function aiImageResult(
  payload: unknown,
  style: AiImageStyle,
): { text: string; images: string[]; cost: number | null; tokens: number | null } {
  const body = record(payload) ?? {}
  const images: string[] = []
  const texts: string[] = []
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
  if (style === 'google') {
    for (const part of list(record(record(list(body.candidates)[0])?.content)?.parts)) {
      const item = record(part) ?? {}
      const inline = record(item.inlineData ?? item.inline_data)
      if (typeof inline?.data === 'string' && inline.data) {
        const mime =
          typeof inline.mimeType === 'string'
            ? inline.mimeType
            : typeof inline.mime_type === 'string'
              ? inline.mime_type
              : 'image/png'
        images.push(`data:${mime};base64,${inline.data}`)
      } else if (typeof item.text === 'string' && item.text.trim()) {
        texts.push(item.text)
      }
    }
  } else {
    for (const entry of list(body.data)) {
      const item = record(entry) ?? {}
      const mime = typeof item.media_type === 'string' ? item.media_type : 'image/png'
      if (typeof item.b64_json === 'string' && item.b64_json) {
        images.push(`data:${mime};base64,${item.b64_json}`)
      } else if (typeof item.url === 'string' && item.url) {
        images.push(item.url)
      }
    }
  }
  const usage = record(body.usage)
  return {
    text: texts.join('\n').trim(),
    images: images.slice(0, AI_MAX_IMAGES),
    cost: typeof usage?.cost === 'number' ? usage.cost : null,
    tokens:
      typeof usage?.completion_tokens === 'number'
        ? usage.completion_tokens
        : typeof usage?.total_tokens === 'number'
          ? usage.total_tokens
          : null,
  }
}

export function newAiSession(): string {
  return `ses_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

// SSE frames are blank-line separated and may arrive split across reads.
export function parseSseChunk(buffer: string, chunk: string): { events: string[]; rest: string } {
  const text = (buffer + chunk).replace(/\r\n?/g, '\n')
  const parts = text.split('\n\n')
  const rest = parts.pop() ?? ''
  const events: string[] = []
  for (const part of parts) {
    const data = part
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
    if (data.length) events.push(data.join('\n'))
  }
  return { events, rest }
}

export function parseSseEvent(data: string): AiStreamEvent | null {
  const trimmed = data.trim()
  if (!trimmed) return null
  if (trimmed === '[DONE]') return { type: 'done' }

  let payload: unknown
  try {
    payload = JSON.parse(trimmed)
  } catch {
    return null
  }

  const body = record(payload)
  const error = record(body?.error)
  if (error) {
    return {
      type: 'error',
      message: typeof error.message === 'string' ? error.message : 'Request failed.',
    }
  }

  const choices = body?.choices
  if (Array.isArray(choices)) {
    const first = record(choices[0])
    const delta = record(first?.delta)
    const content = delta?.content
    if (typeof content === 'string' && content) return { type: 'text', text: content }
  }

  const usage = record(body?.usage)
  if (typeof usage?.total_tokens === 'number') {
    const billed = typeof usage.cost === 'number' && usage.cost > 0 ? usage.cost : null
    // Plan allowances bill 0 but still report what the request is worth.
    const list = record(usage.opencode)?.list_cost
    return {
      type: 'usage',
      tokens: usage.total_tokens,
      replyTokens:
        typeof usage.completion_tokens === 'number' ? usage.completion_tokens : usage.total_tokens,
      cost: billed,
      listCost: billed || typeof list !== 'number' || list <= 0 ? null : list,
    }
  }
  return null
}

const GEMINI_NON_CHAT =
  /(embedding|image|-tts|live|transcribe|robotics|decision|deep-research|antigravity|genie|omni|lyria|veo)/
// Groq ships no type field, so audio and guard models are named out.
const GROQ_NON_CHAT = /(whisper|tts|orpheus|guard|playai|embed)/

export function chatModelIds(payload: unknown, provider: AiProvider = 'go'): string[] {
  const body = record(payload)
  const data = Array.isArray(body?.data) ? body.data : body?.models
  if (!Array.isArray(data)) return []
  const ids: string[] = []
  for (const item of data) {
    const model = record(item)
    if (!model) continue
    // Gemini names models "models/gemini-..."; chat needs the bare id.
    const raw = typeof model.id === 'string' ? model.id : typeof model.name === 'string' ? model.name : ''
    const id = raw.replace(/^models\//, '')
    if (!id || ids.includes(id)) continue
    if (provider === 'openrouter') {
      // OpenRouter ships no type field and lists image/audio models too.
      const outputs = record(model.architecture)?.output_modalities
      if (!Array.isArray(outputs) || !outputs.includes('text')) continue
    } else if (provider === 'commandcode') {
      // Claude models only answer on /messages; chat needs /chat/completions.
      const endpoints = model.supported_endpoints
      if (!Array.isArray(endpoints) || !endpoints.includes('/chat/completions')) continue
    } else if (provider === 'gemini') {
      // The compatibility list mixes chat, embedding, TTS, live and media models.
      if (!id.startsWith('gemini-') || GEMINI_NON_CHAT.test(id)) continue
    } else if (provider === 'groq') {
      if (GROQ_NON_CHAT.test(id)) continue
    } else if (model.type !== 'chat') continue
    ids.push(id)
  }
  return ids
}

export type AiModelReasoning = {
  // Effort values the model accepts, lowest first.
  efforts: string[]
  defaultEffort: string
  // A mandatory model rejects effort "none".
  mandatory: boolean
}

// Lowest first: the picker reads like a dial, not a ranking.
export const AI_EFFORT_ORDER = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

export function aiReasoningFrom(payload: unknown): Record<string, AiModelReasoning> {
  const data = record(payload)?.data
  if (!Array.isArray(data)) return {}
  const out: Record<string, AiModelReasoning> = {}
  for (const entry of data) {
    const model = record(entry)
    if (!model || typeof model.id !== 'string' || !model.id) continue
    const reasoning = record(model.reasoning)
    // Absent means the model exposes no effort choice; null means "any".
    if (!reasoning) continue
    const supported = reasoning.supported_efforts
    if (!Array.isArray(supported) && supported !== null) continue
    const mandatory = reasoning.mandatory === true
    const efforts = AI_EFFORT_ORDER.filter(
      (effort) =>
        (supported === null ||
          (Array.isArray(supported) && supported.includes(effort))) &&
        !(mandatory && effort === 'none'),
    )
    if (!efforts.length) continue
    const wanted = reasoning.default_effort
    out[model.id] = {
      efforts,
      defaultEffort:
        typeof wanted === 'string' && efforts.includes(wanted)
          ? wanted
          : (efforts[0] ?? 'none'),
      mandatory,
    }
  }
  return out
}

export type AiModelPrice = {
  prompt: number | null
  completion: number | null
  // Price per 1M output image tokens; only image models report it.
  image: number | null
}

// OpenRouter prices are USD per token; the picker shows USD per 1M tokens.
export function aiModelPricesFrom(payload: unknown): Record<string, AiModelPrice> {
  const data = record(payload)?.data
  if (!Array.isArray(data)) return {}
  const out: Record<string, AiModelPrice> = {}
  const perMillion = (value: unknown): number | null => {
    const amount = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN
    if (!Number.isFinite(amount) || amount < 0) return null
    return amount * 1_000_000
  }
  for (const entry of data) {
    const model = record(entry)
    if (!model || typeof model.id !== 'string' || !model.id) continue
    const pricing = record(model.pricing)
    if (!pricing) continue
    // Image-only models report 0 for text prices they never charge; a real
    // text price needs a text output, so keep those null instead of free.
    const outputs = record(model.architecture)?.output_modalities
    const textOut = !Array.isArray(outputs) || outputs.includes('text')
    const prompt = textOut ? perMillion(pricing.prompt) : null
    const completion = textOut ? perMillion(pricing.completion) : null
    const image =
      perMillion(pricing.image_output) ?? perMillion(pricing.image_token) ?? perMillion(pricing.image)
    if (prompt === null && completion === null && image === null) continue
    out[model.id] = { prompt, completion, image }
  }
  return out
}

export function aiModelPriceLabel(price: AiModelPrice): string {
  if (price.prompt === 0 && price.completion === 0 && !price.image) return 'Free'
  const parts: string[] = []
  if (price.prompt) parts.push(`in ${aiCostText(price.prompt)}`)
  if (price.completion) parts.push(`out ${aiCostText(price.completion)}`)
  if (price.image) parts.push(`img ${aiCostText(price.image)}`)
  return `${parts.join(' · ')} /1M`
}

export type AiModelSort = '' | 'in-asc' | 'in-desc' | 'out-asc' | 'out-desc' | 'img-asc' | 'img-desc'

// Models without the requested price stay last in both directions.
export function aiSortModels(
  ids: string[],
  prices: Record<string, AiModelPrice>,
  sort: AiModelSort,
): string[] {
  if (!sort) return ids
  const key = sort.startsWith('img') ? 'image' : sort.startsWith('in') ? 'prompt' : 'completion'
  const dir = sort.endsWith('asc') ? 1 : -1
  const price = (id: string): number => {
    const value = prices[id]?.[key]
    return typeof value === 'number' && Number.isFinite(value) ? value : Infinity
  }
  return [...ids].sort((a, b) => {
    const pa = price(a)
    const pb = price(b)
    if (pa === pb) return 0
    if (!Number.isFinite(pa)) return 1
    if (!Number.isFinite(pb)) return -1
    return dir * (pa - pb)
  })
}

// Roving-focus target for the model listbox; -1 means nothing is focused yet.
export function aiModelNavIndex(
  current: number,
  length: number,
  key: 'ArrowDown' | 'ArrowUp' | 'Home' | 'End',
): number | null {
  if (length < 1) return null
  if (key === 'Home') return 0
  if (key === 'End') return length - 1
  if (current < 0) return key === 'ArrowDown' ? 0 : length - 1
  return key === 'ArrowDown' ? (current + 1) % length : (current - 1 + length) % length
}

export function aiAttachmentsFrom(value: unknown): AiAttachment[] {
  if (!Array.isArray(value)) return []
  const out: AiAttachment[] = []
  for (const item of value.slice(0, AI_MAX_ATTACHMENTS)) {
    const file = record(item)
    if (!file || typeof file.name !== 'string' || typeof file.data !== 'string') continue
    out.push({ name: file.name, image: file.image === true, data: file.data })
  }
  return out
}

// Generated images arrive as data URLs or, before download, as signed links.
function aiImageList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string' && /^(data:image\/|https?:\/\/)/.test(item))
    .slice(0, AI_MAX_IMAGES)
}

export function aiMessagesFrom(value: unknown): AiMessage[] {
  if (!Array.isArray(value)) return []
  const out: AiMessage[] = []
  for (const item of value) {
    const message = record(item)
    const role = message?.role
    const content = message?.content
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') continue
    const attachments = aiAttachmentsFrom(message?.attachments)
    const images = aiImageList(message?.images)
    if (!content && !attachments.length && !images.length) continue
    const entry: AiMessage = { role, content }
    if (attachments.length) entry.attachments = attachments
    if (images.length) entry.images = images
    if (typeof message?.at === 'number' && message.at > 0) entry.at = message.at
    // Duration and cost belong to assistant replies only.
    if (role === 'assistant' && typeof message?.ms === 'number' && message.ms >= 0)
      entry.ms = message.ms
    if (role === 'assistant' && typeof message?.cost === 'number' && message.cost > 0)
      entry.cost = message.cost
    if (
      role === 'assistant' &&
      !entry.cost &&
      typeof message?.listCost === 'number' &&
      message.listCost > 0
    )
      entry.listCost = message.listCost
    if (role === 'assistant' && typeof message?.tokens === 'number' && message.tokens > 0)
      entry.tokens = message.tokens
    if (role === 'assistant' && typeof message?.model === 'string' && message.model)
      entry.model = message.model.slice(0, 80)
    out.push(entry)
  }
  return out.slice(-AI_MAX_MESSAGES)
}

function aiMessageContent(message: AiMessage): string | AiContentPart[] {
  if (!message.attachments?.length) return message.content
  const parts: AiContentPart[] = []
  if (message.content) parts.push({ type: 'text', text: message.content })
  for (const attachment of message.attachments) {
    if (attachment.image) {
      parts.push({ type: 'image_url', image_url: { url: attachment.data } })
    } else {
      parts.push({ type: 'text', text: `File ${attachment.name}:\n${attachment.data}` })
    }
  }
  return parts
}

// Session spend is derived from the replies, so a reload can never drift.
// Plan-covered replies fall back to their list price.
export function aiMessagesCost(messages: AiMessage[]): number {
  return messages.reduce((sum, message) => sum + (message.cost ?? message.listCost ?? 0), 0)
}

// Small markdown subset for chat replies: fences, headings, lists, code,
// bold and italic. Anything else stays literal.
export type AiInline = { kind: 'text' | 'code' | 'bold' | 'italic'; text: string }

export function aiInlineParts(text: string): AiInline[] {
  const out: AiInline[] = []
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0
    if (at > last) out.push({ kind: 'text', text: text.slice(last, at) })
    const raw = match[0]
    if (raw.startsWith('`')) out.push({ kind: 'code', text: raw.slice(1, -1) })
    else if (raw.startsWith('**')) out.push({ kind: 'bold', text: raw.slice(2, -2) })
    else out.push({ kind: 'italic', text: raw.slice(1, -1) })
    last = at + raw.length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

export type AiBlock =
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'paragraph'; text: string }

const FENCE = /^\s*```(\S*)\s*$/
const HEADING = /^(#{1,6})\s+(.*)$/
const BULLET = /^\s*[-*+]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/

export function aiBlocks(text: string): AiBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const out: AiBlock[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i] ?? ''
    const fence = line.match(FENCE)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length) {
        const next = lines[i] ?? ''
        if (FENCE.test(next)) break
        body.push(next)
        i++
      }
      i++
      out.push({ kind: 'code', lang: fence[1] ?? '', text: body.join('\n') })
      continue
    }
    const heading = line.match(HEADING)
    if (heading) {
      out.push({
        kind: 'heading',
        level: (heading[1] ?? '').length,
        text: (heading[2] ?? '').trim(),
      })
      i++
      continue
    }
    const bullet = line.match(BULLET)
    const numbered = line.match(NUMBERED)
    if (bullet || numbered) {
      const ordered = !bullet
      const items: string[] = []
      while (i < lines.length) {
        const next = lines[i] ?? ''
        const item = ordered ? next.match(NUMBERED) : next.match(BULLET)
        if (!item) break
        items.push((item[1] ?? '').trim())
        i++
      }
      out.push({ kind: 'list', ordered, items })
      continue
    }
    if (!line.trim()) {
      i++
      continue
    }
    const body: string[] = []
    while (i < lines.length) {
      const next = lines[i] ?? ''
      if (!next.trim() || FENCE.test(next) || HEADING.test(next)) break
      if (BULLET.test(next) || NUMBERED.test(next)) break
      body.push(next)
      i++
    }
    out.push({ kind: 'paragraph', text: body.join('\n') })
  }
  return out
}

// Totals for a history row: reply tokens plus spend, falling back to the
// stored context size for chats recorded before per-reply tokens existed.
export function aiChatTotals(chat: AiChat): { tokens: number; cost: number; billed: boolean } {
  let tokens = 0
  let cost = 0
  let billed = false
  for (const message of chat.messages) {
    tokens += message.tokens ?? 0
    if (typeof message.cost === 'number') {
      cost += message.cost
      billed = true
    } else {
      cost += message.listCost ?? 0
    }
  }
  return { tokens: tokens || chat.tokens, cost, billed }
}

export function aiCostText(cost: number): string {
  const trim = (digits: number): string =>
    `$${cost.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '')}`
  if (cost <= 0) return '$0'
  if (cost < 0.001) return trim(6)
  return trim(4)
}

export function aiRequestMessages(messages: AiMessage[]): AiRequestMessage[] {
  return [
    { role: 'system', content: AI_SYSTEM_PROMPT },
    ...messages.slice(-AI_MAX_MESSAGES).map((message) => ({
      role: message.role,
      content: aiMessageContent(message),
    })),
  ]
}

export function aiChatsFrom(value: unknown): AiChat[] {
  if (!Array.isArray(value)) return []
  const chats: AiChat[] = []
  for (const item of value) {
    const chat = record(item)
    if (!chat || typeof chat.session !== 'string' || !chat.session) continue
    if (chats.some((known) => known.session === chat.session)) continue
    const messages = aiMessagesFrom(chat.messages)
    if (!messages.length) continue
    const tokens = typeof chat.tokens === 'number' && chat.tokens > 0 ? chat.tokens : 0
    const updatedAt = typeof chat.updatedAt === 'number' ? chat.updatedAt : 0
    const title = typeof chat.title === 'string' && chat.title.trim() ? chat.title.trim().slice(0, 80) : ''
    const entry: AiChat = { session: chat.session, messages, tokens, updatedAt }
    if (title) entry.title = title
    chats.push(entry)
  }
  return chats.slice(0, AI_MAX_CHATS)
}
