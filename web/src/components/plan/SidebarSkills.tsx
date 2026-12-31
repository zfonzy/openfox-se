import { useMemo } from 'react'
import { useT } from '../../hooks/useT'
import { useResource } from '../../hooks/useResource'
import { skillsResource } from '../../lib/resources'
import type { SkillsData } from '../../lib/resources'
import type { SkillInfo } from '../../lib/skills-actions'

interface SidebarSkillsProps {
  workdir?: string
}

function listSkills(data: SkillsData | undefined): SkillInfo[] {
  if (!data) return []
  const all = data.items.length > 0 ? data.items : [...data.defaults, ...data.userItems, ...data.projectItems]
  return [...all].sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name))
}

export function SidebarSkills({ workdir }: SidebarSkillsProps) {
  const t = useT()
  const { data } = useResource(skillsResource, workdir)
  const skills = useMemo(() => listSkills(data), [data])

  return (
    <div className="mt-6">
      <h3 className="text-sm font-semibold text-text-primary mb-2 flex items-center justify-between">
        <span>{t({ en: 'Skills', fr: 'Skills' })}</span>
        {skills.length > 0 && <span className="font-normal text-xs text-text-muted">{skills.length}</span>}
      </h3>
      {skills.length === 0 ? (
        <div className="text-xs text-text-muted italic my-1">{t({ en: 'No skills', fr: 'Aucun skill' })}</div>
      ) : (
        <div className="my-1 rounded border border-border bg-secondary overflow-hidden">
          <div className="bg-primary max-h-48 overflow-y-auto">
            {skills.map((skill, idx) => (
              <div
                key={skill.id}
                className={`flex items-start gap-1 px-1.5 py-1 ${idx > 0 ? 'border-t border-border' : ''}`}
                title={skill.description}
              >
                <span className={`text-xs leading-tight ${skill.enabled ? 'text-accent-success' : 'text-text-muted'}`}>
                  {skill.enabled ? '●' : '○'}
                </span>
                <div className="flex-1 min-w-0 text-xs truncate">
                  <span className={skill.enabled ? 'text-text-primary' : 'text-text-muted'}>{skill.name}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
