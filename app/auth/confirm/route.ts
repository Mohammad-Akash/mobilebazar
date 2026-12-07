import { type EmailOtpType } from '@supabase/supabase-js'
import { type NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/src/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const code = searchParams.get('code')
  const authError = searchParams.get('error_description') || searchParams.get('error')
  const hasPendingRecovery = request.cookies.get('mb_pending_recovery')?.value === '1'
  const rawNext =
    searchParams.get('next') ??
    (type === 'recovery' || hasPendingRecovery ? '/reset-password' : '/')

  // Prevent Open Redirect: Ensure `next` starts with a single slash
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'

  if (authError) {
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(authError)}`, request.url)
    )
  }

  const supabase = await createClient()

  const redirectSuccess = () => {
    revalidatePath('/', 'layout')
    const response = NextResponse.redirect(new URL(next, request.url))
    if (hasPendingRecovery) {
      response.cookies.delete('mb_pending_recovery')
    }
    return response
  }

  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    })

    if (!error) {
      return redirectSuccess()
    }
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      return redirectSuccess()
    }

    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent(
          'Reset/verification link expired or was opened in a different browser. Please request a new one.'
        )}`,
        request.url
      )
    )
  }

  // Redirect to login with error
  return NextResponse.redirect(
    new URL('/login?error=Verification link expired or invalid', request.url)
  )
}

