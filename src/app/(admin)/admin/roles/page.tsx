'use client'

import { useEffect, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Pencil, Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── Types ────────────────────────────────────────────────────────────────────

interface Role {
  name: string
  title: string
  responsibilities: string[]
  default_job_types?: string[]
  notes?: string
}

interface RolesConfig {
  inwoo?: Role
  john?: Role
  mom?: Role
  workflow_rules?: string[]
}

// ── Role Card ─────────────────────────────────────────────────────────────────

function RoleCard({ roleKey, role, onSave }: { roleKey: string; role: Role; onSave: (key: string, updated: Role) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [respText, setRespText] = useState(role.responsibilities.join('\n'))
  const [title, setTitle] = useState(role.title)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    await onSave(roleKey, {
      ...role,
      title,
      responsibilities: respText.split('\n').map(s => s.trim()).filter(Boolean),
    })
    setSaving(false)
    setEditing(false)
  }

  function cancel() {
    setRespText(role.responsibilities.join('\n'))
    setTitle(role.title)
    setEditing(false)
  }

  const colors: Record<string, string> = {
    inwoo: 'bg-blue-50 border-blue-200',
    john: 'bg-purple-50 border-purple-200',
    mom: 'bg-emerald-50 border-emerald-200',
  }
  const headerColors: Record<string, string> = {
    inwoo: 'bg-blue-100 text-blue-900',
    john: 'bg-purple-100 text-purple-900',
    mom: 'bg-emerald-100 text-emerald-900',
  }

  return (
    <div className={cn('rounded-xl border p-0 overflow-hidden flex flex-col', colors[roleKey] ?? 'bg-gray-50 border-gray-200')}>
      <div className={cn('px-5 py-4 flex items-start justify-between', headerColors[roleKey] ?? 'bg-gray-100 text-gray-900')}>
        <div>
          <h3 className="text-lg font-bold">{role.name}</h3>
          {editing ? (
            <input
              className="mt-1 w-full bg-white/60 rounded px-2 py-1 text-sm border border-white/40 focus:outline-none focus:ring-2 focus:ring-white/50"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          ) : (
            <p className="text-sm opacity-80 mt-0.5">{role.title}</p>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          {editing ? (
            <>
              <Button size="sm" variant="ghost" className="h-7 px-2 bg-white/30 hover:bg-white/50" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              </Button>
              <Button size="sm" variant="ghost" className="h-7 px-2 bg-white/30 hover:bg-white/50" onClick={cancel}>✕</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" className="h-7 px-2 bg-white/30 hover:bg-white/50" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      <div className="px-5 py-4 flex-1">
        {editing ? (
          <textarea
            className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1a1a2e] resize-none bg-white"
            rows={10}
            value={respText}
            onChange={e => setRespText(e.target.value)}
            placeholder="One responsibility per line"
          />
        ) : (
          <ul className="space-y-2">
            {role.responsibilities.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-gray-400 shrink-0" />
                {r}
              </li>
            ))}
          </ul>
        )}

        {role.default_job_types && role.default_job_types.length > 0 && (
          <div className="mt-4 pt-3 border-t border-black/10">
            <p className="text-xs text-gray-500 mb-2">Default handler for:</p>
            <div className="flex flex-wrap gap-1.5">
              {role.default_job_types.map(t => (
                <span key={t} className="text-xs px-2 py-0.5 bg-white/60 border border-black/10 rounded-full capitalize">{t.replace(/_/g, ' ')}</span>
              ))}
            </div>
          </div>
        )}

        {role.notes && (
          <div className="mt-3 pt-3 border-t border-black/10">
            <p className="text-xs text-gray-500 italic">{role.notes}</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Workflow Rules ────────────────────────────────────────────────────────────

function WorkflowRules({ rules, onSave }: { rules: string[]; onSave: (rules: string[]) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(rules.join('\n'))
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    await onSave(text.split('\n').map(s => s.trim()).filter(Boolean))
    setSaving(false)
    setEditing(false)
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 mt-8">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-semibold text-gray-900">General Workflow Rules</h3>
        {editing ? (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5 text-green-600" />}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => { setText(rules.join('\n')); setEditing(false) }}>✕</Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /></Button>
        )}
      </div>
      {editing ? (
        <textarea
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a1a2e] resize-none"
          rows={8}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="One rule per line"
        />
      ) : (
        <ol className="space-y-2">
          {rules.map((r, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-gray-600">
              <span className="font-medium text-gray-400 shrink-0 w-5 text-right">{i + 1}.</span>
              {r}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function RolesPage() {
  const [config, setConfig] = useState<RolesConfig | null>(null)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    const res = await fetch('/api/admin/roles')
    if (res.ok) setConfig(await res.json())
    setLoading(false)
  }, [])

  useEffect(() => { reload() }, [reload])

  async function saveRole(roleKey: string, updated: Role) {
    const newConfig = { ...config, [roleKey]: updated }
    setConfig(newConfig)
    await fetch('/api/admin/roles', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig),
    })
  }

  async function saveWorkflowRules(rules: string[]) {
    const newConfig = { ...config, workflow_rules: rules }
    setConfig(newConfig)
    await fetch('/api/admin/roles', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig),
    })
  }

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  if (!config || (!config.inwoo && !config.john && !config.mom)) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold text-[#1a1a2e] mb-4">Roles &amp; Responsibilities</h1>
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-6 text-center">
          <p className="text-amber-800 mb-4">Roles configuration not found. Run the database migration to seed the default roles.</p>
        </div>
      </div>
    )
  }

  const roles = [
    { key: 'inwoo', role: config.inwoo },
    { key: 'john', role: config.john },
    { key: 'mom', role: config.mom },
  ].filter((r): r is { key: string; role: Role } => !!r.role)

  return (
    <div className="p-8 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#1a1a2e]">Roles &amp; Responsibilities</h1>
        <p className="text-sm text-gray-500 mt-1">Who does what — click the edit button on any card to update responsibilities.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {roles.map(({ key, role }) => (
          <RoleCard key={key} roleKey={key} role={role} onSave={saveRole} />
        ))}
      </div>

      <WorkflowRules
        rules={config.workflow_rules ?? []}
        onSave={saveWorkflowRules}
      />
    </div>
  )
}
