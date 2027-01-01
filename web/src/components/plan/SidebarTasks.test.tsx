// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SidebarTasks } from './SidebarTasks'
import { authFetch } from '../../lib/api'

vi.mock('../../lib/api', () => ({
  authFetch: vi.fn(() => Promise.resolve(new Response(null, { status: 200 }))),
}))

const mockedAuthFetch = vi.mocked(authFetch)

afterEach(() => {
  cleanup()
  mockedAuthFetch.mockClear()
})

describe('SidebarTasks', () => {
  it('shows 1 empty task row when there are no tasks', () => {
    const html = renderToStaticMarkup(<SidebarTasks entries={[]} />)
    expect(html.match(/data-empty-task=/g)?.length).toBe(1)
    expect(html).toContain('Empty task')
  })

  it('keeps a real task without adding an empty slot', () => {
    const html = renderToStaticMarkup(
      <SidebarTasks entries={[{ id: '1', description: 'Write the note', status: 'pending' }]} />,
    )
    expect(html).toContain('Write the note')
    expect(html.match(/data-empty-task=/g)).toBeNull()
  })

  it('edits a task after a double-click and saves the new text', async () => {
    render(
      <SidebarTasks sessionId="session-1" entries={[{ id: '1', description: 'Write the note', status: 'pending' }]} />,
    )

    fireEvent.doubleClick(screen.getByText(/Write the note/))
    const editor = screen.getByLabelText('Edit task')
    fireEvent.change(editor, { target: { value: 'Write the revised note' } })
    fireEvent.keyDown(editor, { key: 'Enter' })

    expect(mockedAuthFetch).toHaveBeenCalledWith(
      '/api/sessions/session-1/metadata/todos',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          entries: [{ id: '1', description: 'Write the revised note', status: 'pending' }],
        }),
      }),
    )
  })

  it('cancels a double-click edit with Escape', () => {
    render(
      <SidebarTasks sessionId="session-1" entries={[{ id: '1', description: 'Write the note', status: 'pending' }]} />,
    )

    fireEvent.doubleClick(screen.getByText(/Write the note/))
    const editor = screen.getByLabelText('Edit task')
    fireEvent.change(editor, { target: { value: 'Discarded' } })
    fireEvent.keyDown(editor, { key: 'Escape' })

    expect(screen.queryByLabelText('Edit task')).toBeNull()
    expect(screen.getByText(/Write the note/)).toBeInTheDocument()
    expect(mockedAuthFetch).not.toHaveBeenCalled()
  })

  it('deletes a task after confirmation', () => {
    render(
      <SidebarTasks
        sessionId="session-1"
        entries={[
          { id: '1', description: 'Write the note', status: 'pending' },
          { id: '2', description: 'Keep the note', status: 'pending' },
        ]}
      />,
    )

    fireEvent.click(screen.getAllByLabelText('Delete task')[0]!)
    expect(screen.getByText('Delete this task?')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Yes'))

    expect(mockedAuthFetch).toHaveBeenCalledWith(
      '/api/sessions/session-1/metadata/todos',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          entries: [{ id: '2', description: 'Keep the note', status: 'pending' }],
        }),
      }),
    )
  })
})
