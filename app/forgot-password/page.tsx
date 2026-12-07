'use client'

import { useActionState, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  forgotPasswordAction,
  verifyRecoveryOtpOnlyAction,
  type AuthState,
} from '@/app/auth/actions'
import { createClient } from '@/src/lib/supabase/client'
import { OtpInput } from '@/app/components/auth/OtpInput'
import {
  KeyRound,
  Mail,
  MailCheck,
  ArrowRight,
  AlertCircle,
  Loader2,
  RefreshCw,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [step, setStep] = useState<'request' | 'sent'>('request')
  const [showOtpForm, setShowOtpForm] = useState(false)
  const [otp, setOtp] = useState('')

  // Step 1: Request password reset email
  const [reqState, reqFormAction, isReqPending] = useActionState<AuthState | null, FormData>(
    forgotPasswordAction,
    null
  )

  // Optional OTP verification -> redirects to /reset-password
  const [verifyState, verifyFormAction, isVerifyPending] = useActionState<AuthState | null, FormData>(
    verifyRecoveryOtpOnlyAction,
    null
  )

  const [cooldown, setCooldown] = useState(0)
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState<string | null>(null)
  const [resendErr, setResendErr] = useState<string | null>(null)

  useEffect(() => {
    if (reqState?.success && reqState?.email) {
      setEmail(reqState.email)
      setStep('sent')
      setShowOtpForm(false)
      setOtp('')
      setCooldown(60)
      setResendMsg(null)
      setResendErr(null)
    }
  }, [reqState])

  useEffect(() => {
    if (verifyState?.error) {
      setShowOtpForm(true)
    }
  }, [verifyState])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const handleResend = async () => {
    const activeEmail = email || reqState?.email
    if (!activeEmail || cooldown > 0 || resending) return
    setResending(true)
    setResendMsg(null)
    setResendErr(null)
    try {
      document.cookie = 'mb_pending_recovery=1; path=/; max-age=1800; SameSite=Lax'
      const supabase = createClient()
      const { error } = await supabase.auth.resetPasswordForEmail(activeEmail, {
        redirectTo: `${window.location.origin}/auth/confirm?next=/reset-password`,
      })
      if (error) {
        setResendErr(
          error.message.toLowerCase().includes('rate limit')
            ? 'Email rate limit reached (2-4 emails/hour on free SMTP). Please wait a few minutes or check Spam.'
            : error.message
        )
      } else {
        setResendMsg(`New password reset email sent to ${activeEmail}`)
        setCooldown(60)
      }
    } catch {
      setResendErr('Failed to resend reset email. Please try again.')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="min-h-[75dvh] flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#17152B] border border-[#E9E7EF] dark:border-[#2D2947] rounded-3xl shadow-[0_16px_45px_rgba(23,21,43,0.08)] dark:shadow-[0_16px_45px_rgba(0,0,0,0.45)] space-y-6 transition-all duration-300">
        {step === 'sent' ? (
          /* ── STEP 2: CHECK GMAIL RESET LINK (WITH OPTIONAL OTP) ───── */
          <div className="space-y-5">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-violet-50 dark:bg-violet-950/60 border border-violet-100 dark:border-violet-900 mx-auto flex items-center justify-center text-[#7657FF] dark:text-[#8A6FFF]">
                <MailCheck className="w-7 h-7" />
              </div>
              <h1 className="text-2xl font-black tracking-tight text-[#17152B] dark:text-[#F7F6F2]">
                Check Your Gmail
              </h1>
              <p className="text-xs sm:text-sm text-[#77758A] dark:text-[#9B98B2] leading-relaxed">
                We sent a password reset link to{' '}
                <span className="font-bold text-[#17152B] dark:text-[#F7F6F2] break-all">{email}</span>
              </p>
            </div>

            {resendMsg && (
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{resendMsg}</span>
              </div>
            )}

            {resendErr && (
              <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{resendErr}</span>
              </div>
            )}

            {/* Primary Instructions: Click the Reset Password Link in Gmail */}
            <div className="p-4 rounded-2xl bg-[#F7F6F2] dark:bg-[#211E38] border border-[#E9E7EF] dark:border-[#2D2947] space-y-2.5 text-left">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#7657FF] dark:text-[#8A6FFF]">
                Next Steps
              </p>
              <ol className="text-xs sm:text-sm text-[#17152B] dark:text-[#F7F6F2] space-y-1.5 list-decimal list-inside">
                <li>
                  Open your <strong>Gmail</strong> inbox (check Spam / Updates too).
                </li>
                <li>
                  Open the email titled <strong>&ldquo;Reset your password&rdquo;</strong>.
                </li>
                <li>
                  Click the <strong>Reset password</strong> link in this same browser to set your new password.
                </li>
              </ol>
            </div>

            <a
              href="https://mail.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] py-3.5 px-4 bg-[#7657FF] hover:bg-[#6343ED] active:scale-[0.98] text-white font-bold text-sm rounded-2xl transition-all duration-150 shadow-sm shadow-[#7657FF]/30 flex items-center justify-center gap-2"
            >
              <span>Open Gmail Inbox</span>
              <ExternalLink className="w-4 h-4" />
            </a>

            {/* Resend button */}
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0 || resending}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#F7F6F2] dark:bg-[#211E38] hover:bg-[#EFECE4] dark:hover:bg-[#2A2645] border border-[#E9E7EF] dark:border-[#2D2947] text-[#17152B] dark:text-[#F7F6F2] font-bold text-xs sm:text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {resending ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#7657FF]" />
              ) : (
                <RefreshCw className="w-4 h-4 text-[#7657FF]" />
              )}
              <span>
                {resending
                  ? 'Resending email...'
                  : cooldown > 0
                    ? `Resend Reset Link (${cooldown}s)`
                    : 'Resend Reset Link'}
              </span>
            </button>

            {/* Optional 6-digit OTP toggle (if custom OTP email template is enabled in Supabase) */}
            <div className="pt-1 border-t border-[#E9E7EF] dark:border-[#2D2947]">
              <button
                type="button"
                onClick={() => setShowOtpForm((prev) => !prev)}
                className="w-full py-2 text-xs font-bold text-[#77758A] dark:text-[#9B98B2] hover:text-[#7657FF] dark:hover:text-[#8A6FFF] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Received a 6-digit OTP code instead? Enter code</span>
                {showOtpForm ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showOtpForm && (
                <form action={verifyFormAction} className="space-y-4 pt-3">
                  <input type="hidden" name="email" value={email} />

                  {verifyState?.error && (
                    <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2 text-left">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{verifyState.error}</span>
                    </div>
                  )}

                  <div className="space-y-2 text-center">
                    <label className="text-xs font-bold text-[#17152B] dark:text-[#F7F6F2]">
                      6-Digit OTP Code
                    </label>
                    <OtpInput
                      value={otp}
                      onChange={setOtp}
                      name="token"
                      disabled={isVerifyPending}
                      autoFocus
                    />
                    {verifyState?.fieldErrors?.token && (
                      <p className="text-xs text-red-500 font-semibold">
                        {verifyState.fieldErrors.token[0]}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isVerifyPending || otp.length !== 6}
                    className="w-full min-h-[44px] py-3 px-4 bg-[#17152B] dark:bg-[#2D2947] hover:opacity-90 disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isVerifyPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying OTP...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify OTP Code</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setStep('request')}
                className="font-bold text-[#7657FF] dark:text-[#8A6FFF] hover:underline cursor-pointer"
              >
                Change Email
              </button>
              <Link
                href="/login"
                className="text-[#77758A] dark:text-[#9B98B2] hover:text-[#17152B] dark:hover:text-[#F7F6F2]"
              >
                Back to Sign In
              </Link>
            </div>
          </div>
        ) : (
          /* ── STEP 1: REQUEST PASSWORD RESET LINK ──────────────────── */
          <>
            <div className="text-center space-y-2">
              <div className="w-13 h-13 rounded-2xl bg-violet-50 dark:bg-violet-950/60 border border-violet-100 dark:border-violet-900 mx-auto flex items-center justify-center text-[#7657FF] dark:text-[#8A6FFF]">
                <KeyRound className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-black tracking-tight text-[#17152B] dark:text-[#F7F6F2]">
                Forgot Password?
              </h1>
              <p className="text-xs sm:text-sm text-[#77758A] dark:text-[#9B98B2]">
                Enter your registered Gmail address. We will send a password reset link to your inbox.
              </p>
            </div>

            {reqState?.error && (
              <div className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{reqState.error}</span>
              </div>
            )}

            <form action={reqFormAction} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#17152B] dark:text-[#F7F6F2] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#7657FF]" />
                  <span>Registered Gmail Address</span>
                </label>
                <input
                  type="email"
                  name="email"
                  required
                  defaultValue={email}
                  autoComplete="email"
                  placeholder="you@gmail.com"
                  className="w-full px-4 py-3 min-h-[44px] border border-[#E9E7EF] dark:border-[#2D2947] rounded-2xl bg-[#F7F6F2] dark:bg-[#211E38] text-[#17152B] dark:text-[#F7F6F2] text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#7657FF]"
                />
              </div>

              <button
                type="submit"
                disabled={isReqPending}
                className="w-full min-h-[48px] py-3.5 px-4 bg-[#7657FF] hover:bg-[#6343ED] active:scale-[0.98] disabled:opacity-50 text-white font-bold text-sm rounded-2xl transition-all duration-150 shadow-sm shadow-[#7657FF]/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isReqPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending reset link...</span>
                  </>
                ) : (
                  <>
                    <span>Send Reset Link</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs text-[#77758A] dark:text-[#9B98B2] pt-2 border-t border-[#E9E7EF] dark:border-[#2D2947]">
              <span>Remembered password?</span>
              <Link
                href="/login"
                className="font-bold text-[#7657FF] dark:text-[#8A6FFF] hover:underline inline-flex items-center min-h-[44px]"
              >
                Sign In
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
