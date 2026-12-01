import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: translation_translators } = await supabase
    .from('translation_translators')
    .select('id, full_name, email, phone, vendor_type, translation_language_pairs, specialties, certifications, per_word_rate, hourly_rate, court_certified, is_active, lat, lng, city, state')
    .eq('is_active', true)
    .order('full_name')

  return NextResponse.json({ translation_translators: translation_translators ?? [] })
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const service = createServiceClient()

  // Require at least a name and a valid-looking email (placeholder is acceptable for quick entry)
  if (!body.full_name) return NextResponse.json({ error: 'full_name required' }, { status: 400 })

  const email = body.email || `${body.full_name.toLowerCase().replace(/\s+/g, '.')}@placeholder.invalid`

  const { data, error } = await service
    .from('translation_translators')
    .upsert({
      ...body,
      email,
      is_active: body.is_active ?? true,
    }, { onConflict: 'email', ignoreDuplicates: false })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
