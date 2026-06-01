'use client'

import { useState, useMemo } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useTenantStore } from '@/store/tenant'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Loader2, Mail, Lock, LogIn, CheckCircle2, Eye, EyeOff, XCircle } from 'lucide-react'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  
  // Track which fields the user has clicked into
  const [touched, setTouched] = useState({
    email: false,
    password: false,
  })

  const router = useRouter()
  const setTenant = useTenantStore((s) => s.setTenantId)

  // --- Real-time Validation Logic ---
  const validators = useMemo(() => {
    return {
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      password: password.length > 0, // Just checking it's not empty for login
    }
  }, [email, password])

  const isFormValid = validators.email && validators.password

  const handleBlur = (field: keyof typeof touched) => {
    setTouched((prev) => ({ ...prev, [field]: true }))
  }

  const handleLogin = async () => {
    if (!isFormValid) {
      setTouched({ email: true, password: true })
      return toast.error('Please provide a valid email and password')
    }

    setIsLoading(true)
    const toastId = toast.loading('Signing you in...')

    try {
      // 1. Login
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) throw error

      // 2. Get tenant
      const { data: tenantRows, error: tenantError } = await supabase.rpc('get_my_tenant_ids')
      
      if (tenantError) throw tenantError

      if (!tenantRows?.length) {
        throw new Error('No kitchen found. Please verify your account or sign up.')
      }

      // 3. Set tenant
      setTenant(tenantRows[0].tenant_id)

      toast.success('Welcome back!', { id: toastId })
      router.push('/dashboard')
    } catch (error: any) {
      toast.error(error.message || 'Login failed', { id: toastId })
    } finally {
      setIsLoading(false)
    }
  }

  // Helper component for smooth error messages
  const ErrorMessage = ({ show, message }: { show: boolean; message: string }) => (
    <AnimatePresence>
      {show && (
        <motion.p
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          className="text-xs text-destructive mt-1"
        >
          {message}
        </motion.p>
      )}
    </AnimatePresence>
  )

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fafafa] px-4 dark:bg-zinc-950">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }} 
        animate={{ opacity: 1, scale: 1 }} 
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <Card className="shadow-xl border-zinc-200 dark:border-zinc-800">
          <CardHeader className="text-center">
            <motion.div 
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              className="flex justify-center mb-2"
            >
              <div className="rounded-full bg-primary/10 p-3">
                <LogIn className="h-6 w-6 text-primary" />
              </div>
            </motion.div>
            <CardTitle className="text-2xl font-bold tracking-tight">Welcome Back</CardTitle>
            <CardDescription>Login to your kitchen dashboard</CardDescription>
          </CardHeader>

          <CardContent className="grid gap-4">
            {/* Email Input */}
            <div>
              <Label htmlFor="email">Email</Label>
              <div className="relative mt-1">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  id="email"
                  type="email" 
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)} 
                  onBlur={() => handleBlur('email')}
                  autoComplete="email"
                  placeholder="chef@example.com" 
                  className={`pl-10 pr-10 bg-zinc-50/50 dark:bg-zinc-900 ${touched.email && !validators.email ? 'border-destructive focus-visible:ring-destructive' : ''} ${touched.email && validators.email ? 'border-green-500/50' : ''}`}
                />
                {touched.email && validators.email && (
                  <CheckCircle2 className="absolute right-3 top-2.5 h-4 w-4 text-green-500" />
                )}
                {touched.email && !validators.email && (
                  <XCircle className="absolute right-3 top-2.5 h-4 w-4 text-destructive" />
                )}
              </div>
              <ErrorMessage show={touched.email && !validators.email} message="Please enter a valid email address" />
            </div>

            {/* Password Input */}
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {/* <button className="text-xs text-primary hover:underline underline-offset-4">
                  Forgot?
                </button> */}
              </div>
              <div className="relative mt-1">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  id="password"
                  type={showPassword ? 'text' : 'password'} 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  onBlur={() => handleBlur('password')}
                  autoComplete="current-password"
                  placeholder="••••••••" 
                  className={`pl-10 pr-20 bg-zinc-50/50 dark:bg-zinc-900 ${touched.password && !validators.password ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <ErrorMessage show={touched.password && !validators.password} message="Password is required" />
            </div>

            <motion.div whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}>
              <Button 
                onClick={handleLogin} 
                disabled={isLoading || !isFormValid}
                className="w-full mt-2 font-semibold transition-all"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing In...
                  </>
                ) : 'Sign In'}
              </Button>
            </motion.div>

            <div className="relative mt-2">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-zinc-200 dark:border-zinc-800" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[#fafafa] px-2 text-muted-foreground dark:bg-zinc-950">
                  New here?
                </span>
              </div>
            </div>

            <p className="text-sm text-center text-muted-foreground mt-2">
              Don't have a kitchen yet?{' '}
              <button 
                onClick={() => router.push('/signup')} 
                className="text-primary font-medium hover:underline underline-offset-4 transition-colors"
              >
                Create account
              </button>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}