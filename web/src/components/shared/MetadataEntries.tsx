import { memo, useMemo, useState, useCallback, useEffect, useRef } from 'react'
import type { MetadataEntry } from '@shared/types.js'
import { MetadataStatusIcon, statusOrder, decodeHtmlEntities } from './MetadataStatusIcon'
import { TrashIcon, XCloseIcon } from './icons'
import { useT } from '../../hooks/useT'
import { shouldAutofocus } from '../../lib/device'

interface MetadataEntriesProps {
  entries: MetadataEntry[]
  title?: string
  onClearAll?: () => Promise<void> | void
  minSlots?: number
  emptyLabel?: string
  onSaveEntry?: (id: string, description: string) => void | Promise<void>
  onDeleteEntry?: (id: string) => void | Promise<void>
}

export function MetadataSectionHeader({ entries, title }: { entries: MetadataEntry[]; title: string }) {
  const counts = useMemo(() => {
    return entries.reduce<Record<string, number>>((acc, e) => {
      acc[e.status] = (acc[e.status] ?? 0) + 1
      return acc
    }, {})
  }, [entries])

  return (
    <h3 className="text-sm font-semibold text-text-primary mb-2 flex items-center justify-between">
      <span>{title}</span>
      {Object.keys(counts).length > 0 && (
        <span className="font-normal text-xs flex items-center gap-1.5">
          {statusOrder.map((status) => {
            const count = counts[status]
            if (!count) return null
            return (
              <span key={status} className="flex items-center gap-0.5">
                <MetadataStatusIcon status={status} />
                <span>{count}</span>
              </span>
            )
          })}
        </span>
      )}
    </h3>
  )
}

export const MetadataEntries = memo(function MetadataEntries({
  entries,
  title,
  onClearAll,
  minSlots = 0,
  emptyLabel,
  onSaveEntry,
  onDeleteEntry,
}: MetadataEntriesProps) {
  const t = useT()
  const [clearConfirm, setClearConfirm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const editRef = useRef<HTMLTextAreaElement>(null)

  const handleClear = useCallback(() => {
    setClearConfirm(false)
    onClearAll?.()
  }, [onClearAll])

  useEffect(() => {
    if (editingId && shouldAutofocus()) editRef.current?.focus()
  }, [editingId])

  const startEdit = useCallback(
    (entry: MetadataEntry) => {
      if (!onSaveEntry) return
      setEditingId(entry.id)
      setDraft(decodeHtmlEntities(entry.description))
    },
    [onSaveEntry],
  )

  const cancelEdit = useCallback(() => {
    setEditingId(null)
    setDraft('')
  }, [])

  const commitEdit = useCallback(() => {
    if (!editingId || !onSaveEntry) return
    const current = entries.find((entry) => entry.id === editingId)
    const next = draft.trim() || current?.description || ''
    setEditingId(null)
    setDraft('')
    if (current && next !== decodeHtmlEntities(current.description)) {
      void onSaveEntry(editingId, next)
    }
  }, [draft, editingId, entries, onSaveEntry])

  const confirmDelete = useCallback(() => {
    if (!deleteId || !onDeleteEntry) return
    const id = deleteId
    setDeleteId(null)
    if (editingId === id) {
      setEditingId(null)
      setDraft('')
    }
    void onDeleteEntry(id)
  }, [deleteId, editingId, onDeleteEntry])

  const emptyCount = Math.max(0, minSlots - entries.length)
  if (entries.length === 0 && emptyCount === 0) return null

  return (
    <div className="my-1 rounded border border-border bg-secondary overflow-hidden">
      {title && (
        <div className="px-1.5 py-1 border-b border-border bg-secondary">
          <span className="text-xs font-medium text-text-muted">{title}</span>
        </div>
      )}
      <div className="bg-primary">
        {entries.map((entry, idx) => (
          <div
            key={entry.id ?? idx}
            data-task-id={onSaveEntry ? entry.id : undefined}
            className={`flex items-start gap-1 px-1.5 py-1 ${idx > 0 ? 'border-t border-border' : ''} ${onSaveEntry ? 'cursor-pointer' : ''}`}
            onDoubleClick={() => startEdit(entry)}
            title={onSaveEntry ? t({ en: 'Double-click to edit', fr: 'Double-cliquez pour modifier' }) : undefined}
          >
            <MetadataStatusIcon status={entry.status} />
            {editingId === entry.id ? (
              <textarea
                ref={editRef}
                value={draft}
                rows={2}
                aria-label={t({ en: 'Edit task', fr: 'Modifier la tâche' })}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={commitEdit}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    commitEdit()
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    event.stopPropagation()
                    cancelEdit()
                  }
                }}
                onDoubleClick={(event) => event.stopPropagation()}
                className="flex-1 min-w-0 bg-bg-tertiary text-text-primary text-xs px-1 py-0.5 rounded border border-border focus:outline-none focus:border-accent-primary resize-none"
              />
            ) : (
              <div className="flex-1 min-w-0 text-xs truncate">
                <span className="text-text-muted">[{entry.id}]</span> {decodeHtmlEntities(entry.description)}
              </div>
            )}
            {onDeleteEntry && deleteId !== entry.id && (
              <button
                type="button"
                aria-label={t({ en: 'Delete task', fr: 'Effacer la tâche' })}
                title={t({ en: 'Delete task', fr: 'Effacer la tâche' })}
                onClick={(event) => {
                  event.stopPropagation()
                  setDeleteId(entry.id)
                }}
                onDoubleClick={(event) => event.stopPropagation()}
                className="flex-shrink-0 text-text-muted hover:text-accent-error transition-colors cursor-pointer"
              >
                <XCloseIcon className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        {deleteId && (
          <div className="px-1.5 py-1 border-t border-border bg-secondary flex items-center justify-between gap-2">
            <span className="text-xs text-accent-error">
              {t({ en: 'Delete this task?', fr: 'Effacer cette tâche ?' })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={confirmDelete}
                className="text-xs text-accent-error hover:text-accent-error/70 transition-colors cursor-pointer"
              >
                {t({ en: 'Yes', fr: 'Oui' })}
              </button>
              <button
                type="button"
                onClick={() => setDeleteId(null)}
                className="text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              >
                {t({ en: 'No', fr: 'Non' })}
              </button>
            </div>
          </div>
        )}
        {Array.from({ length: emptyCount }, (_, idx) => {
          const slot = entries.length + idx + 1
          return (
            <div
              key={`empty-${slot}`}
              data-empty-task={slot}
              className={`flex items-start gap-1 px-1.5 py-1 ${entries.length + idx > 0 ? 'border-t border-border' : ''}`}
            >
              <span className="text-text-muted text-xs leading-tight">○</span>
              <div className="flex-1 min-w-0 text-xs truncate text-text-muted italic">{emptyLabel}</div>
            </div>
          )
        })}
      </div>
      {onClearAll && (
        <>
          <div className="px-1.5 py-1 border-t border-border bg-secondary flex items-center gap-2">
            <button
              onClick={() => setClearConfirm(true)}
              className="flex items-center gap-1 text-xs text-text-muted hover:text-accent-error transition-colors ml-auto cursor-pointer"
              title={t({ en: 'Clear all', fr: 'Tout effacer' })}
            >
              <TrashIcon className="w-3 h-3" />
              {t({ en: 'Clear all', fr: 'Tout effacer' })}
            </button>
          </div>
          {clearConfirm && (
            <div className="px-1.5 py-1 border-t border-border bg-secondary">
              <div className="flex items-center gap-2 justify-between">
                <span className="text-xs text-accent-error">{t({ en: 'Clear all?', fr: 'Tout effacer ?' })}</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleClear}
                    className="text-xs text-accent-error hover:text-accent-error/70 transition-colors cursor-pointer"
                  >
                    {t({ en: 'Yes', fr: 'Oui' })}
                  </button>
                  <button
                    onClick={() => setClearConfirm(false)}
                    className="text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    {t({ en: 'No', fr: 'Non' })}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
})
