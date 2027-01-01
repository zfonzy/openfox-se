import { useCallback } from 'react'
import type { MetadataEntry } from '@shared/types.js'
import { useT } from '../../hooks/useT'
import { authFetch } from '../../lib/api'
import { MetadataEntries } from '../shared/MetadataEntries'

interface SidebarTasksProps {
  entries: MetadataEntry[]
  onClearAll?: () => Promise<void> | void
  sessionId?: string
}

export function SidebarTasks({ entries, onClearAll, sessionId }: SidebarTasksProps) {
  const t = useT()

  const putTasks = useCallback(
    async (next: MetadataEntry[]) => {
      if (!sessionId) return
      try {
        await authFetch(`/api/sessions/${sessionId}/metadata/todos`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: next }),
        })
      } catch (error) {
        console.error('Failed to update tasks:', error)
      }
    },
    [sessionId],
  )

  const saveEntry = useCallback(
    async (id: string, description: string) => {
      await putTasks(entries.map((entry) => (entry.id === id ? { ...entry, description } : entry)))
    },
    [entries, putTasks],
  )

  const deleteEntry = useCallback(
    async (id: string) => {
      await putTasks(entries.filter((entry) => entry.id !== id))
    },
    [entries, putTasks],
  )

  return (
    <MetadataEntries
      entries={entries}
      onClearAll={onClearAll}
      minSlots={1}
      emptyLabel={t({ en: 'Empty task', fr: 'Tâche vide' })}
      onSaveEntry={sessionId ? saveEntry : undefined}
      onDeleteEntry={sessionId ? deleteEntry : undefined}
    />
  )
}
