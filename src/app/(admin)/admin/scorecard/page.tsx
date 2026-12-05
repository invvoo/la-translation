'use client'

import { useEffect, useState, useCallback } from 'react'
import { DollarSign, TrendingUp, TrendingDown, AlertCircle, Users, Wallet, BarChart3, Loader2, Save, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const SERVICE_LABELS: Record<string, string> = {
  translation: 'Translation',
  interpretation: 'Interpretation',
  equipment_rental: 'Equipment Rental',
  notary: 'Notary / Apostille',
  transcription: 'Transcription',
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

function pct(n: number) {
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`
}

function monthLabel(m: string) {
  const [y, mo] = m.split('-')
  return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

function prevMonth(m: string) {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(y, mo - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function nextMonth(m: string) {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(y, mo, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

type ScoreData = {
  month: string
  revenue: { total: number; byService: { service: string; amount: number; count: number }[]; byClient: { name: string; amount: number; count: number }[] }
  cogs: { total: number }
  grossProfit: { total: number; margin: number; byService: { service: string; revenue: number; cogs: number; profit: number }[] }
  operatingExpenses: { total: number; categories: Record<string, number> }
  netOperatingProfit: number
  receivables: { total: number; count: number }
  payables: { total: number; count: number }
  breakEven: { revenue: number | null; fixedCosts: number; variableCostRatio: number }
  productivity: { name: string; jobs: number; revenue: number }[]
  operatingCash: number
}

type Expenses = { rent: number; payroll: number; utilities: number; marketing: number; other: number }

const EXPENSE_LABELS: Record<keyof Expenses, string> = {
  rent: 'Rent / Lease',
  payroll: 'Payroll & Benefits',
  utilities: 'Utilities & Telecom',
  marketing: 'Marketing & Ads',
  other: 'Other Overhead',
}

export default function ScorecardPage() {
  const [month, setMonth] = useState(currentMonth())
  const [data, setData] = useState<ScoreData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [expenses, setExpenses] = useState<Expenses>({ rent: 0, payroll: 0, utilities: 0, marketing: 0, other: 0 })
  const [cash, setCash] = useState('')

  const load = useCallback(async (m: string) => {
    setLoading(true)
    const res = await fetch(`/api/admin/scorecard?month=${m}`)
    if (res.ok) {
      const d: ScoreData = await res.json()
      setData(d)
      setExpenses(d.operatingExpenses.categories as Expenses)
      setCash(d.operatingCash > 0 ? String(d.operatingCash) : '')
    }
    setLoading(false)
  }, [])

  useEffect(() => { load(month) }, [month, load])

  async function save() {
    setSaving(true)
    await fetch('/api/admin/scorecard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month, expenses, operatingCash: parseFloat(cash) || 0 }),
    })
    await load(month)
    setSaving(false)
  }

  const isCurrentOrFuture = month >= currentMonth()

  return (
    <div className="p-6 max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1a1a2e]">Management Scorecard</h1>
          <p className="text-sm text-gray-500 mt-0.5">Monthly financial summary and operating metrics</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setMonth(prevMonth(month))} className="p-1.5 rounded-md border border-gray-200 hover:bg-gray-50 text-gray-600">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold text-[#1a1a2e] min-w-[140px] text-center">{monthLabel(month)}</span>
          <button onClick={() => setMonth(nextMonth(month))} disabled={isCurrentOrFuture} className="p-1.5 rounded-md border border-gray-200 hover:bg-gray-50 text-gray-600 disabled:opacity-30">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64 text-gray-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : !data ? (
        <div className="text-center text-gray-500 py-16">Failed to load data.</div>
      ) : (
        <>
          {/* Row 1: Top KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KpiCard icon={DollarSign} label="Total Revenue" value={fmt(data.revenue.total)} color="blue" />
            <KpiCard icon={TrendingUp} label="Gross Profit" value={fmt(data.grossProfit.total)}
              sub={`${data.grossProfit.margin.toFixed(1)}% margin`}
              color={data.grossProfit.total >= 0 ? 'green' : 'red'} />
            <KpiCard icon={TrendingDown} label="Net Op. Profit" value={fmt(data.netOperatingProfit)}
              color={data.netOperatingProfit >= 0 ? 'green' : 'red'} />
            <KpiCard icon={Wallet} label="Operating Cash" value={cash ? fmt(parseFloat(cash)) : '—'} color="indigo" />
          </div>

          {/* Row 2: Revenue by Service + Gross Profit */}
          <div className="grid md:grid-cols-2 gap-4">
            <Card title="Revenue by Service" icon={BarChart3}>
              {data.revenue.byService.length === 0 ? (
                <p className="text-sm text-gray-400">No completed jobs this month.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-gray-500 border-b border-gray-100">
                    <th className="text-left pb-2 font-medium">Service</th>
                    <th className="text-right pb-2 font-medium">Jobs</th>
                    <th className="text-right pb-2 font-medium">Revenue</th>
                    <th className="text-right pb-2 font-medium">Share</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-50">
                    {data.revenue.byService.map((row) => (
                      <tr key={row.service}>
                        <td className="py-2 text-gray-700">{SERVICE_LABELS[row.service] ?? row.service}</td>
                        <td className="py-2 text-right text-gray-500">{row.count}</td>
                        <td className="py-2 text-right font-medium text-gray-900">{fmt(row.amount)}</td>
                        <td className="py-2 text-right text-gray-500">
                          {data.revenue.total > 0 ? `${((row.amount / data.revenue.total) * 100).toFixed(0)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t border-gray-200 font-semibold">
                      <td className="pt-2 text-gray-900">Total</td>
                      <td className="pt-2 text-right text-gray-700">{data.revenue.byService.reduce((s, r) => s + r.count, 0)}</td>
                      <td className="pt-2 text-right text-[#1a1a2e]">{fmt(data.revenue.total)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              )}
            </Card>

            <Card title="Gross Profit by Service" icon={TrendingUp}>
              {data.grossProfit.byService.length === 0 ? (
                <p className="text-sm text-gray-400">No data.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-gray-500 border-b border-gray-100">
                    <th className="text-left pb-2 font-medium">Service</th>
                    <th className="text-right pb-2 font-medium">Revenue</th>
                    <th className="text-right pb-2 font-medium">COGS</th>
                    <th className="text-right pb-2 font-medium">GP</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-50">
                    {data.grossProfit.byService.map((row) => (
                      <tr key={row.service}>
                        <td className="py-2 text-gray-700">{SERVICE_LABELS[row.service] ?? row.service}</td>
                        <td className="py-2 text-right text-gray-600">{fmt(row.revenue)}</td>
                        <td className="py-2 text-right text-red-500">{row.cogs > 0 ? fmt(row.cogs) : '—'}</td>
                        <td className={`py-2 text-right font-medium ${row.profit >= 0 ? 'text-green-700' : 'text-red-600'}`}>{fmt(row.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>

          {/* Row 3: Top Clients + Receivables/Payables */}
          <div className="grid md:grid-cols-2 gap-4">
            <Card title="Revenue by Client (Top 10)" icon={Users}>
              {data.revenue.byClient.length === 0 ? (
                <p className="text-sm text-gray-400">No completed jobs this month.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-gray-500 border-b border-gray-100">
                    <th className="text-left pb-2 font-medium">Client</th>
                    <th className="text-right pb-2 font-medium">Jobs</th>
                    <th className="text-right pb-2 font-medium">Revenue</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-50">
                    {data.revenue.byClient.map((row) => (
                      <tr key={row.name}>
                        <td className="py-2 text-gray-700 max-w-[180px] truncate">{row.name}</td>
                        <td className="py-2 text-right text-gray-500">{row.count}</td>
                        <td className="py-2 text-right font-medium text-gray-900">{fmt(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>

            <div className="space-y-4">
              <Card title="Outstanding Receivables" icon={AlertCircle}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-[#1a1a2e]">{fmt(data.receivables.total)}</p>
                    <p className="text-sm text-gray-500 mt-0.5">{data.receivables.count} open jobs owed to us</p>
                  </div>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${data.receivables.total > 0 ? 'bg-amber-100' : 'bg-green-100'}`}>
                    <AlertCircle className={`h-5 w-5 ${data.receivables.total > 0 ? 'text-amber-600' : 'text-green-600'}`} />
                  </div>
                </div>
              </Card>
              <Card title="Outstanding Payables" icon={TrendingDown}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-[#1a1a2e]">{fmt(data.payables.total)}</p>
                    <p className="text-sm text-gray-500 mt-0.5">{data.payables.count} vendor invoices unpaid</p>
                  </div>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${data.payables.total > 0 ? 'bg-red-100' : 'bg-green-100'}`}>
                    <TrendingDown className={`h-5 w-5 ${data.payables.total > 0 ? 'text-red-500' : 'text-green-600'}`} />
                  </div>
                </div>
              </Card>
            </div>
          </div>

          {/* Row 4: Operating Expenses (manual entry) */}
          <Card title="Operating Expenses" icon={DollarSign}
            action={<Button size="sm" onClick={save} disabled={saving}>{saving ? <><Loader2 className="h-3 w-3 animate-spin mr-1" />Saving…</> : <><Save className="h-3 w-3 mr-1" />Save</>}</Button>}>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {(Object.keys(EXPENSE_LABELS) as (keyof Expenses)[]).map((k) => (
                <div key={k} className="space-y-1">
                  <label className="text-xs font-medium text-gray-500">{EXPENSE_LABELS[k]}</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                    <input
                      type="number" min="0" className="w-full pl-6 pr-3 h-9 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1a1a2e]"
                      value={expenses[k] || ''}
                      onChange={(e) => setExpenses((prev) => ({ ...prev, [k]: parseFloat(e.target.value) || 0 }))}
                      placeholder="0"
                    />
                  </div>
                </div>
              ))}
              <div className="space-y-1">
                <label className="text-xs font-medium text-gray-500">Available Operating Cash</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                  <input
                    type="number" min="0" className="w-full pl-6 pr-3 h-9 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1a1a2e]"
                    value={cash}
                    onChange={(e) => setCash(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-sm">
              <span className="text-gray-600">Total Operating Expenses</span>
              <span className="font-semibold text-gray-900">{fmt(Object.values(expenses).reduce((s, v) => s + v, 0))}</span>
            </div>
          </Card>

          {/* Row 5: Net Profit + Break-even + Employee Productivity */}
          <div className="grid md:grid-cols-2 gap-4">
            <Card title="P&amp;L Summary" icon={TrendingUp}>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-50">
                  <SummaryRow label="Gross Revenue" value={fmt(data.revenue.total)} />
                  <SummaryRow label="Cost of Goods Sold" value={`(${fmt(data.cogs.total)})`} sub />
                  <SummaryRow label="Gross Profit" value={fmt(data.grossProfit.total)}
                    highlight sub={`${data.grossProfit.margin.toFixed(1)}% margin`} />
                  <SummaryRow label="Operating Expenses" value={`(${fmt(data.operatingExpenses.total)})`} sub />
                  <SummaryRow label="Net Operating Profit" value={fmt(data.netOperatingProfit)}
                    highlight bold color={data.netOperatingProfit >= 0 ? 'green' : 'red'} />
                </tbody>
              </table>
            </Card>

            <Card title="Break-Even Analysis" icon={BarChart3}>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Fixed Costs (Expenses)</span>
                  <span className="font-medium text-gray-900">{fmt(data.breakEven.fixedCosts)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Variable Cost Ratio</span>
                  <span className="font-medium text-gray-900">{(data.breakEven.variableCostRatio * 100).toFixed(1)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Contribution Margin</span>
                  <span className="font-medium text-gray-900">{((1 - data.breakEven.variableCostRatio) * 100).toFixed(1)}%</span>
                </div>
                <div className="pt-3 border-t border-gray-100 flex justify-between items-center">
                  <span className="font-semibold text-gray-700">Monthly Break-Even Revenue</span>
                  <span className={`text-lg font-bold ${data.breakEven.revenue !== null ? (data.revenue.total >= data.breakEven.revenue ? 'text-green-600' : 'text-red-600') : 'text-gray-400'}`}>
                    {data.breakEven.revenue !== null ? fmt(data.breakEven.revenue) : '—'}
                  </span>
                </div>
                {data.breakEven.revenue !== null && (
                  <div className={`text-xs font-medium px-3 py-1.5 rounded-md text-center ${data.revenue.total >= data.breakEven.revenue ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                    {data.revenue.total >= data.breakEven.revenue
                      ? `✓ Above break-even by ${fmt(data.revenue.total - data.breakEven.revenue)}`
                      : `${fmt(data.breakEven.revenue - data.revenue.total)} more revenue needed to break even`}
                  </div>
                )}
                {data.breakEven.revenue === null && data.operatingExpenses.total === 0 && (
                  <p className="text-xs text-gray-400">Enter operating expenses above to calculate break-even.</p>
                )}
              </div>
            </Card>
          </div>

          {/* Row 6: Employee productivity */}
          {data.productivity.length > 0 && (
            <Card title="Employee Productivity" icon={Users}>
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-gray-500 border-b border-gray-100">
                  <th className="text-left pb-2 font-medium">Employee</th>
                  <th className="text-right pb-2 font-medium">Jobs Closed</th>
                  <th className="text-right pb-2 font-medium">Revenue Handled</th>
                  <th className="text-right pb-2 font-medium">Avg per Job</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {data.productivity.sort((a, b) => b.revenue - a.revenue).map((e) => (
                    <tr key={e.name}>
                      <td className="py-2 text-gray-700 font-medium">{e.name}</td>
                      <td className="py-2 text-right text-gray-600">{e.jobs}</td>
                      <td className="py-2 text-right text-gray-900 font-medium">{fmt(e.revenue)}</td>
                      <td className="py-2 text-right text-gray-500">{e.jobs > 0 ? fmt(e.revenue / e.jobs) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

function KpiCard({ icon: Icon, label, value, sub, color }: { icon: any; label: string; value: string; sub?: string; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
    indigo: 'bg-indigo-50 text-indigo-600',
  }
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center gap-2.5 mb-2">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${colors[color] ?? colors.blue}`}>
          <Icon className="h-4 w-4" />
        </div>
        <p className="text-xs font-medium text-gray-500">{label}</p>
      </div>
      <p className="text-xl font-bold text-[#1a1a2e]">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

function Card({ title, icon: Icon, children, action }: { title: string; icon: any; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-gray-400" />
          <h2 className="text-sm font-semibold text-gray-900" dangerouslySetInnerHTML={{ __html: title }} />
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

function SummaryRow({ label, value, sub, highlight, bold, color }: { label: string; value: string; sub?: string | boolean; highlight?: boolean; bold?: boolean; color?: string }) {
  return (
    <tr className={highlight ? 'bg-gray-50' : ''}>
      <td className={`py-2 text-gray-${highlight ? '700' : '500'} ${highlight ? 'font-medium' : ''}`}>{label}
        {typeof sub === 'string' && <span className="ml-2 text-xs text-gray-400 font-normal">({sub})</span>}
      </td>
      <td className={`py-2 text-right ${bold ? 'font-bold text-lg' : 'font-medium'} ${color === 'green' ? 'text-green-700' : color === 'red' ? 'text-red-600' : 'text-gray-900'}`}>
        {value}
      </td>
    </tr>
  )
}
