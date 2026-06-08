import { supabase } from '@/lib/supabase/client'

type SignupPayload = {
  kitchenName: string
  email: string
  password: string
}

type LoginPayload = {
  email: string
  password: string
}

export const signupUser = async ({
  kitchenName,
  email,
  password,
}: SignupPayload) => {
  // 1. Signup
  const { error: signupError } = await supabase.auth.signUp({
    email,
    password,
  })

  if (signupError) {
    if (signupError.message.includes('already registered')) {
      throw new Error('Email already registered. Please login.')
    }

    throw new Error(signupError.message)
  }

  // 2. Login immediately
  const { error: loginError } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    })

  // Email verification enabled
  if (loginError) {
    return {
      requiresVerification: true,
    }
  }

  // 3. Create tenant
  const { error: tenantError } =
    await supabase.rpc('create_tenant', {
      p_name: kitchenName,
    })

  if (tenantError) {
    throw new Error(tenantError.message)
  }

  return {
    success: true,
  }
}

export const loginUser = async ({
  email,
  password,
}: LoginPayload) => {
  // 1. Login
  const { error } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    })

  if (error) {
    throw new Error(error.message)
  }

  // 2. Get tenant
  const {
    data: tenantRows,
    error: tenantError,
  } = await supabase.rpc(
    'get_my_tenant_ids'
  )

  if (tenantError) {
    throw new Error(tenantError.message)
  }

  if (!tenantRows?.length) {
    throw new Error(
      'No kitchen found. Please verify your account or sign up.'
    )
  }

  return {
    tenantId: tenantRows[0].tenant_id,
  }
}

export const logoutUser = async () => {
  const { error } =
    await supabase.auth.signOut()

  if (error) {
    throw new Error(error.message)
  }

  return true
}