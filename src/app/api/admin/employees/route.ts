import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? ''

// ── GET /api/admin/employees — list all employees with their emails ────────────

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const service = createServiceClient()

  const { data: employees, error } = await service
    .from('translation_employees')
    .select('id, full_name, role, is_active, created_at')
    .order('created_at')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Enrich with email from auth.users
  const enriched = await Promise.all(
    (employees ?? []).map(async (emp) => {
      try {
        const { data: { user: authUser } } = await service.auth.admin.getUserById(emp.id)
        return { ...emp, email: authUser?.email ?? null }
      } catch {
        return { ...emp, email: null }
      }
    }),
  )

  return NextResponse.json(enriched)
}

// ── POST /api/admin/employees — invite a new admin by email ──────────────────

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const service = createServiceClient()

  const body = await req.json()
  const email: string = (body.email ?? '').trim().toLowerCase()
  const fullName: string = (body.full_name ?? '').trim()
  const role: 'admin' | 'employee' = body.role === 'employee' ? 'employee' : 'admin'

  if (!email || !fullName) {
    return NextResponse.json({ error: 'email and full_name are required' }, { status: 400 })
  }

  const redirectTo = `${BASE_URL}/auth/callback?next=/admin`

  // inviteUserByEmail sends the invite email automatically via Supabase Auth
  const { data: inviteData, error: inviteError } = await service.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo,
  })

  if (inviteError) {
    const errMsg: string = inviteError.message ?? ''
    if (errMsg.toLowerCase().includes('already been registered') || errMsg.toLowerCase().includes('already exists') || errMsg.toLowerCase().includes('already invited')) {
      return NextResponse.json({ error: 'A user with this email already exists or has already been invited.' }, { status: 409 })
    }
    console.error('[employees/invite] inviteUserByEmail error:', inviteError)
    return NextResponse.json({ error: inviteError.message }, { status: 500 })
  }

  const newUserId: string = inviteData?.user?.id
  if (!newUserId) {
    return NextResponse.json({ error: 'Invite sent but could not retrieve user ID' }, { status: 500 })
  }

  // Insert into translation_employees immediately (they'll have access as soon as they accept)
  const { error: insertError } = await service.from('translation_employees').insert({
    id: newUserId,
    full_name: fullName,
    role,
    is_active: true,
  })

  if (insertError && !insertError.message.includes('duplicate')) {
    console.error('[employees/invite] insert error:', insertError)
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, userId: newUserId })
}
