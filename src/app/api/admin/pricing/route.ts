import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const service = createServiceClient()
  const { data, error } = await (service as any)
    .from('translation_service_pricing')
    .select('*')
    .order('service_type')
    .order('language_key')
    .order('pricing_key')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: NextRequest) {
  const service = createServiceClient()
  const body = await request.json()

  const {
    service_type, language_key = 'default', pricing_key,
    value_numeric, value_text, unit, label,
    is_customer_facing = true, notes, status = 'approved',
    submitted_by, approved_by,
  } = body

  if (!service_type || !pricing_key || !label) {
    return NextResponse.json({ error: 'service_type, pricing_key, and label are required' }, { status: 400 })
  }

  // Check for existing entry to log history
  const { data: existing } = await (service as any)
    .from('translation_service_pricing')
    .select('id, value_numeric, value_text')
    .eq('service_type', service_type)
    .eq('language_key', language_key)
    .eq('pricing_key', pricing_key)
    .maybeSingle()

  if (existing) {
    // Update existing
    const { data: updated, error: upErr } = await (service as any)
      .from('translation_service_pricing')
      .update({ value_numeric, value_text, unit, label, is_customer_facing, notes, status, approved_by, approved_at: status === 'approved' ? new Date().toISOString() : undefined })
      .eq('id', existing.id)
      .select()
      .single()
    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })

    // Record history if value changed
    if (existing.value_numeric !== value_numeric || existing.value_text !== value_text) {
      await (service as any).from('translation_pricing_history').insert({
        pricing_id: existing.id,
        old_value_numeric: existing.value_numeric,
        old_value_text: existing.value_text,
        new_value_numeric: value_numeric,
        new_value_text: value_text,
        changed_by: approved_by ?? submitted_by ?? null,
      })
    }
    return NextResponse.json(updated)
  }

  // Insert new
  const { data: inserted, error: insErr } = await (service as any)
    .from('translation_service_pricing')
    .insert({ service_type, language_key, pricing_key, value_numeric, value_text, unit, label, is_customer_facing, notes, status, submitted_by, approved_by, submitted_at: new Date().toISOString(), approved_at: status === 'approved' ? new Date().toISOString() : undefined })
    .select()
    .single()
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 })
  return NextResponse.json(inserted, { status: 201 })
}
