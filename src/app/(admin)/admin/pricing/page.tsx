'use client'

import { useEffect, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pencil, Check, X, Loader2, Plus, ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import Link from 'next/link'

// ── Types ────────────────────────────────────────────────────────────────────

interface PricingEntry {
  id: string
  service_type: string
  language_key: string
  pricing_key: string
  value_numeric: number | null
  value_text: string | null
  unit: string | null
  label: string
  is_customer_facing: boolean
  notes: string | null
  status: string
  updated_at: string
}

// ── Constants ─────────────────────────────────────────────────────────────────

const SERVICE_TABS = [
  { key: 'translation', label: 'Translation' },
  { key: 'interpretation', label: 'Interpretation' },
  { key: 'simultaneous', label: 'Simultaneous' },
  { key: 'notary', label: 'Notary' },
  { key: 'livescan', label: 'Live Scan' },
  { key: 'document_assistance', label: 'Document Services' },
  { key: 'general', label: 'General' },
] as const

const LANG_LABELS: Record<string, string> = {
  default: 'Default', korean: 'Korean', spanish: 'Spanish',
  japanese: 'Japanese', arabic: 'Arabic', farsi: 'Farsi', exotic: 'Exotic/Rare',
}

function langLabel(key: string) {
  return LANG_LABELS[key] ?? key.replace(/_/g, ' ')
}

function displayValue(entry: PricingEntry): string {
  if (entry.value_numeric != null) {
    const prefix = ['word', 'page', 'hour', 'per_act', 'per_card', 'flat', 'custom'].includes(entry.unit ?? '') ? '$' : ''
    const suffix = entry.unit ? ` / ${entry.unit}` : ''
    return `${prefix}${Number(entry.value_numeric).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 4 })}${suffix}`
  }
  if (entry.value_text) return entry.value_text.length > 80 ? entry.value_text.substring(0, 77) + '…' : entry.value_text
  return '—'
}

// ── Editable Row ──────────────────────────────────────────────────────────────

function EditableRow({ entry, onSave, onDelete }: {
  entry: PricingEntry
  onSave: (id: string, updates: Partial<PricingEntry>) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [valNum, setValNum] = useState(entry.value_numeric != null ? String(entry.value_numeric) : '')
  const [valText, setValText] = useState(entry.value_text ?? '')
  const [notes, setNotes] = useState(entry.notes ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    await onSave(entry.id, {
      value_numeric: valNum !== '' ? Number(valNum) : null,
      value_text: valText || null,
      notes: notes || null,
    })
    setSaving(false)
    setEditing(false)
  }

  function cancel() {
    setValNum(entry.value_numeric != null ? String(entry.value_numeric) : '')
    setValText(entry.value_text ?? '')
    setNotes(entry.notes ?? '')
    setEditing(false)
  }

  const isNumeric = entry.value_numeric != null || entry.value_text == null

  return (
    <tr className="border-t border-gray-100 hover:bg-gray-50">
      <td className="px-4 py-2.5 text-sm text-gray-700">{langLabel(entry.language_key)}</td>
      <td className="px-4 py-2.5 text-sm text-gray-600">{entry.label}</td>
      <td className="px-4 py-2.5 text-sm text-right">
        {editing ? (
          <Input
            type={isNumeric ? 'number' : 'text'}
            step="any"
            value={isNumeric ? valNum : valText}
            onChange={e => isNumeric ? setValNum(e.target.value) : setValText(e.target.value)}
            className="w-28 h-7 text-right text-sm ml-auto"
          />
        ) : (
          <span className={cn('font-mono text-sm', !entry.value_numeric && !entry.value_text && 'text-amber-500 italic font-normal')}>
            {!entry.value_numeric && !entry.value_text ? 'Quote required' : displayValue(entry)}
          </span>
        )}
      </td>
      <td className="px-4 py-2.5 text-sm text-gray-400">{entry.unit ?? '—'}</td>
      <td className="px-4 py-2.5 text-center">
        <span className={cn('text-xs px-1.5 py-0.5 rounded', entry.is_customer_facing ? 'bg-blue-50 text-blue-700' : 'bg-gray-50 text-gray-500')}>
          {entry.is_customer_facing ? 'Customer' : 'Internal'}
        </span>
      </td>
      <td className="px-4 py-2.5 text-xs text-gray-400 max-w-[180px] truncate">
        {editing ? (
          <Input value={notes} onChange={e => setNotes(e.target.value)} className="h-7 text-xs" placeholder="Notes" />
        ) : (notes || '—')}
      </td>
      <td className="px-4 py-2.5">
        <span className={cn('inline-flex items-center gap-1 text-xs', entry.status === 'approved' ? 'text-green-600' : 'text-amber-500')}>
          {entry.status === 'approved' ? <Check className="h-3 w-3" /> : null}
          {entry.status}
        </span>
      </td>
      <td className="px-4 py-2.5 text-right">
        {editing ? (
          <div className="flex items-center justify-end gap-1">
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5 text-green-600" />}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={cancel}><X className="h-3.5 w-3.5" /></Button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-1">
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /></Button>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-red-400 hover:text-red-600" onClick={() => onDelete(entry.id)}><X className="h-3.5 w-3.5" /></Button>
          </div>
        )}
      </td>
    </tr>
  )
}

// ── Add Row ───────────────────────────────────────────────────────────────────

function AddRow({ serviceType, onAdd }: { serviceType: string; onAdd: (entry: Omit<PricingEntry, 'id' | 'status' | 'updated_at'>) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState('default')
  const [key, setKey] = useState('')
  const [label, setLabel] = useState('')
  const [val, setVal] = useState('')
  const [unit, setUnit] = useState('')
  const [isCust, setIsCust] = useState(true)
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!key || !label) return
    setSaving(true)
    await onAdd({
      service_type: serviceType, language_key: lang, pricing_key: key, label,
      value_numeric: val !== '' && !isNaN(Number(val)) ? Number(val) : null,
      value_text: isNaN(Number(val)) ? val || null : null,
      unit: unit || null, is_customer_facing: isCust, notes: null,
    })
    setSaving(false)
    setOpen(false)
    setKey(''); setLabel(''); setVal(''); setUnit('')
  }

  if (!open) return (
    <tr className="border-t border-gray-100">
      <td colSpan={8} className="px-4 py-2">
        <Button size="sm" variant="ghost" className="text-blue-600 h-7 gap-1" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Add entry
        </Button>
      </td>
    </tr>
  )

  return (
    <tr className="border-t border-gray-100 bg-blue-50/40">
      <td className="px-2 py-2">
        <Input placeholder="default" value={lang} onChange={e => setLang(e.target.value)} className="h-7 text-xs w-28" />
      </td>
      <td className="px-2 py-2">
        <div className="flex gap-1">
          <Input placeholder="pricing_key" value={key} onChange={e => setKey(e.target.value)} className="h-7 text-xs w-28" />
          <Input placeholder="Label" value={label} onChange={e => setLabel(e.target.value)} className="h-7 text-xs flex-1" />
        </div>
      </td>
      <td className="px-2 py-2">
        <Input placeholder="value" value={val} onChange={e => setVal(e.target.value)} className="h-7 text-xs w-24 text-right" />
      </td>
      <td className="px-2 py-2">
        <Input placeholder="word/hour/…" value={unit} onChange={e => setUnit(e.target.value)} className="h-7 text-xs w-20" />
      </td>
      <td className="px-2 py-2">
        <label className="flex items-center gap-1 text-xs cursor-pointer">
          <input type="checkbox" checked={isCust} onChange={e => setIsCust(e.target.checked)} className="accent-[#1a1a2e]" />
          Customer
        </label>
      </td>
      <td colSpan={2} />
      <td className="px-2 py-2">
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={save} disabled={saving || !key || !label}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5 text-green-600" />}
          </Button>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setOpen(false)}><X className="h-3.5 w-3.5" /></Button>
        </div>
      </td>
    </tr>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function PricingPage() {
  const [activeTab, setActiveTab] = useState<string>('translation')
  const [entries, setEntries] = useState<PricingEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [showAll, setShowAll] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})

  const reload = useCallback(async () => {
    const res = await fetch('/api/admin/pricing')
    if (res.ok) setEntries(await res.json())
    setLoading(false)
  }, [])

  useEffect(() => { reload() }, [reload])

  async function handleSave(id: string, updates: Partial<PricingEntry>) {
    await fetch(`/api/admin/pricing/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    })
    setEntries(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e))
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this pricing entry?')) return
    await fetch(`/api/admin/pricing/${id}`, { method: 'DELETE' })
    setEntries(prev => prev.filter(e => e.id !== id))
  }

  async function handleAdd(entry: Omit<PricingEntry, 'id' | 'status' | 'updated_at'>) {
    const res = await fetch('/api/admin/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...entry, status: 'approved' }),
    })
    if (res.ok) {
      const added = await res.json()
      setEntries(prev => [...prev, added])
    }
  }

  const tabEntries = entries.filter(e => e.service_type === activeTab && (showAll || e.is_customer_facing))

  // Group by language_key
  const groups: Record<string, PricingEntry[]> = {}
  for (const e of tabEntries) {
    if (!groups[e.language_key]) groups[e.language_key] = []
    groups[e.language_key].push(e)
  }
  // Sort: default first, then alphabetical
  const sortedGroups = Object.keys(groups).sort((a, b) => {
    if (a === 'default') return -1
    if (b === 'default') return 1
    return a.localeCompare(b)
  })

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1a1a2e]">Pricing &amp; Services</h1>
          <p className="text-sm text-gray-500 mt-1">Master pricing database — all rates in one place</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} className="accent-[#1a1a2e]" />
            Show internal costs
          </label>
          <Link href="/admin/setup">
            <Button size="sm" variant="outline">Setup Wizard</Button>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 mb-6 overflow-x-auto">
        {SERVICE_TABS.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn('px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px whitespace-nowrap', activeTab === tab.key ? 'border-[#1a1a2e] text-[#1a1a2e]' : 'border-transparent text-gray-500 hover:text-gray-700')}
          >
            {tab.label}
            {entries.filter(e => e.service_type === tab.key).length > 0 && (
              <span className="ml-1.5 text-xs text-gray-400">
                ({entries.filter(e => e.service_type === tab.key && e.is_customer_facing).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {tabEntries.length === 0 ? (
        <div className="bg-white rounded-lg border border-dashed border-gray-300 p-12 text-center">
          <p className="text-gray-400 mb-4">No pricing entries for this service yet.</p>
          <Link href="/admin/setup">
            <Button size="sm" variant="outline">Complete Setup Wizard →</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedGroups.map(langKey => {
            const groupEntries = groups[langKey]
            const isExpanded = expandedGroups[langKey] !== false // default open
            return (
              <div key={langKey} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
                  onClick={() => setExpandedGroups(prev => ({ ...prev, [langKey]: !isExpanded }))}
                >
                  <span className="text-sm font-medium text-gray-700">{langLabel(langKey)}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">{groupEntries.length} {groupEntries.length === 1 ? 'rate' : 'rates'}</span>
                    {isExpanded ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
                  </div>
                </button>
                {isExpanded && (
                  <table className="w-full text-sm">
                    <thead className="border-b border-gray-100">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 w-28">Language</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Rate / Setting</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500">Value</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Unit</th>
                        <th className="px-4 py-2 text-center text-xs font-medium text-gray-500">Type</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Notes</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Status</th>
                        <th className="px-4 py-2 w-20" />
                      </tr>
                    </thead>
                    <tbody>
                      {groupEntries.map(e => (
                        <EditableRow key={e.id} entry={e} onSave={handleSave} onDelete={handleDelete} />
                      ))}
                      <AddRow serviceType={activeTab} onAdd={handleAdd} />
                    </tbody>
                  </table>
                )}
              </div>
            )
          })}

          {/* Add entry for new language group */}
          {tabEntries.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <tbody>
                  <AddRow serviceType={activeTab} onAdd={handleAdd} />
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {entries.length === 0 && (
        <div className="mt-8 p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-sm text-amber-800">
            No pricing has been entered yet. <Link href="/admin/setup" className="font-medium underline">Complete the Business Setup Wizard</Link> to add your rates, or add entries directly above.
          </p>
        </div>
      )}
    </div>
  )
}
