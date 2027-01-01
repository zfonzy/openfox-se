import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import { initEventStore, getEventStore } from './events/store.js'
import { deleteSessionMessage } from './events/session.js'
import { buildMessagesFromStoredEvents } from './events/folding.js'

describe('deleteSessionMessage', () => {
  let db: Database.Database

  beforeEach(() => {
    db = new Database(':memory:')
    db.exec(`CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, is_running INTEGER DEFAULT 0)`)
    initEventStore(db)
  })

  afterEach(() => {
    db.close()
  })

  function append(event: import('./events/types.js').TurnEvent) {
    getEventStore().append('session-1', event)
  }

  function contents() {
    return buildMessagesFromStoredEvents(getEventStore().getEvents('session-1')).messages.map(
      (message) => message.content,
    )
  }

  it('removes a request and the responses below it, and keeps the next request', () => {
    append({ type: 'session.initialized', data: { projectId: 'p1', workdir: '/tmp', contextWindowId: 'window-1' } })
    append({ type: 'message.start', data: { messageId: 'user-1', role: 'user', content: 'First request' } })
    append({ type: 'message.done', data: { messageId: 'user-1' } })
    append({
      type: 'message.start',
      data: { messageId: 'reminder-1', role: 'user', content: 'Reminder', isSystemGenerated: true },
    })
    append({ type: 'message.done', data: { messageId: 'reminder-1' } })
    append({ type: 'message.start', data: { messageId: 'assistant-1', role: 'assistant', content: 'First response' } })
    append({ type: 'message.done', data: { messageId: 'assistant-1' } })
    append({ type: 'message.start', data: { messageId: 'user-2', role: 'user', content: 'Second request' } })
    append({ type: 'message.done', data: { messageId: 'user-2' } })
    append({ type: 'message.start', data: { messageId: 'assistant-2', role: 'assistant', content: 'Second response' } })
    append({ type: 'message.done', data: { messageId: 'assistant-2' } })

    expect(deleteSessionMessage('session-1', 'user-1')).toBe('ok')
    expect(contents()).toEqual(['Second request', 'Second response'])
  })

  it('removes a response and keeps the request', () => {
    append({ type: 'session.initialized', data: { projectId: 'p1', workdir: '/tmp', contextWindowId: 'window-1' } })
    append({ type: 'message.start', data: { messageId: 'user-1', role: 'user', content: 'First request' } })
    append({ type: 'message.done', data: { messageId: 'user-1' } })
    append({ type: 'message.start', data: { messageId: 'assistant-1', role: 'assistant', content: 'First response' } })
    append({ type: 'message.done', data: { messageId: 'assistant-1' } })

    expect(deleteSessionMessage('session-1', 'assistant-1')).toBe('ok')
    expect(contents()).toEqual(['First request'])
  })
})
