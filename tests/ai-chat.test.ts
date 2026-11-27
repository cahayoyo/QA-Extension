import assert from 'node:assert/strict'
import {
  AI_DEFAULT_MODEL,
  aiChatUrl,
  aiMessagesFrom,
  aiModelsUrl,
  aiRequestMessages,
  chatModelIds,
  parseSseChunk,
  parseSseEvent,
} from '../utils/ai-chat.ts'

assert.equal(aiChatUrl('go'), 'https://opencode.ai/inference/go/openai/v1/chat/completions')
assert.equal(aiChatUrl('payg'), 'https://opencode.ai/inference/openai/v1/chat/completions')
assert.equal(aiModelsUrl('go'), 'https://opencode.ai/inference/go/v1/models')
assert.equal(aiModelsUrl('payg'), 'https://opencode.ai/inference/v1/models')
assert.equal(AI_DEFAULT_MODEL, 'deepseek-v4.1-flash')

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

const request = aiRequestMessages([{ role: 'user', content: 'hi' }])
assert.equal(request[0]?.role, 'system')
assert.equal(request.at(-1)?.content, 'hi')

console.log('ai-chat: ok')
