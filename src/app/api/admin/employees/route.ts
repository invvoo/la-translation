import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? ''

// ── GET /api/admin/employees ──────────────────────────────────────────────────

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

// ── POST /api/admin/employees — invite a new user ─────────────────────────────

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

  // generateLink creates the invite without sending email — we return the link
  // so the admin can share it directly (copy/paste, text, etc.)
  const { data: linkData, error: linkError } = await (service.auth.admin as any).generateLink({
    type: 'invite',
    email,
    options: { data: { full_name: fullName }, redirectTo },
  })

  if (linkError) {
    const errMsg: string = linkError.message ?? ''
    if (
      errMsg.toLowerCase().includes('already been registered') ||
      errMsg.toLowerCase().includes('already exists') ||
      errMsg.toLowerCase().includes('already invited')
    ) {
      return NextResponse.json(
        { error: 'A user with this email already exists or has already been invited. Use the trash icon to remove them first.' },
        { status: 409 },
      )
    }
    console.error('[employees/invite] generateLink error:', linkError)
    return NextResponse.json({ error: linkError.message }, { status: 500 })
  }

  const newUserId: string = linkData?.user?.id
  const actionLink: string = linkData?.properties?.action_link

  if (!newUserId || !actionLink) {
    return NextResponse.json({ error: 'Failed to generate invite link' }, { status: 500 })
  }

  // Insert into translation_employees immediately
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

  return NextResponse.json({ ok: true, userId: newUserId, inviteLink: actionLink })
}
