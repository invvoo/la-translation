'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  FileText, Mic, Layers, Stamp, Fingerprint, BookOpen, DollarSign, Users,
  ChevronDown, ChevronUp, Check, Loader2, Plus, Trash2, AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ── Types ────────────────────────────────────────────────────────────────────

type SectionStatus = 'pending' | 'in_progress' | 'done'

interface WizardSection {
  section_key: string
  status: SectionStatus
  updated_at: string
}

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
}

type PricingMap = Record<string, Record<string, Record<string, PricingEntry>>>
// service_type -> language_key -> pricing_key -> entry

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildPricingMap(entries: PricingEntry[]): PricingMap {
  const map: PricingMap = {}
  for (const e of entries) {
    if (!map[e.service_type]) map[e.service_type] = {}
    if (!map[e.service_type][e.language_key]) map[e.service_type][e.language_key] = {}
    map[e.service_type][e.language_key][e.pricing_key] = e
  }
  return map
}

function getVal(map: PricingMap, svc: string, lang: string, key: string): string {
  return String(map[svc]?.[lang]?.[key]?.value_numeric ?? map[svc]?.[lang]?.[key]?.value_text ?? '')
}

// ── Auto-save hook ────────────────────────────────────────────────────────────

function useSaveEntry(onDone?: () => void) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const timer = useRef<NodeJS.Timeout | null>(null)

  const save = useCallback(async (entry: Omit<PricingEntry, 'id' | 'status' | 'notes'> & { value_numeric?: number | null; value_text?: string | null; notes?: string | null }) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      setSaving(true)
      try {
        await fetch('/api/admin/pricing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...entry, status: 'approved' }),
        })
        setSaved(true)
        setTimeout(() => setSaved(false), 2000)
        onDone?.()
      } finally {
        setSaving(false)
      }
    }, 800)
  }, [onDone])

  return { save, saving, saved }
}

// ── Section status badge ──────────────────────────────────────────────────────

function StatusBadge({ status }: { status: SectionStatus }) {
  if (status === 'done') return <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5"><Check className="h-3 w-3" /> Done</span>
  if (status === 'in_progress') return <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5"><Loader2 className="h-3 w-3" /> In Progress</span>
  return <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-50 border border-gray-200 rounded-full px-2 py-0.5"><AlertCircle className="h-3 w-3" /> Pending</span>
}

// ── Shared price-row component ────────────────────────────────────────────────

interface PriceFieldProps {
  svc: string; lang: string; pkey: string; label: string
  unit?: string; placeholder?: string
  map: PricingMap; onSave: ReturnType<typeof useSaveEntry>['save']
  isCustomerFacing?: boolean
}

function PriceField({ svc, lang, pkey, label, unit, placeholder = '—', map, onSave, isCustomerFacing = true }: PriceFieldProps) {
  const existing = map[svc]?.[lang]?.[pkey]
  const [val, setVal] = useState(existing ? String(existing.value_numeric ?? existing.value_text ?? '') : '')

  const handleBlur = () => {
    if (val === '' && !existing) return
    onSave({
      service_type: svc, language_key: lang, pricing_key: pkey,
      label, unit: unit ?? null,
      value_numeric: val !== '' && !isNaN(Number(val)) ? Number(val) : null,
      value_text: isNaN(Number(val)) ? val : null,
      is_customer_facing: isCustomerFacing,
    })
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-gray-500">{label}</label>
      <div className="relative">
        {unit === 'dollar' && <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>}
        <Input
          type="text"
          value={val}
          onChange={e => setVal(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          className={cn('h-8 text-sm', unit === 'dollar' && 'pl-5')}
        />
      </div>
    </div>
  )
}

// ── Translation Pricing Section ───────────────────────────────────────────────

const DEFAULT_TRANS_LANGS = ['default', 'korean', 'spanish', 'japanese', 'arabic', 'farsi', 'exotic']
const LANG_LABELS: Record<string, string> = {
  default: 'Default (all languages)', korean: 'Korean', spanish: 'Spanish',
  japanese: 'Japanese', arabic: 'Arabic', farsi: 'Farsi / Persian',
  exotic: 'Exotic / Rare Languages',
}

function TranslationPricingSection({ map, onSave, onMarkDone }: { map: PricingMap; onSave: ReturnType<typeof useSaveEntry>['save']; onMarkDone: () => void }) {
  const [langs, setLangs] = useState<string[]>(DEFAULT_TRANS_LANGS)
  const [newLang, setNewLang] = useState('')

  function addLang() {
    const key = newLang.trim().toLowerCase().replace(/\s+/g, '_')
    if (!key || langs.includes(key)) return
    setLangs(l => [...l, key])
    setNewLang('')
  }

  return (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-800">
        Set a default rate for all languages, then add exceptions only where needed. All fields are optional.
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-50">
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200 min-w-[160px]">Language</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Std Rate</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Unit</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Court Rate</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Min Charge</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Std Days</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Court Days</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Rush %</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200">Notes</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200 min-w-[120px]">Priority Vendor</th>
              <th className="px-3 py-2 border border-gray-200 w-8"></th>
            </tr>
          </thead>
          <tbody>
            {langs.map(lang => (
              <TransLangRow key={lang} lang={lang} langLabel={LANG_LABELS[lang] ?? lang} map={map} onSave={onSave}
                canDelete={lang !== 'default'} onDelete={() => setLangs(l => l.filter(x => x !== lang))} />
            ))}
            <tr>
              <td colSpan={11} className="border border-gray-200 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Input placeholder="Add language (e.g., Vietnamese)" value={newLang} onChange={e => setNewLang(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addLang()} className="h-7 text-xs w-48" />
                  <Button size="sm" variant="ghost" className="h-7 gap-1 text-blue-600" onClick={addLang}><Plus className="h-3.5 w-3.5" /> Add</Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <h4 className="text-sm font-medium text-gray-700 mb-3">Additional Fees</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { k: 'uscis_cert_fee', l: 'USCIS Cert Fee' },
            { k: 'notarization_fee', l: 'Notarization Fee' },
            { k: 'additional_copy_fee', l: 'Additional Copy' },
            { k: 'mailing_fee', l: 'Mailing Fee' },
          ].map(({ k, l }) => (
            <PriceField key={k} svc="translation" lang="default" pkey={k} label={l} unit="dollar" map={map} onSave={onSave} />
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button size="sm" onClick={onMarkDone} className="bg-[#1a1a2e] hover:bg-[#2a2a4e]">Mark Section Done</Button>
      </div>
    </div>
  )
}

function TransLangRow({ lang, langLabel, map, onSave, canDelete, onDelete }: {
  lang: string; langLabel: string; map: PricingMap
  onSave: ReturnType<typeof useSaveEntry>['save']; canDelete: boolean; onDelete: () => void
}) {
  function field(pkey: string, unit?: string) {
    const existing = map['translation']?.[lang]?.[pkey]
    return { pkey, existing, unit, initialVal: existing ? String(existing.value_numeric ?? existing.value_text ?? '') : '' }
  }

  const fields = [
    field('standard_rate', 'dollar'), field('unit', 'text'), field('court_rate', 'dollar'),
    field('minimum_charge', 'dollar'), field('turnaround_days', 'number'), field('court_turnaround_days', 'number'),
    field('rush_percent', 'number'), field('notes', 'text'),
  ]

  return (
    <tr className="hover:bg-gray-50">
      <td className="border border-gray-200 px-3 py-2">
        <span className={cn('text-sm font-medium', lang === 'default' ? 'text-[#1a1a2e]' : 'text-gray-800')}>{langLabel}</span>
      </td>
      {fields.map(({ pkey, unit: fieldUnit, initialVal }) => (
        <td key={pkey} className="border border-gray-200 px-2 py-1">
          <InlineField initialVal={initialVal} onBlur={val => {
            if (val === '' && !map['translation']?.[lang]?.[pkey]) return
            onSave({
              service_type: 'translation', language_key: lang, pricing_key: pkey,
              label: `${langLabel} — ${pkey.replace(/_/g, ' ')}`,
              unit: null,
              value_numeric: val !== '' && !isNaN(Number(val)) ? Number(val) : null,
              value_text: isNaN(Number(val)) ? val || null : null,
              is_customer_facing: true,
            })
          }} placeholder="" type={fieldUnit === 'dollar' || fieldUnit === 'number' ? 'number' : 'text'} />
        </td>
      ))}
      <td className="border border-gray-200 px-2 py-1">
        <InlineField
          initialVal={map['translation']?.[lang]?.['preferred_vendor']?.value_text ?? ''}
          onBlur={val => {
            if (val === '' && !map['translation']?.[lang]?.['preferred_vendor']) return
            onSave({ service_type: 'translation', language_key: lang, pricing_key: 'preferred_vendor', label: `${langLabel} — preferred vendor`, unit: null, value_numeric: null, value_text: val || null, is_customer_facing: false })
          }}
          placeholder="" type="text"
        />
      </td>
      <td className="border border-gray-200 px-2 py-1">
        {canDelete && (
          <button onClick={onDelete} className="text-gray-300 hover:text-red-500 transition-colors">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </td>
    </tr>
  )
}

function InlineField({ initialVal, onBlur, placeholder = '', type = 'text' }: { initialVal: string; onBlur: (val: string) => void; placeholder?: string; type?: string }) {
  const [val, setVal] = useState(initialVal)
  useEffect(() => setVal(initialVal), [initialVal])
  return (
    <Input
      type={type}
      value={val}
      onChange={e => setVal(e.target.value)}
      onBlur={() => onBlur(val)}
      placeholder={placeholder}
      className="h-7 text-sm text-gray-900 border border-gray-300 bg-white focus:border-blue-400 focus:ring-1 focus:ring-blue-200 px-2 w-full min-w-[60px] rounded"
      step="any"
    />
  )
}

// ── Interpretation Pricing Section ────────────────────────────────────────────

const DEFAULT_INTERP_LANGS = ['default', 'korean', 'spanish', 'japanese', 'arabic', 'farsi']

function InterpretationSection({ map, onSave, onMarkDone }: { map: PricingMap; onSave: ReturnType<typeof useSaveEntry>['save']; onMarkDone: () => void }) {
  const [langs, setLangs] = useState<string[]>(DEFAULT_INTERP_LANGS)
  const [newLang, setNewLang] = useState('')
  const [policy, setPolicy] = useState('')
  const policyLoaded = useRef(false)

  useEffect(() => {
    if (!policyLoaded.current) {
      const existing = map['interpretation']?.['default']?.['cancellation_policy']?.value_text ?? ''
      if (!existing) {
        fetch('/api/admin/settings/system').then(r => r.json()).then((settings: Array<{key: string; value: string}>) => {
          const p = settings.find(s => s.key === 'cancellation_policy_interpretation')?.value ?? 'Cancellations within 24 hours are charged 100% of the applicable booked interpretation fee.'
          setPolicy(p)
        }).catch(() => setPolicy('Cancellations within 24 hours are charged 100% of the applicable booked interpretation fee.'))
      } else {
        setPolicy(existing)
      }
      policyLoaded.current = true
    }
  }, [map])

  function addLang() {
    const key = newLang.trim().toLowerCase().replace(/\s+/g, '_')
    if (!key || langs.includes(key)) return
    setLangs(l => [...l, key])
    setNewLang('')
  }

  const interpFields = [
    { k: 'standard_hourly', l: 'Std /hr' }, { k: 'court_hourly', l: 'Court /hr' },
    { k: 'min_hours', l: 'Min Hrs' }, { k: 'remote_rate', l: 'Remote /hr' },
    { k: 'inperson_rate', l: 'In-Person /hr' }, { k: 'half_day_rate', l: 'Half-Day' },
    { k: 'full_day_rate', l: 'Full-Day' }, { k: 'overtime_rate', l: 'Overtime /hr' },
    { k: 'travel_mileage', l: '$/mile' },
  ]

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-50">
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200 min-w-[160px]">Language</th>
              {interpFields.map(f => (
                <th key={f.k} className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200 whitespace-nowrap">{f.l}</th>
              ))}
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200 min-w-[120px]">Priority Vendor</th>
              <th className="px-3 py-2 border border-gray-200 w-8"></th>
            </tr>
          </thead>
          <tbody>
            {langs.map(lang => (
              <tr key={lang} className="hover:bg-gray-50">
                <td className="border border-gray-200 px-3 py-2">
                  <span className={cn('text-sm font-medium', lang === 'default' ? 'text-[#1a1a2e]' : 'text-gray-800')}>{LANG_LABELS[lang] ?? lang}</span>
                </td>
                {interpFields.map(f => (
                  <td key={f.k} className="border border-gray-200 px-2 py-1">
                    <InlineField
                      initialVal={map['interpretation']?.[lang]?.[f.k] ? String(map['interpretation'][lang][f.k].value_numeric ?? '') : ''}
                      onBlur={val => {
                        if (val === '' && !map['interpretation']?.[lang]?.[f.k]) return
                        onSave({ service_type: 'interpretation', language_key: lang, pricing_key: f.k, label: `${LANG_LABELS[lang] ?? lang} — ${f.l}`, unit: 'hour', value_numeric: val !== '' ? Number(val) || null : null, value_text: null, is_customer_facing: true })
                      }}
                      placeholder="" type="number"
                    />
                  </td>
                ))}
                <td className="border border-gray-200 px-2 py-1">
                  <InlineField
                    initialVal={map['interpretation']?.[lang]?.['preferred_vendor']?.value_text ?? ''}
                    onBlur={val => {
                      if (val === '' && !map['interpretation']?.[lang]?.['preferred_vendor']) return
                      onSave({ service_type: 'interpretation', language_key: lang, pricing_key: 'preferred_vendor', label: `${LANG_LABELS[lang] ?? lang} — preferred vendor`, unit: null, value_numeric: null, value_text: val || null, is_customer_facing: false })
                    }}
                    placeholder="" type="text"
                  />
                </td>
                <td className="border border-gray-200 px-2 py-1">
                  {lang !== 'default' && (
                    <button onClick={() => setLangs(l => l.filter(x => x !== lang))} className="text-gray-300 hover:text-red-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            <tr>
              <td colSpan={interpFields.length + 3} className="border border-gray-200 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Input placeholder="Add language exception" value={newLang} onChange={e => setNewLang(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addLang()} className="h-7 text-xs w-48" />
                  <Button size="sm" variant="ghost" className="h-7 gap-1 text-blue-600" onClick={addLang}><Plus className="h-3.5 w-3.5" /> Add</Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 block mb-2">Cancellation Policy</label>
        <textarea
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a1a2e] resize-none"
          rows={3}
          value={policy}
          onChange={e => setPolicy(e.target.value)}
          onBlur={() => {
            if (policy) onSave({ service_type: 'interpretation', language_key: 'default', pricing_key: 'cancellation_policy', label: 'Cancellation Policy', unit: null, value_numeric: null, value_text: policy, is_customer_facing: true })
          }}
        />
      </div>

      <div className="flex justify-end">
        <Button size="sm" onClick={onMarkDone} className="bg-[#1a1a2e] hover:bg-[#2a2a4e]">Mark Section Done</Button>
      </div>
    </div>
  )
}

// ── Simultaneous Section ──────────────────────────────────────────────────────

function SimultaneousSection({ map, onSave, onMarkDone }: { map: PricingMap; onSave: ReturnType<typeof useSaveEntry>['save']; onMarkDone: () => void }) {
  function f(pkey: string) {
    return map['simultaneous']?.['default']?.[pkey] ? String(map['simultaneous']['default'][pkey].value_numeric ?? '') : ''
  }

  const rateFields = [
    { k: 'standard_hourly', l: 'Std /hr per interpreter' }, { k: 'court_hourly', l: 'Court /hr per interpreter' },
    { k: 'half_day_rate', l: 'Half-Day per interpreter' }, { k: 'full_day_rate', l: 'Full-Day per interpreter' },
    { k: 'min_hours', l: 'Minimum Hours' },
  ]
  const equipFields = [
    { k: 'equipment_package_rate', l: 'Package Rate' }, { k: 'receivers_included', l: 'Receivers Included (qty)' },
    { k: 'additional_receiver_rate', l: 'Additional Receiver' }, { k: 'transmitter_rate', l: 'Transmitter' },
  ]
  const techFields = [
    { k: 'technician_hourly', l: 'Technician /hr' }, { k: 'technician_min_hours', l: 'Technician Min Hrs' },
    { k: 'delivery_setup_fee', l: 'Delivery & Setup' }, { k: 'technician_travel', l: 'Travel Fee' },
  ]

  function saveField(pkey: string, label: string, val: string) {
    if (val === '' && !map['simultaneous']?.['default']?.[pkey]) return
    onSave({ service_type: 'simultaneous', language_key: 'default', pricing_key: pkey, label, unit: 'hour', value_numeric: val !== '' ? Number(val) || null : null, value_text: null, is_customer_facing: true })
  }

  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
        <strong>Business rules:</strong> Simultaneous interpretation requires a minimum of 2 interpreters. Equipment rental requires a technician.
      </div>

      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-3">Interpreter Rates</h4>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {rateFields.map(({ k, l }) => (
            <div key={k} className="flex flex-col gap-1">
              <label className="text-xs text-gray-500">{l}</label>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
                <InlineField initialVal={f(k)} onBlur={val => saveField(k, l, val)} placeholder="" type="number" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-3">Equipment Rental</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {equipFields.map(({ k, l }) => (
            <div key={k} className="flex flex-col gap-1">
              <label className="text-xs text-gray-500">{l}</label>
              <InlineField initialVal={f(k)} onBlur={val => saveField(k, l, val)} placeholder="" type="number" />
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-3">Technician</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {techFields.map(({ k, l }) => (
            <div key={k} className="flex flex-col gap-1">
              <label className="text-xs text-gray-500">{l}</label>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
                <InlineField initialVal={f(k)} onBlur={val => saveField(k, l, val)} placeholder="" type="number" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button size="sm" onClick={onMarkDone} className="bg-[#1a1a2e] hover:bg-[#2a2a4e]">Mark Section Done</Button>
      </div>
    </div>
  )
}

// ── Notary / LiveScan / Doc Assistance tabs ───────────────────────────────────

function NotaryLivescanSection({ map, onSave, onMarkDone }: { map: PricingMap; onSave: ReturnType<typeof useSaveEntry>['save']; onMarkDone: () => void }) {
  const [activeTab, setActiveTab] = useState<'notary' | 'livescan' | 'document_assistance'>('notary')

  const tabs = [
    { k: 'notary' as const, l: 'Notary' },
    { k: 'livescan' as const, l: 'Live Scan' },
    { k: 'document_assistance' as const, l: 'Document Assistance' },
  ]

  function f(svc: string, pkey: string) {
    return map[svc]?.['default']?.[pkey] ? String(map[svc]['default'][pkey].value_numeric ?? '') : ''
  }

  function saveF(svc: string, pkey: string, label: string, val: string) {
    if (val === '' && !map[svc]?.['default']?.[pkey]) return
    onSave({ service_type: svc as never, language_key: 'default', pricing_key: pkey, label, unit: 'flat', value_numeric: val !== '' ? Number(val) || null : null, value_text: null, is_customer_facing: true })
  }

  const notaryFields = [
    { k: 'per_act_fee', l: 'Per Notarial Act' }, { k: 'per_signature_fee', l: 'Per Signature/Stamp' },
    { k: 'mobile_base_rate', l: 'Mobile Notary Base' }, { k: 'mobile_max_rate', l: 'Mobile Notary Max' },
    { k: 'loan_signing_fee', l: 'Loan Signing' }, { k: 'after_hours_fee', l: 'After Hours Fee' },
    { k: 'waiting_fee_per_hour', l: 'Waiting Fee /hr' }, { k: 'apostille_first', l: 'Apostille — First' },
    { k: 'apostille_additional', l: 'Apostille — Each Additional' },
  ]

  const livescanFields = [
    { k: 'rolling_fee', l: 'Rolling Fee (our fee)' }, { k: 'doj_fee', l: 'DOJ Fee (pass-through)' },
    { k: 'fbi_fee', l: 'FBI Fee (pass-through)' }, { k: 'ink_fingerprint_fee', l: 'Ink Fingerprinting' },
    { k: 'additional_card_fee', l: 'Additional Card' }, { k: 'mobile_fee', l: 'Mobile Service' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-gray-200">
        {tabs.map(t => (
          <button key={t.k} onClick={() => setActiveTab(t.k)}
            className={cn('px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px', activeTab === t.k ? 'border-[#1a1a2e] text-[#1a1a2e]' : 'border-transparent text-gray-500 hover:text-gray-700')}>
            {t.l}
          </button>
        ))}
      </div>

      {activeTab === 'notary' && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {notaryFields.map(({ k, l }) => (
            <div key={k} className="flex flex-col gap-1">
              <label className="text-xs text-gray-500">{l}</label>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
                <input type="number" step="any" defaultValue={f('notary', k)} placeholder=""
                  onBlur={e => saveF('notary', k, l, e.target.value)}
                  className="w-full h-8 pl-5 pr-3 text-sm text-gray-900 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1a1a2e]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'livescan' && (
        <div>
          <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-800 mb-4">
            Enter DOJ and FBI fees as pass-through amounts. These are government fees, not our revenue.
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {livescanFields.map(({ k, l }) => (
              <div key={k} className="flex flex-col gap-1">
                <label className="text-xs text-gray-500">{l}</label>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
                  <input type="number" step="any" defaultValue={f('livescan', k)} placeholder=""
                    onBlur={e => saveF('livescan', k, l, e.target.value)}
                    className="w-full h-8 pl-5 pr-3 text-sm text-gray-900 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1a1a2e]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'document_assistance' && (
        <DocAssistanceForm map={map} onSave={onSave} />
      )}

      <div className="flex justify-end">
        <Button size="sm" onClick={onMarkDone} className="bg-[#1a1a2e] hover:bg-[#2a2a4e]">Mark Section Done</Button>
      </div>
    </div>
  )
}

interface DocService {
  key: string; name: string; description: string; price: string; unit: string; notes: string
}

function DocAssistanceForm({ map, onSave }: { map: PricingMap; onSave: ReturnType<typeof useSaveEntry>['save'] }) {
  const defaultServices: DocService[] = [
    { key: 'document_preparation', name: 'Document Preparation', description: '', price: '', unit: 'flat', notes: '' },
    { key: 'document_assistance', name: 'Document Assistance', description: '', price: '', unit: 'flat', notes: '' },
    { key: 'court_form_assistance', name: 'Court Form Assistance', description: '', price: '', unit: 'flat', notes: '' },
    { key: 'court_filing', name: 'Court Filing', description: '', price: '', unit: 'flat', notes: '' },
    { key: 'electronic_filing', name: 'Electronic Filing', description: '', price: '', unit: 'flat', notes: '' },
    { key: 'apostille_assistance', name: 'Apostille Assistance', description: '', price: '', unit: 'flat', notes: '' },
  ]

  // Load existing from map
  const [services, setServices] = useState<DocService[]>(() => {
    return defaultServices.map(s => ({
      ...s,
      price: map['document_assistance']?.['default']?.[s.key]?.value_numeric != null ? String(map['document_assistance']['default'][s.key].value_numeric) : '',
      notes: map['document_assistance']?.['default']?.[s.key]?.notes ?? '',
    }))
  })

  function addService() {
    setServices(prev => [...prev, { key: `custom_${Date.now()}`, name: '', description: '', price: '', unit: 'flat', notes: '' }])
  }

  function saveService(svc: DocService) {
    if (!svc.name) return
    onSave({
      service_type: 'document_assistance', language_key: 'default', pricing_key: svc.key,
      label: svc.name, unit: svc.unit as never || 'flat',
      value_numeric: svc.price !== '' ? Number(svc.price) || null : null,
      value_text: svc.description || null,
      is_customer_facing: true,
    })
  }

  return (
    <div className="space-y-3">
      {services.map((svc, i) => (
        <div key={svc.key} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
          <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-gray-500">Service Name</label>
              <Input className="h-7 text-xs mt-1" value={svc.name} onChange={e => setServices(prev => prev.map((s, j) => j === i ? { ...s, name: e.target.value } : s))} onBlur={() => saveService(svc)} placeholder="Service name" />
            </div>
            <div>
              <label className="text-xs text-gray-500">Price</label>
              <div className="relative mt-1">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
                <Input className="h-7 text-xs pl-5" type="number" value={svc.price} onChange={e => setServices(prev => prev.map((s, j) => j === i ? { ...s, price: e.target.value } : s))} onBlur={() => saveService(svc)} placeholder="" />
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500">Description</label>
              <Input className="h-7 text-xs mt-1" value={svc.description} onChange={e => setServices(prev => prev.map((s, j) => j === i ? { ...s, description: e.target.value } : s))} onBlur={() => saveService(svc)} placeholder="Optional" />
            </div>
            <div>
              <label className="text-xs text-gray-500">Notes</label>
              <Input className="h-7 text-xs mt-1" value={svc.notes} onChange={e => setServices(prev => prev.map((s, j) => j === i ? { ...s, notes: e.target.value } : s))} onBlur={() => saveService(svc)} placeholder="Optional" />
            </div>
          </div>
          <button onClick={() => setServices(prev => prev.filter((_, j) => j !== i))} className="mt-5 text-gray-300 hover:text-red-500">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <Button size="sm" variant="ghost" className="text-blue-600 gap-1" onClick={addService}><Plus className="h-3.5 w-3.5" /> Add Service</Button>
    </div>
  )
}

// ── Vendor Quick Entry Section ────────────────────────────────────────────────

interface VendorRow {
  id?: string; name: string; languages: string; vendor_type: string
  phone: string; email: string; rate: string; rate_unit: string
  court_cert: string; notes: string; saving: boolean; saved: boolean
}

function VendorSection() {
  const [rows, setRows] = useState<VendorRow[]>([])
  const [existingTranslators, setExistingTranslators] = useState<VendorRow[]>([])
  const [pasteMode, setPasteMode] = useState(false)
  const [pasteText, setPasteText] = useState('')

  useEffect(() => {
    fetch('/api/admin/translators').then(r => r.ok ? r.json() : { translation_translators: [] }).then((data: { translation_translators?: Array<{ id: string; full_name: string; translation_language_pairs: string[]; vendor_type: string; phone: string; email: string; per_word_rate: number | null; hourly_rate: number | null; court_certified?: boolean }> }) => {
      const list = data.translation_translators ?? []
      setExistingTranslators((list).map(t => ({
        id: t.id, name: t.full_name,
        languages: (t.translation_language_pairs ?? []).join(', '),
        vendor_type: t.vendor_type ?? 'translator',
        phone: t.phone ?? '', email: t.email ?? '',
        rate: String(t.per_word_rate ?? t.hourly_rate ?? ''),
        rate_unit: t.per_word_rate ? 'per_word' : 'hourly',
        court_cert: t.court_certified ? 'yes' : 'no',
        notes: '', saving: false, saved: false,
      })))
    })
  }, [])

  function addRow() {
    setRows(prev => [...prev, { name: '', languages: '', vendor_type: 'translator', phone: '', email: '', rate: '', rate_unit: 'per_word', court_cert: 'unknown', notes: '', saving: false, saved: false }])
  }

  function updateRow(i: number, field: keyof VendorRow, val: string) {
    setRows(prev => prev.map((r, j) => j === i ? { ...r, [field]: val } : r))
  }

  async function saveRow(i: number) {
    const row = rows[i]
    if (!row.name.trim()) return
    setRows(prev => prev.map((r, j) => j === i ? { ...r, saving: true } : r))
    const body = {
      full_name: row.name.trim(),
      translation_language_pairs: row.languages ? row.languages.split(',').map(s => s.trim()).filter(Boolean) : [],
      vendor_type: row.vendor_type,
      phone: row.phone || null,
      email: row.email || `${row.name.toLowerCase().replace(/\s+/g, '.')}@placeholder.invalid`,
      per_word_rate: row.rate_unit === 'per_word' && row.rate ? Number(row.rate) : null,
      hourly_rate: row.rate_unit === 'hourly' && row.rate ? Number(row.rate) : null,
      court_certified: row.court_cert === 'yes',
      notes: row.notes || null,
      is_active: true,
    }
    try {
      const res = await fetch('/api/admin/translators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        setRows(prev => prev.map((r, j) => j === i ? { ...r, saving: false, saved: true } : r))
        setTimeout(() => setRows(prev => prev.map((r, j) => j === i ? { ...r, saved: false } : r)), 2000)
      }
    } catch {
      setRows(prev => prev.map((r, j) => j === i ? { ...r, saving: false } : r))
    }
  }

  function parsePaste() {
    const lines = pasteText.split('\n').filter(l => l.trim())
    const newRows: VendorRow[] = lines.map(line => {
      const parts = line.split(/[\t,]/).map(s => s.trim())
      return { name: parts[0] ?? '', languages: parts[1] ?? '', vendor_type: 'translator', phone: parts[2] ?? '', email: parts[3] ?? '', rate: parts[4] ?? '', rate_unit: 'per_word', court_cert: 'unknown', notes: '', saving: false, saved: false }
    })
    setRows(prev => [...prev, ...newRows])
    setPasteText('')
    setPasteMode(false)
  }

  const headerCls = 'px-3 py-2 text-left text-xs font-medium text-gray-600 border border-gray-200'
  const cellCls = 'border border-gray-200 px-2 py-1'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-600">Add vendors quickly. Only the name is required. All other fields are optional.</p>
        <Button size="sm" variant="outline" onClick={() => setPasteMode(!pasteMode)} className="text-xs">
          {pasteMode ? 'Cancel Paste' : 'Paste List'}
        </Button>
      </div>

      {pasteMode && (
        <div className="space-y-2">
          <p className="text-xs text-gray-500">Paste one vendor per line. Columns: Name, Languages, Phone, Email, Rate</p>
          <textarea className="w-full border border-gray-200 rounded-lg p-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1a1a2e]" rows={6} value={pasteText} onChange={e => setPasteText(e.target.value)} placeholder="Kim Myung-soo, Korean, 213-555-0001, kim@example.com, 0.15" />
          <Button size="sm" onClick={parsePaste}>Import Lines</Button>
        </div>
      )}

      {/* New rows entry */}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50">
                <th className={headerCls}>Name *</th>
                <th className={headerCls}>Language(s)</th>
                <th className={headerCls}>Type</th>
                <th className={headerCls}>Phone</th>
                <th className={headerCls}>Email</th>
                <th className={headerCls}>Rate</th>
                <th className={headerCls}>Unit</th>
                <th className={headerCls}>Certified?</th>
                <th className={headerCls}>Notes</th>
                <th className="px-3 py-2 border border-gray-200 w-20">Save</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="hover:bg-gray-50">
                  <td className={cellCls}><input className="w-full h-7 px-1.5 text-sm text-gray-900 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-300 min-w-[120px]" value={row.name} onChange={e => updateRow(i, 'name', e.target.value)} placeholder="Full name" /></td>
                  <td className={cellCls}><input className="w-full h-7 px-1.5 text-sm text-gray-900 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-300 min-w-[120px]" value={row.languages} onChange={e => updateRow(i, 'languages', e.target.value)} placeholder="Korean, English" /></td>
                  <td className={cellCls}>
                    <select className="h-7 text-sm text-gray-900 border border-gray-300 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-300" value={row.vendor_type} onChange={e => updateRow(i, 'vendor_type', e.target.value)}>
                      <option value="translator">Translator</option>
                      <option value="interpreter">Interpreter</option>
                      <option value="both">Both</option>
                      <option value="notary">Notary</option>
                    </select>
                  </td>
                  <td className={cellCls}><input className="w-full h-7 px-1.5 text-sm text-gray-900 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-300 min-w-[100px]" value={row.phone} onChange={e => updateRow(i, 'phone', e.target.value)} placeholder="" /></td>
                  <td className={cellCls}><input className="w-full h-7 px-1.5 text-sm text-gray-900 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-300 min-w-[140px]" value={row.email} onChange={e => updateRow(i, 'email', e.target.value)} placeholder="" /></td>
                  <td className={cellCls}><input className="w-20 h-7 px-1.5 text-sm text-gray-900 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-300" type="number" step="any" value={row.rate} onChange={e => updateRow(i, 'rate', e.target.value)} placeholder="" /></td>
                  <td className={cellCls}>
                    <select className="h-7 text-sm text-gray-900 border border-gray-300 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-300" value={row.rate_unit} onChange={e => updateRow(i, 'rate_unit', e.target.value)}>
                      <option value="per_word">per word</option>
                      <option value="hourly">hourly</option>
                      <option value="per_page">per page</option>
                    </select>
                  </td>
                  <td className={cellCls}>
                    <select className="h-7 text-sm text-gray-900 border border-gray-300 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-300" value={row.court_cert} onChange={e => updateRow(i, 'court_cert', e.target.value)}>
                      <option value="unknown">Unknown</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </td>
                  <td className={cellCls}><input className="w-full h-7 px-1.5 text-sm text-gray-900 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-300 min-w-[100px]" value={row.notes} onChange={e => updateRow(i, 'notes', e.target.value)} placeholder="" /></td>
                  <td className={cellCls}>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => saveRow(i)} disabled={row.saving || !row.name}>
                        {row.saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : row.saved ? <Check className="h-3.5 w-3.5 text-green-600" /> : 'Save'}
                      </Button>
                      <button onClick={() => setRows(prev => prev.filter((_, j) => j !== i))} className="text-gray-300 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Button size="sm" variant="ghost" className="text-blue-600 gap-1" onClick={addRow}><Plus className="h-3.5 w-3.5" /> Add Vendor Row</Button>

      {existingTranslators.length > 0 && (
        <div className="mt-6">
          <h4 className="text-sm font-medium text-gray-700 mb-2">Existing Vendors ({existingTranslators.length})</h4>
          <div className="text-xs text-gray-500 space-y-1">
            {existingTranslators.slice(0, 5).map(t => (
              <div key={t.id} className="flex items-center gap-3 py-1 border-b border-gray-100">
                <span className="font-medium text-gray-700 w-32 truncate">{t.name}</span>
                <span className="text-gray-400">{t.languages || 'No languages set'}</span>
                <span className="text-gray-400 capitalize">{t.vendor_type}</span>
              </div>
            ))}
            {existingTranslators.length > 5 && <p className="text-gray-400 pt-1">+{existingTranslators.length - 5} more — <a href="/admin/translators" className="text-blue-600 hover:underline">view all</a></p>}
          </div>
        </div>
      )}
    </div>
  )
}

// ── General Pricing Section ───────────────────────────────────────────────────

function GeneralSection({ map, onSave, onMarkDone }: { map: PricingMap; onSave: ReturnType<typeof useSaveEntry>['save']; onMarkDone: () => void }) {
  function f(pkey: string) {
    return map['general']?.['default']?.[pkey] ? String(map['general']['default'][pkey].value_numeric ?? map['general']['default'][pkey].value_text ?? '') : ''
  }

  const numericFields = [
    { k: 'print_copy_per_page', l: 'Print/Copy per page' },
    { k: 'scan_per_page', l: 'Scan per page' },
    { k: 'mailing_domestic', l: 'Mailing — Domestic' },
    { k: 'mailing_international', l: 'Mailing — International' },
    { k: 'deposit_percent', l: 'Deposit Required (%)' },
  ]

  const textFields = [
    { k: 'payment_terms', l: 'Payment Terms' },
    { k: 'accepted_payment_methods', l: 'Accepted Payment Methods' },
    { k: 'refund_policy', l: 'Refund Policy' },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {numericFields.map(({ k, l }) => (
          <div key={k} className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">{l}</label>
            <div className="relative">
              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
              <input type="number" step="any" defaultValue={f(k)} placeholder=""
                onBlur={e => {
                  const val = e.target.value
                  if (val === '' && !map['general']?.['default']?.[k]) return
                  onSave({ service_type: 'general', language_key: 'default', pricing_key: k, label: l, unit: 'flat', value_numeric: val !== '' ? Number(val) || null : null, value_text: null, is_customer_facing: true })
                }}
                className="w-full h-8 pl-5 pr-3 text-sm text-gray-900 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1a1a2e]" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        {textFields.map(({ k, l }) => (
          <div key={k}>
            <label className="text-sm text-gray-600 block mb-1">{l}</label>
            <textarea
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a1a2e] resize-none"
              rows={2}
              defaultValue={f(k)}
              placeholder="Optional — enter your policy here"
              onBlur={e => {
                const val = e.target.value
                if (val === '' && !map['general']?.['default']?.[k]) return
                onSave({ service_type: 'general', language_key: 'default', pricing_key: k, label: l, unit: null, value_numeric: null, value_text: val || null, is_customer_facing: true })
              }}
            />
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <Button size="sm" onClick={onMarkDone} className="bg-[#1a1a2e] hover:bg-[#2a2a4e]">Mark Section Done</Button>
      </div>
    </div>
  )
}

// ── Section config ────────────────────────────────────────────────────────────

const SECTIONS = [
  { key: 'translation_pricing', label: 'Translation Pricing', desc: 'Per-word/page rates, turnaround times, minimums', icon: FileText, priority: 1 },
  { key: 'interpretation_pricing', label: 'Interpretation Pricing', desc: 'Hourly rates, remote/in-person, minimum hours', icon: Mic, priority: 2 },
  { key: 'simultaneous', label: 'Simultaneous Interpretation', desc: 'Equipment rental, technician, multi-interpreter rates', icon: Layers, priority: 3 },
  { key: 'notary_pricing', label: 'Notary, Live Scan & Document Services', desc: 'Notary, apostille, fingerprinting, document assistance', icon: Stamp, priority: 4, combined: true },
  { key: 'vendor_directory', label: 'Preferred Vendors', desc: 'Enter translators and interpreters you work with', icon: Users, priority: 5 },
  { key: 'general_pricing', label: 'General Pricing & Policies', desc: 'Printing, mailing, payment terms, deposits', icon: DollarSign, priority: 6 },
]

// Map to filter pricing entries per section
function countEntries(entries: PricingEntry[], sectionKey: string): number {
  const svcMap: Record<string, string[]> = {
    translation_pricing: ['translation'],
    interpretation_pricing: ['interpretation'],
    simultaneous: ['simultaneous'],
    notary_pricing: ['notary', 'livescan', 'document_assistance'],
    general_pricing: ['general'],
    vendor_directory: [],
  }
  const svcs = svcMap[sectionKey] ?? []
  return entries.filter(e => svcs.includes(e.service_type)).length
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function SetupPage() {
  const [sections, setSections] = useState<WizardSection[]>([])
  const [entries, setEntries] = useState<PricingEntry[]>([])
  const [map, setMap] = useState<PricingMap>({})
  const [openSection, setOpenSection] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const saveTimer = useRef<NodeJS.Timeout | null>(null)

  const reload = useCallback(async () => {
    const [progRes, pricingRes] = await Promise.all([
      fetch('/api/admin/setup/progress'),
      fetch('/api/admin/pricing'),
    ])
    const [progData, pricingData] = await Promise.all([
      progRes.ok ? progRes.json() : [],
      pricingRes.ok ? pricingRes.json() : [],
    ])
    setSections(progData)
    setEntries(pricingData)
    setMap(buildPricingMap(pricingData))
    setLoading(false)
  }, [])

  useEffect(() => { reload() }, [reload])

  const save = useCallback(async (entry: Omit<PricingEntry, 'id' | 'status' | 'notes'> & { value_numeric?: number | null; value_text?: string | null; notes?: string | null }) => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    setSavingState('saving')
    saveTimer.current = setTimeout(async () => {
      await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...entry, status: 'approved' }),
      })
      setSavingState('saved')
      setTimeout(() => setSavingState('idle'), 2000)
      // Update local map
      setMap(prev => {
        const newMap = { ...prev }
        if (!newMap[entry.service_type]) newMap[entry.service_type] = {}
        if (!newMap[entry.service_type][entry.language_key]) newMap[entry.service_type][entry.language_key] = {}
        newMap[entry.service_type][entry.language_key][entry.pricing_key] = { ...entry, id: '', status: 'approved' } as PricingEntry
        return newMap
      })
    }, 800)
  }, [])

  async function markDone(sectionKey: string) {
    await fetch('/api/admin/setup/progress', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section_key: sectionKey, status: 'done' }),
    })
    setSections(prev => prev.map(s => s.section_key === sectionKey ? { ...s, status: 'done' } : s))
    setOpenSection(null)
  }

  async function markInProgress(sectionKey: string) {
    const current = sections.find(s => s.section_key === sectionKey)
    if (current?.status === 'pending') {
      await fetch('/api/admin/setup/progress', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section_key: sectionKey, status: 'in_progress' }),
      })
      setSections(prev => prev.map(s => s.section_key === sectionKey ? { ...s, status: 'in_progress' } : s))
    }
  }

  function toggleSection(key: string) {
    if (openSection === key) {
      setOpenSection(null)
    } else {
      setOpenSection(key)
      markInProgress(key)
    }
  }

  const doneCount = sections.filter(s => s.status === 'done').length
  const totalSections = SECTIONS.length
  const pct = totalSections > 0 ? Math.round((doneCount / totalSections) * 100) : 0

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <div className="p-8 max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1a1a2e]">Business Setup</h1>
          <p className="text-sm text-gray-500 mt-1">Fill in what you know. Everything can be updated later.</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          {savingState === 'saving' && <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</>}
          {savingState === 'saved' && <><Check className="h-3.5 w-3.5 text-green-600" /> Saved</>}
        </div>
      </div>

      {/* Progress bar */}
      <div className="bg-white rounded-lg border border-gray-200 p-5 mb-8">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">{doneCount} of {totalSections} sections complete</span>
          <span className="text-sm font-bold text-[#1a1a2e]">{pct}%</span>
        </div>
        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full bg-[#1a1a2e] rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
        {pct === 100 && (
          <p className="text-sm text-green-600 font-medium mt-2">All sections complete! Your pricing database is ready.</p>
        )}
      </div>

      {/* Section list */}
      <div className="space-y-3">
        {SECTIONS.map(sectionCfg => {
          const sectionStatus = sections.find(s => s.section_key === sectionCfg.key)?.status ?? 'pending'
          const isOpen = openSection === sectionCfg.key
          const entryCount = countEntries(entries, sectionCfg.key)
          const Icon = sectionCfg.icon

          return (
            <div key={sectionCfg.key} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <button
                className="w-full flex items-center gap-4 px-6 py-4 hover:bg-gray-50 transition-colors text-left"
                onClick={() => toggleSection(sectionCfg.key)}
              >
                <div className={cn('p-2 rounded-lg', sectionStatus === 'done' ? 'bg-green-100' : 'bg-gray-100')}>
                  <Icon className={cn('h-4 w-4', sectionStatus === 'done' ? 'text-green-600' : 'text-gray-500')} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-gray-900">{sectionCfg.label}</p>
                    <StatusBadge status={sectionStatus} />
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">{sectionCfg.desc}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {entryCount > 0 && (
                    <span className="text-xs text-gray-400">{entryCount} {entryCount === 1 ? 'entry' : 'entries'}</span>
                  )}
                  {isOpen ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-gray-100 px-6 py-6">
                  {sectionCfg.key === 'translation_pricing' && (
                    <TranslationPricingSection map={map} onSave={save} onMarkDone={() => markDone(sectionCfg.key)} />
                  )}
                  {sectionCfg.key === 'interpretation_pricing' && (
                    <InterpretationSection map={map} onSave={save} onMarkDone={() => markDone(sectionCfg.key)} />
                  )}
                  {sectionCfg.key === 'simultaneous' && (
                    <SimultaneousSection map={map} onSave={save} onMarkDone={() => markDone(sectionCfg.key)} />
                  )}
                  {sectionCfg.key === 'notary_pricing' && (
                    <NotaryLivescanSection map={map} onSave={save} onMarkDone={() => markDone(sectionCfg.key)} />
                  )}
                  {sectionCfg.key === 'vendor_directory' && (
                    <VendorSection />
                  )}
                  {sectionCfg.key === 'general_pricing' && (
                    <GeneralSection map={map} onSave={save} onMarkDone={() => markDone(sectionCfg.key)} />
                  )}
                  <div className="mt-4 pt-4 border-t border-gray-100 flex justify-start">
                    <Button size="sm" variant="ghost" className="text-gray-400 hover:text-gray-600 text-xs"
                      onClick={() => setOpenSection(null)}>
                      Skip for now
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-8 p-4 bg-blue-50 rounded-lg border border-blue-200">
        <p className="text-sm text-blue-800">
          <strong>Tip:</strong> You can fill in pricing gradually as you work. When a job comes in and you don&apos;t have a rate set, the system will show &quot;Quote required&quot; instead of using a wrong price.
        </p>
      </div>
    </div>
  )
}
