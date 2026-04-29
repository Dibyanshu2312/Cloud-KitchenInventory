import { createBrowserClient } from '@supabase/ssr'

const createSupabaseClient = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )

const createNoopSupabaseClient = () => ({
  auth: {
    getUser: async () => ({
      data: { user: null },
      error: new Error('Supabase environment variables are not configured.'),
    }),
    signInWithPassword: async () => ({
      data: { user: null, session: null },
      error: new Error('Supabase environment variables are not configured.'),
    }),
    signUp: async () => ({
      data: { user: null, session: null },
      error: new Error('Supabase environment variables are not configured.'),
    }),
    signOut: async () => ({
      error: new Error('Supabase environment variables are not configured.'),
    }),
  },
  rpc: async () => ({
    data: null,
    error: new Error('Supabase environment variables are not configured.'),
  }),
  from: () => ({
    select: () => ({
      eq: async () => ({
        data: null,
        error: new Error('Supabase environment variables are not configured.'),
      }),
      in: async () => ({
        data: null,
        error: new Error('Supabase environment variables are not configured.'),
      }),
    }),
    insert: async () => ({
      data: null,
      error: new Error('Supabase environment variables are not configured.'),
    }),
  }),
})

export const supabase =
  typeof window !== 'undefined' &&
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? createSupabaseClient()
    : (createNoopSupabaseClient() as ReturnType<typeof createBrowserClient>)