import assert from 'node:assert/strict'
import {
  AI_COMMANDCODE_DEFAULT_MODEL,
  AI_DEFAULT_MODEL,
  AI_OPENROUTER_DEFAULT_MODEL,
  aiChatUrl,
  aiChatsFrom,
  aiDefaultModel,
  aiMessagesFrom,
  aiModelsUrl,
  aiProviderFrom,
  aiRequestMessages,
  chatModelIds,
  parseSseChunk,
  parseSseEvent,
} from '../utils/ai-chat.ts'

assert.equal(aiChatUrl('go'), 'https://opencode.ai/inference/go/openai/v1/chat/completions')
assert.equal(aiChatUrl('payg'), 'https://opencode.ai/inference/openai/v1/chat/completions')
assert.equal(aiChatUrl('openrouter'), 'https://openrouter.ai/api/v1/chat/completions')
assert.equal(aiChatUrl('commandcode'), 'https://api.commandcode.ai/provider/v1/chat/completions')
assert.equal(aiModelsUrl('go'), 'https://opencode.ai/inference/go/v1/models')
assert.equal(aiModelsUrl('payg'), 'https://opencode.ai/inference/v1/models')
assert.equal(aiModelsUrl('openrouter'), 'https://openrouter.ai/api/v1/models')
assert.equal(aiModelsUrl('commandcode'), 'https://api.commandcode.ai/provider/v1/models')
assert.equal(AI_DEFAULT_MODEL, 'deepseek-v4.1-flash')
assert.equal(AI_OPENROUTER_DEFAULT_MODEL, 'openrouter/auto')
assert.equal(AI_COMMANDCODE_DEFAULT_MODEL, 'deepseek/deepseek-v4-flash')
assert.equal(aiDefaultModel('openrouter'), AI_OPENROUTER_DEFAULT_MODEL)
assert.equal(aiDefaultModel('commandcode'), AI_COMMANDCODE_DEFAULT_MODEL)
assert.equal(aiDefaultModel('payg'), AI_DEFAULT_MODEL)
assert.equal(aiProviderFrom('payg'), 'payg')
assert.equal(aiProviderFrom('openrouter'), 'openrouter')
assert.equal(aiProviderFrom('commandcode'), 'commandcode')
assert.equal(aiProviderFrom('nope'), 'go')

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
})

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

console.log('ai-chat: ok')
