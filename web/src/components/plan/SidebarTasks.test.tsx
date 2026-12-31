// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SidebarTasks } from './SidebarTasks'

describe('SidebarTasks', () => {
  it('shows 10 empty task rows when there are no tasks', () => {
    const html = renderToStaticMarkup(<SidebarTasks entries={[]} />)
    expect(html.match(/data-empty-task=/g)?.length).toBe(10)
    expect(html).toContain('Empty task')
  })

  it('keeps real tasks and fills the remaining slots up to 10', () => {
    const html = renderToStaticMarkup(
      <SidebarTasks entries={[{ id: '1', description: 'Write the note', status: 'pending' }]} />,
    )
    expect(html).toContain('Write the note')
    expect(html.match(/data-empty-task=/g)?.length).toBe(9)
  })
})
