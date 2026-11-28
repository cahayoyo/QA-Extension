export type AiProvider = 'go' | 'payg' | 'openrouter' | 'commandcode'
export type AiRole = 'user' | 'assistant'
// image attachments hold a data URL; text attachments hold the file text.
export type AiAttachment = { name: string; image: boolean; data: string }
export type AiMessage = {
  role: AiRole
  content: string
  attachments?: AiAttachment[]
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
  | { type: 'usage'; tokens: number }
  | { type: 'error'; message: string }
  | { type: 'done' }

export const AI_STORE_KEY = 'qa:ai-chat'
export const AI_PROVIDERS: readonly AiProvider[] = ['go', 'payg', 'openrouter', 'commandcode']
export const AI_GO_BASE = 'https://opencode.ai/inference/go'
export const AI_PAYG_BASE = 'https://opencode.ai/inference'
export const AI_OPENROUTER_BASE = 'https://openrouter.ai/api/v1'
export const AI_COMMANDCODE_BASE = 'https://api.commandcode.ai/provider/v1'
export const AI_DEFAULT_MODEL = 'deepseek-v4.1-flash'
export const AI_OPENROUTER_DEFAULT_MODEL = 'openrouter/auto'
export const AI_COMMANDCODE_DEFAULT_MODEL = 'deepseek/deepseek-v4-flash'
export const AI_MAX_MESSAGES = 40
export const AI_MAX_CHATS = 20
export const AI_MAX_ATTACHMENTS = 3
export const AI_MAX_ATTACHMENT_BYTES = 1_000_000
export const AI_SYSTEM_PROMPT =
  "You are the AI assistant inside MEA Toolkit, a QA & Developer helper for Linkreator. Be concise and practical. Answer in the user's language."

export function aiProviderFrom(value: unknown): AiProvider {
  return value === 'payg' || value === 'openrouter' || value === 'commandcode' ? value : 'go'
}

export function aiDefaultModel(provider: AiProvider): string {
  if (provider === 'openrouter') return AI_OPENROUTER_DEFAULT_MODEL
  if (provider === 'commandcode') return AI_COMMANDCODE_DEFAULT_MODEL
  return AI_DEFAULT_MODEL
}

export function aiBaseUrl(provider: AiProvider): string {
  if (provider === 'openrouter') return AI_OPENROUTER_BASE
  if (provider === 'commandcode') return AI_COMMANDCODE_BASE
  return provider === 'payg' ? AI_PAYG_BASE : AI_GO_BASE
}

export function aiChatUrl(provider: AiProvider): string {
  if (provider === 'openrouter' || provider === 'commandcode')
    return `${aiBaseUrl(provider)}/chat/completions`
  return `${aiBaseUrl(provider)}/openai/v1/chat/completions`
}

export function aiModelsUrl(provider: AiProvider): string {
  if (provider === 'openrouter' || provider === 'commandcode') return `${aiBaseUrl(provider)}/models`
  return `${aiBaseUrl(provider)}/v1/models`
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
  if (typeof usage?.total_tokens === 'number') return { type: 'usage', tokens: usage.total_tokens }
  return null
}

export function chatModelIds(payload: unknown, provider: AiProvider = 'go'): string[] {
  const data = record(payload)?.data
  if (!Array.isArray(data)) return []
  const ids: string[] = []
  for (const item of data) {
    const model = record(item)
    if (!model || typeof model.id !== 'string' || ids.includes(model.id)) continue
    if (provider === 'openrouter') {
      // OpenRouter ships no type field and lists image/audio models too.
      const outputs = record(model.architecture)?.output_modalities
      if (!Array.isArray(outputs) || !outputs.includes('text')) continue
    } else if (provider === 'commandcode') {
      // Claude models only answer on /messages; chat needs /chat/completions.
      const endpoints = model.supported_endpoints
      if (!Array.isArray(endpoints) || !endpoints.includes('/chat/completions')) continue
    } else if (model.type !== 'chat') continue
    ids.push(model.id)
  }
  return ids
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

export function aiMessagesFrom(value: unknown): AiMessage[] {
  if (!Array.isArray(value)) return []
  const out: AiMessage[] = []
  for (const item of value) {
    const message = record(item)
    const role = message?.role
    const content = message?.content
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') continue
    const attachments = aiAttachmentsFrom(message?.attachments)
    if (!content && !attachments.length) continue
    const entry: AiMessage = attachments.length ? { role, content, attachments } : { role, content }
    if (typeof message?.at === 'number' && message.at > 0) entry.at = message.at
    // Duration belongs to assistant replies only.
    if (role === 'assistant' && typeof message?.ms === 'number' && message.ms >= 0)
      entry.ms = message.ms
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
