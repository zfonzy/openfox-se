import type { MetadataEntry } from '@shared/types.js'
import { useT } from '../../hooks/useT'
import { MetadataEntries } from '../shared/MetadataEntries'

interface SidebarTasksProps {
  entries: MetadataEntry[]
  onClearAll?: () => Promise<void> | void
}

export function SidebarTasks({ entries, onClearAll }: SidebarTasksProps) {
  const t = useT()
  return (
    <MetadataEntries
      entries={entries}
      onClearAll={onClearAll}
      minSlots={10}
      emptyLabel={t({ en: 'Empty task', fr: 'Tâche vide' })}
    />
  )
}
