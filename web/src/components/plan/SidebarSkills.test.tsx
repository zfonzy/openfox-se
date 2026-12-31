// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SidebarSkills } from './SidebarSkills'

vi.mock('../../hooks/useResource', () => ({
  useResource: () => ({
    data: {
      defaults: [],
      userItems: [],
      projectItems: [],
      items: [
        {
          id: 'browser',
          name: 'Browser',
          description: 'Browse',
          version: '1',
          enabled: true,
          source: 'bundled',
          path: null,
          legacy: false,
          readOnly: true,
          warnings: [],
        },
        {
          id: 'workflows',
          name: 'Workflows',
          description: 'Run workflows',
          version: '1',
          enabled: false,
          source: 'bundled',
          path: null,
          legacy: false,
          readOnly: true,
          warnings: [],
        },
      ],
      selectedDirectory: null,
      diagnostics: [],
    },
    loading: false,
  }),
}))

describe('SidebarSkills', () => {
  it('lists skills on the right column', () => {
    const html = renderToStaticMarkup(<SidebarSkills workdir="/tmp/project" />)
    expect(html).toContain('Skills')
    expect(html).toContain('Browser')
    expect(html).toContain('Workflows')
  })
})
