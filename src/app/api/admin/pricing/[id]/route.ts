import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const service = createServiceClient()
  const body = await request.json()

  // Fetch current for history
  const { data: current } = await (service as any)
    .from('translation_service_pricing')
    .select('value_numeric, value_text')
    .eq('id', id)
    .maybeSingle()

  const { data, error } = await (service as any)
    .from('translation_service_pricing')
    .update(body)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Record history if value changed
  if (current && (current.value_numeric !== body.value_numeric || current.value_text !== body.value_text)) {
    await (service as any).from('translation_pricing_history').insert({
      pricing_id: id,
      old_value_numeric: current.value_numeric,
      old_value_text: current.value_text,
      new_value_numeric: body.value_numeric ?? current.value_numeric,
      new_value_text: body.value_text ?? current.value_text,
      changed_by: body.changed_by ?? null,
    })
  }

  return NextResponse.json(data)
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const service = createServiceClient()
  const { error } = await (service as any).from('translation_service_pricing').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
