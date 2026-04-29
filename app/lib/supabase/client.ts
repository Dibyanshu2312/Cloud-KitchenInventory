import { createBrowserClient } from '@supabase/ssr'

const createSupabaseClient = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )

export const supabase =
  typeof window !== 'undefined'
    ? createSupabaseClient()
    : ({} as ReturnType<typeof createBrowserClient>)