'use client'

import { useState, useMemo } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Loader2, Mail, Lock, UtensilsCrossed, CheckCircle2, Eye, EyeOff, XCircle } from 'lucide-react'

export default function SignupPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [kitchenName, setKitchenName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  
  // Track which fields the user has interacted with
  const [touched, setTouched] = useState({
    kitchenName: false,
    email: false,
    password: false,
  })
  
  const router = useRouter()

  // --- Real-time Validation Logic ---
  const validators = useMemo(() => {
    return {
      kitchenName: kitchenName.trim().length > 0,
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      password: password.length >= 6,
    }
  }, [kitchenName, email, password])

  const isFormValid = validators.kitchenName && validators.email && validators.password

  // Helper function to handle onBlur
  const handleBlur = (field: keyof typeof touched) => {
    setTouched((prev) => ({ ...prev, [field]: true }))
  }

  const handleSignup = async () => {
    if (!isFormValid) {
      // Force all fields to show errors if they somehow bypassed the disabled button
      setTouched({ kitchenName: true, email: true, password: true })
      return toast.error('Please fix the errors in the form')
    }

    setIsLoading(true)
    const toastId = toast.loading('Creating account...')

    try {
      // 1. Signup
      const { error: signupError } = await supabase.auth.signUp({
        email,
        password,
      })

      if (signupError) {
        if (signupError.message.includes('already registered')) {
          return toast.error('Email already registered. Please login.', { id: toastId })
        }
        throw signupError
      }

      // 2. Login immediately
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (loginError) {
        toast.success('Check your email to verify account', { id: toastId })
        return router.push('/login')
      }

      // 3. Create tenant
      const { error: tenantError } = await supabase.rpc('create_tenant', {
        p_name: kitchenName,
      })

      if (tenantError) throw tenantError

      toast.success('Account & Kitchen ready!', { id: toastId })
      router.push('/dashboard')
    } catch (error: any) {
      toast.error(error.message || 'Signup failed', { id: toastId })
    } finally {
      setIsLoading(false)
    }
  }

  // Helper component for error messages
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
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <Card className="shadow-xl">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-2">
              <div className="rounded-full bg-primary/10 p-3">
                <UtensilsCrossed className="h-6 w-6 text-primary" />
              </div>
            </div>
            <CardTitle>Create your kitchen</CardTitle>
            <CardDescription>Start your digital kitchen</CardDescription>
          </CardHeader>

          <CardContent className="grid gap-4">
            {/* Kitchen Name Input */}
            <div>
              <Label>Kitchen Name</Label>
              <div className="relative">
                <Input 
                  value={kitchenName} 
                  onChange={(e) => setKitchenName(e.target.value)} 
                  onBlur={() => handleBlur('kitchenName')}
                  placeholder="Tasty Bites" 
                  autoComplete="organization"
                  className={`pr-10 ${touched.kitchenName && !validators.kitchenName ? 'border-destructive focus-visible:ring-destructive' : ''} ${touched.kitchenName && validators.kitchenName ? 'border-green-500/50' : ''}`}
                />
                {touched.kitchenName && validators.kitchenName && (
                  <CheckCircle2 className="absolute right-3 top-2.5 h-4 w-4 text-green-500" />
                )}
                {touched.kitchenName && !validators.kitchenName && (
                  <XCircle className="absolute right-3 top-2.5 h-4 w-4 text-destructive" />
                )}
              </div>
              <ErrorMessage show={touched.kitchenName && !validators.kitchenName} message="Kitchen name is required" />
            </div>

            {/* Email Input */}
            <div>
              <Label>Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  type="email" 
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)} 
                  onBlur={() => handleBlur('email')}
                  autoComplete="email"
                  placeholder="chef@example.com"
                  className={`pl-10 pr-10 ${touched.email && !validators.email ? 'border-destructive focus-visible:ring-destructive' : ''} ${touched.email && validators.email ? 'border-green-500/50' : ''}`} 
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
              <Label>Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  type={showPassword ? 'text' : 'password'} 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  onBlur={() => handleBlur('password')}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  className={`pl-10 pr-20 ${touched.password && !validators.password ? 'border-destructive focus-visible:ring-destructive' : ''} ${touched.password && validators.password ? 'border-green-500/50' : ''}`} 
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
              <ErrorMessage show={touched.password && !validators.password} message="Password must be at least 6 characters" />
            </div>

            <Button 
              onClick={handleSignup} 
              disabled={isLoading || !isFormValid}
              className="w-full mt-2 transition-all"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating Account...
                </>
              ) : 'Create Account'}
            </Button>

            <p className="text-sm text-center text-muted-foreground mt-2">
              Already have an account?{' '}
              <button 
                onClick={() => router.push('/login')} 
                className="text-primary font-medium hover:underline cursor-pointer"
              >
                Login
              </button>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}