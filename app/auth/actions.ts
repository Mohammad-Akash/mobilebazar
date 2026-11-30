'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { z } from 'zod'
import { createClient } from '@/src/lib/supabase/server'
import { checkRateLimit } from '@/src/lib/rate-limit'

// Validation Schemas with Zod
const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Include at least 1 uppercase letter (A-Z)')
  .regex(/[a-z]/, 'Include at least 1 lowercase letter (a-z)')
  .regex(/[0-9]/, 'Include at least 1 number (0-9)')
  .regex(/[^A-Za-z0-9]/, 'Include at least 1 special character (!@#$...)')

const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required (min 2 characters)'),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{3,24}$/, 'Username must be 3–24 characters (letters, numbers, underscores)'),
    email: z.string().trim().email('Please enter a valid email address'),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
})

const recoveryOtpSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address'),
    token: z.string().trim().regex(/^\d{6}$/, 'OTP code must be exactly 6 digits'),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

const signupOtpSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  token: z.string().trim().regex(/^\d{6}$/, 'OTP code must be exactly 6 digits'),
})

const resetPasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

const profileSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
  cityId: z.string().uuid().or(z.literal('')).optional(),
  whatsappNumber: z
    .string()
    .regex(/^(\+923[0-9]{9}|03[0-9]{9})$/, 'Please enter a valid Pakistani number (e.g. 03001234567 or +923001234567)')
    .or(z.literal(''))
    .optional(),
})

// Helper to safely sanitize internal redirect path (prevents Open Redirect attacks)
function getSafeRedirectPath(rawPath: string | null | undefined): string {
  if (!rawPath || !rawPath.startsWith('/') || rawPath.startsWith('//')) {
    return '/'
  }
  return rawPath
}

export type AuthState = {
  error?: string
  success?: boolean
  needsEmailVerification?: boolean
  email?: string
  fieldErrors?: Record<string, string[]>
}

export async function loginAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const rl = await checkRateLimit('login')
  if (!rl.success) {
    return {
      error: `Too many attempts. Please try again in ${rl.retryAfterSeconds || 60} seconds.`,
    }
  }

  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const next = formData.get('next') as string | null

  const validated = loginSchema.safeParse({ email, password })
  if (!validated.success) {
    return {
      error: 'Invalid input',
      fieldErrors: validated.error.flatten().fieldErrors,
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: validated.data.email,
    password: validated.data.password,
  })

  if (error) {
    let message = error.message
    if (error.message.includes('Invalid login credentials')) {
      message = 'Invalid email or password'
    } else if (error.message.includes('Email not confirmed')) {
      message = 'Please check your inbox to confirm your email address'
    }
    return { error: message }
  }

  revalidatePath('/', 'layout')
  const safeNext = getSafeRedirectPath(next)
  redirect(safeNext)
}

export async function signupAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const rl = await checkRateLimit('signup')
  if (!rl.success) {
    return {
      error: `Too many signup attempts. Please try again in ${rl.retryAfterSeconds || 60} seconds.`,
    }
  }

  const fullName = formData.get('fullName') as string
  const username = formData.get('username') as string
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string

  const validated = signupSchema.safeParse({
    fullName,
    username,
    email,
    password,
    confirmPassword,
  })

  if (!validated.success) {
    return {
      error: 'Please fix the errors in the form',
      fieldErrors: validated.error.flatten().fieldErrors,
    }
  }

  let emailRedirectTo: string | undefined
  try {
    const headerList = await headers()
    const origin =
      headerList.get('origin') ||
      (headerList.get('x-forwarded-host')
        ? `${headerList.get('x-forwarded-proto') || 'https'}://${headerList.get('x-forwarded-host')}`
        : undefined)
    if (origin) {
      emailRedirectTo = `${origin}/auth/confirm`
    }
  } catch {
    // Fallback to Supabase default Site URL
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: validated.data.email,
    password: validated.data.password,
    options: {
      ...(emailRedirectTo ? { emailRedirectTo } : {}),
      data: {
        full_name: validated.data.fullName,
        username: validated.data.username,
      },
    },
  })

  if (error) {
    let message = error.message
    if (error.message.includes('User already registered')) {
      message = 'This email is already registered'
    } else if (error.message.includes('Password should be')) {
      message = 'Password is too weak'
    } else if (error.message.toLowerCase().includes('rate limit')) {
      message = 'Too many verification emails were sent recently. Please wait a bit before trying again.'
    }
    return { error: message }
  }

  // Supabase returns an empty identities array when email already exists and confirmation is enabled
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: 'This email is already registered. Please sign in instead.' }
  }

  // If email confirmation is required, session will be null until user clicks the link in Gmail
  if (!data.session) {
    return {
      success: true,
      needsEmailVerification: true,
      email: validated.data.email,
    }
  }

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function logoutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function forgotPasswordAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const rl = await checkRateLimit('login')
  if (!rl.success) {
    return {
      error: `Too many requests. Please try again in ${rl.retryAfterSeconds || 60} seconds.`,
    }
  }

  const email = formData.get('email') as string
  const validated = forgotPasswordSchema.safeParse({ email })

  if (!validated.success) {
    return {
      error: 'Please enter a valid email address',
      fieldErrors: validated.error.flatten().fieldErrors,
    }
  }

  let redirectTo: string | undefined
  try {
    const headerList = await headers()
    const origin =
      headerList.get('origin') ||
      (headerList.get('x-forwarded-host')
        ? `${headerList.get('x-forwarded-proto') || 'https'}://${headerList.get('x-forwarded-host')}`
        : undefined)
    if (origin) {
      redirectTo = `${origin}/auth/confirm?next=/reset-password`
    }
  } catch {
    // fallback
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(validated.data.email, {
    ...(redirectTo ? { redirectTo } : {}),
  })

  if (error) {
    if (error.message.toLowerCase().includes('rate limit')) {
      return {
        error: 'Too many reset emails sent recently. Please wait a few minutes and try again.',
      }
    }
    return { error: error.message }
  }

  return {
    success: true,
    email: validated.data.email,
  }
}

export async function resendVerificationAction(email: string): Promise<{
  success?: boolean
  error?: string
}> {
  if (!email || !email.includes('@')) {
    return { error: 'Invalid email address.' }
  }

  let emailRedirectTo: string | undefined
  try {
    const headerList = await headers()
    const origin =
      headerList.get('origin') ||
      (headerList.get('x-forwarded-host')
        ? `${headerList.get('x-forwarded-proto') || 'https'}://${headerList.get('x-forwarded-host')}`
        : undefined)
    if (origin) {
      emailRedirectTo = `${origin}/auth/confirm`
    }
  } catch {
    // fallback
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      ...(emailRedirectTo ? { emailRedirectTo } : {}),
    },
  })

  if (error) {
    if (error.message.toLowerCase().includes('rate limit')) {
      return {
        error: 'Supabase email rate limit exceeded. Please wait a few minutes or configure Custom SMTP.',
      }
    }
    return { error: error.message }
  }

  return { success: true }
}

export async function resetPasswordAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string

  const validated = resetPasswordSchema.safeParse({ password, confirmPassword })
  if (!validated.success) {
    return {
      error: 'Please meet all strong password requirements',
      fieldErrors: validated.error.flatten().fieldErrors,
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({
    password: validated.data.password,
  })

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/', 'layout')
  redirect('/login?message=Password+updated+successfully.+Please+sign+in.')
}

export async function verifyRecoveryOtpOnlyAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const email = (formData.get('email') as string)?.trim()
  const token = (formData.get('token') as string)?.trim()

  const validated = signupOtpSchema.safeParse({ email, token })
  if (!validated.success) {
    return {
      error: 'Please enter a valid 6-digit OTP code.',
      fieldErrors: validated.error.flatten().fieldErrors,
      email,
    }
  }

  const supabase = await createClient()
  const { error: otpError } = await supabase.auth.verifyOtp({
    email: validated.data.email,
    token: validated.data.token,
    type: 'recovery',
  })

  if (otpError) {
    let msg = otpError.message
    if (
      msg.toLowerCase().includes('expired') ||
      msg.toLowerCase().includes('invalid') ||
      msg.toLowerCase().includes('token')
    ) {
      msg = 'Invalid or expired 6-digit OTP code. Please check Gmail or click Resend.'
    }
    return {
      error: msg,
      email: validated.data.email,
    }
  }

  revalidatePath('/', 'layout')
  redirect('/reset-password')
}

export async function verifyRecoveryOtpAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const email = (formData.get('email') as string)?.trim()
  const token = (formData.get('token') as string)?.trim()
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string

  const validated = recoveryOtpSchema.safeParse({
    email,
    token,
    password,
    confirmPassword,
  })

  if (!validated.success) {
    return {
      error: 'Please enter the 6-digit code and meet all strong password requirements.',
      fieldErrors: validated.error.flatten().fieldErrors,
      email,
    }
  }

  const supabase = await createClient()

  // 1. Verify 6-digit OTP token for recovery
  const { error: otpError } = await supabase.auth.verifyOtp({
    email: validated.data.email,
    token: validated.data.token,
    type: 'recovery',
  })

  if (otpError) {
    let msg = otpError.message
    if (
      msg.toLowerCase().includes('expired') ||
      msg.toLowerCase().includes('invalid') ||
      msg.toLowerCase().includes('token')
    ) {
      msg = 'Invalid or expired 6-digit OTP code. Please check Gmail or click Resend.'
    }
    return {
      error: msg,
      email: validated.data.email,
    }
  }

  // 2. Set new password now that recovery session is established
  const { error: updateError } = await supabase.auth.updateUser({
    password: validated.data.password,
  })

  if (updateError) {
    return {
      error: updateError.message,
      email: validated.data.email,
    }
  }

  revalidatePath('/', 'layout')
  redirect('/login?message=Password+updated+successfully.+Please+sign+in+with+your+new+password.')
}

export async function verifySignupOtpAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const email = (formData.get('email') as string)?.trim()
  const token = (formData.get('token') as string)?.trim()

  const validated = signupOtpSchema.safeParse({ email, token })
  if (!validated.success) {
    return {
      error: 'Please enter a valid 6-digit OTP code.',
      fieldErrors: validated.error.flatten().fieldErrors,
      email,
      needsEmailVerification: true,
    }
  }

  const supabase = await createClient()
  let { error } = await supabase.auth.verifyOtp({
    email: validated.data.email,
    token: validated.data.token,
    type: 'signup',
  })

  // Fallback: if 'signup' type isn't recognized or user was email-type
  if (error && (error.message.toLowerCase().includes('unsupported') || error.message.toLowerCase().includes('invalid'))) {
    const res = await supabase.auth.verifyOtp({
      email: validated.data.email,
      token: validated.data.token,
      type: 'email',
    })
    if (!res.error) {
      error = null
    }
  }

  if (error) {
    let msg = error.message
    if (
      msg.toLowerCase().includes('expired') ||
      msg.toLowerCase().includes('invalid') ||
      msg.toLowerCase().includes('token')
    ) {
      msg = 'Invalid or expired 6-digit code. Please request a new code via Resend.'
    }
    return {
      error: msg,
      email: validated.data.email,
      needsEmailVerification: true,
    }
  }

  revalidatePath('/', 'layout')
  redirect('/?welcome=true')
}

export async function updateProfileAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const fullName = formData.get('fullName') as string
  const cityId = formData.get('cityId') as string
  const whatsappNumber = formData.get('whatsappNumber') as string

  const validated = profileSchema.safeParse({
    fullName,
    cityId,
    whatsappNumber,
  })

  if (!validated.success) {
    return {
      error: 'Invalid input in profile form',
      fieldErrors: validated.error.flatten().fieldErrors,
    }
  }

  // 1. Update public profile
  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      full_name: validated.data.fullName,
      city_id: validated.data.cityId ? validated.data.cityId : null,
    })
    .eq('id', user.id)

  if (profileError) {
    return { error: profileError.message }
  }

  // 2. Update private profile (whatsapp only - phone is OTP-verified only)
  const { error: privateError } = await supabase
    .from('profile_private')
    .update({
      whatsapp_number: validated.data.whatsappNumber || null,
    })
    .eq('id', user.id)

  if (privateError) {
    return { error: privateError.message }
  }

  revalidatePath('/profile')
  return { success: true }
}

