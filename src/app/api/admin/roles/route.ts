import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const service = createServiceClient()
  const { data, error } = await service
    .from('translation_system_settings')
    .select('value')
    .eq('key', 'roles_config')
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({})
  try {
    return NextResponse.json(JSON.parse(data.value))
  } catch {
    return NextResponse.json({})
  }
}

export async function PATCH(request: NextRequest) {
  const service = createServiceClient()
  const body = await request.json()
  const { data, error } = await service
    .from('translation_system_settings')
    .update({ value: JSON.stringify(body), updated_at: new Date().toISOString() })
    .eq('key', 'roles_config')
    .select()
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
