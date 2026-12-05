import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

const REVENUE_STATUSES = ['paid', 'complete', 'delivered', 'confirmed']
const RECEIVABLE_STATUSES = ['quote_accepted', 'confirmed', 'in_progress', 'draft', 'quote_sent']

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const month = searchParams.get('month') // e.g. '2026-12'

  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'month param required (YYYY-MM)' }, { status: 400 })
  }

  const [year, mo] = month.split('-').map(Number)
  const start = new Date(year, mo - 1, 1).toISOString()
  const end = new Date(year, mo, 1).toISOString()

  const supabase = createServiceClient()

  const [
    { data: revenueJobs },
    { data: receivableJobs },
    { data: payables },
    { data: employees },
    { data: expensesRow },
  ] = await Promise.all([
    (supabase as any)
      .from('translation_jobs')
      .select('id, job_type, quote_amount, quote_adjusted_amount, client_id, handled_by, translation_clients!client_id(contact_name, company_name)')
      .in('status', REVENUE_STATUSES)
      .gte('created_at', start)
      .lt('created_at', end),

    (supabase as any)
      .from('translation_jobs')
      .select('id, job_type, quote_amount, quote_adjusted_amount, status')
      .in('status', RECEIVABLE_STATUSES)
      .gte('created_at', start)
      .lt('created_at', end),

    (supabase as any)
      .from('translation_translator_invoices')
      .select('id, amount, status, job_id, translation_jobs!job_id(job_type)')
      .gte('created_at', start)
      .lt('created_at', end),

    supabase
      .from('translation_employees')
      .select('id, full_name'),

    supabase
      .from('translation_system_settings')
      .select('value')
      .eq('key', `scorecard_${month.replace('-', '_')}`)
      .maybeSingle(),
  ])

  // ── Revenue ──────────────────────────────────────────────────────────────
  const getAmount = (j: any) => Number(j.quote_adjusted_amount ?? j.quote_amount ?? 0)

  const byService: Record<string, { amount: number; count: number }> = {}
  const byClient: Record<string, { name: string; amount: number; count: number }> = {}

  for (const j of revenueJobs ?? []) {
    const amt = getAmount(j)
    const svc = j.job_type as string
    if (!byService[svc]) byService[svc] = { amount: 0, count: 0 }
    byService[svc].amount += amt
    byService[svc].count += 1

    const client = j.translation_clients as any
    const clientKey = j.client_id as string
    const clientName = client?.company_name || client?.contact_name || 'Unknown'
    if (!byClient[clientKey]) byClient[clientKey] = { name: clientName, amount: 0, count: 0 }
    byClient[clientKey].amount += amt
    byClient[clientKey].count += 1
  }

  const totalRevenue = Object.values(byService).reduce((s, v) => s + v.amount, 0)

  // ── COGS (translator invoices for revenue-generating jobs) ───────────────
  const paidJobIds = new Set((revenueJobs ?? []).map((j: any) => j.id as string))
  const cogsByService: Record<string, number> = {}
  let totalCogs = 0
  for (const p of (payables ?? []) as any[]) {
    const jobType = p.translation_jobs?.job_type ?? 'unknown'
    const amt = Number(p.amount ?? 0)
    if (paidJobIds.has(p.job_id)) {
      cogsByService[jobType] = (cogsByService[jobType] ?? 0) + amt
      totalCogs += amt
    }
  }

  // ── Receivables (jobs not yet paid) ────────────────────────────────────
  const totalReceivable = ((receivableJobs ?? []) as any[]).reduce((s: number, j: any) => s + getAmount(j), 0)

  // ── Outstanding payables (vendor invoices unpaid) ───────────────────────
  const unpaidPayables = ((payables ?? []) as any[]).filter((p: any) => ['submitted', 'approved', 'queued'].includes(p.status))
  const totalPayable = unpaidPayables.reduce((s: number, p: any) => s + Number(p.amount ?? 0), 0)

  // ── Employee productivity ─────────────────────────────────────────────
  const empMap: Record<string, { name: string; jobs: number; revenue: number }> = {}
  for (const e of employees ?? []) {
    empMap[e.id] = { name: e.full_name, jobs: 0, revenue: 0 }
  }
  for (const j of revenueJobs ?? []) {
    const hb = j.handled_by as string | null
    if (hb && empMap[hb]) {
      empMap[hb].jobs += 1
      empMap[hb].revenue += getAmount(j)
    }
  }
  const productivity = Object.values(empMap).filter((e) => e.jobs > 0)

  // ── Manual entries (expenses, cash) ─────────────────────────────────────
  let manual: {
    expenses: { rent: number; payroll: number; utilities: number; marketing: number; other: number }
    operatingCash: number
  } = {
    expenses: { rent: 0, payroll: 0, utilities: 0, marketing: 0, other: 0 },
    operatingCash: 0,
  }
  if (expensesRow?.value) {
    try {
      manual = JSON.parse(expensesRow.value)
    } catch {}
  }

  const totalExpenses = Object.values(manual.expenses).reduce((s, v) => s + v, 0)
  const grossProfit = totalRevenue - totalCogs
  const netOperatingProfit = grossProfit - totalExpenses

  const variableCostRatio = totalRevenue > 0 ? totalCogs / totalRevenue : 0
  const contributionMarginRatio = 1 - variableCostRatio
  const breakEvenRevenue = contributionMarginRatio > 0 ? totalExpenses / contributionMarginRatio : null

  return NextResponse.json({
    month,
    revenue: {
      total: totalRevenue,
      byService: Object.entries(byService).map(([service, v]) => ({ service, ...v }))
        .sort((a, b) => b.amount - a.amount),
      byClient: Object.values(byClient)
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 10),
    },
    cogs: {
      total: totalCogs,
      byService: Object.entries(cogsByService).map(([service, amount]) => ({ service, amount })),
    },
    grossProfit: {
      total: grossProfit,
      margin: totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0,
      byService: Object.entries(byService).map(([service, v]) => ({
        service,
        revenue: v.amount,
        cogs: cogsByService[service] ?? 0,
        profit: v.amount - (cogsByService[service] ?? 0),
      })),
    },
    operatingExpenses: { total: totalExpenses, categories: manual.expenses },
    netOperatingProfit,
    receivables: { total: totalReceivable, count: (receivableJobs ?? []).length },
    payables: { total: totalPayable, count: unpaidPayables.length },
    breakEven: { revenue: breakEvenRevenue, fixedCosts: totalExpenses, variableCostRatio },
    productivity,
    operatingCash: manual.operatingCash,
  })
}

export async function POST(req: NextRequest) {
  const { month, expenses, operatingCash } = await req.json()
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'month required' }, { status: 400 })
  }
  const supabase = createServiceClient()
  const key = `scorecard_${month.replace('-', '_')}`
  const value = JSON.stringify({ expenses, operatingCash })
  const { error } = await supabase
    .from('translation_system_settings')
    .upsert({ key, value }, { onConflict: 'key' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
