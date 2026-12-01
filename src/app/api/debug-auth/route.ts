import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ user: null, userError })
  }

  const service = createServiceClient()
  const { data: employee, error: empError } = await service
    .from('translation_employees')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  return NextResponse.json({ userId: user.id, email: user.email, employee, empError })
}
