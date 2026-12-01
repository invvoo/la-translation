import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const service = createServiceClient()
  const { data, error } = await (service as any)
    .from('translation_wizard_sections')
    .select('*')
    .order('section_key')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function PATCH(request: NextRequest) {
  const service = createServiceClient()
  const { section_key, status } = await request.json()
  if (!section_key || !status) {
    return NextResponse.json({ error: 'section_key and status required' }, { status: 400 })
  }
  const { data, error } = await (service as any)
    .from('translation_wizard_sections')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('section_key', section_key)
    .select()
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
