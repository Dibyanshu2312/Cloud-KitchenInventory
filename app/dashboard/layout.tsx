'use client'

import { ReactNode, useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { User } from '@supabase/supabase-js'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useTenantStore } from '@/store/tenant'
import CreateKitchenDialog from '@/components/ui/CreateKitchenDialog'
import {
  LayoutDashboard, ReceiptIndianRupee, UtensilsCrossed,
  Tag, Settings, LogOut, ReceiptText, Wallet,
  ChefHat, Plus, Loader2, Store, Boxes, ShoppingBasket,
  IndianRupee, ShoppingCart, ChartLine, Menu, X, ChevronDown
} from 'lucide-react'

// Explicit types for better safety
interface Tenant {
  id: string
  name: string
}

const navSections = [
  {
    title: 'Overview',
    items: [
      { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Stocks',
    items: [
      { name: 'Inventory', path: '/dashboard/inventory', icon: Boxes },
      { name: 'Invoices', path: '/dashboard/orders', icon: ReceiptIndianRupee },
      { name: 'Sales', path: '/dashboard/pos', icon: ShoppingCart },
    ],
  },
  {
    title: 'Operations',
    items: [
      { name: 'Dishes', path: '/dashboard/dishes', icon: UtensilsCrossed },
      { name: 'Pricing', path: '/dashboard/pricing', icon: Tag },
      { name: 'Purchase', path: '/dashboard/Purchase', icon: ShoppingBasket },
      { name: 'Receipts', path: '/dashboard/purchase-history', icon: ReceiptText },
    ],
  },
  {
    title: 'Finance',
    items: [
      { name: 'Payouts', path: '/dashboard/payout', icon: Wallet },
      { name: 'Expenses', path: '/dashboard/expenses', icon: IndianRupee },
    ],
  },
  {
    title: 'Insights',
    items: [
      { name: 'Reports', path: '/dashboard/reports', icon: ChartLine },
      { name: 'Settings', path: '/dashboard/settings', icon: Settings },
    ],
  },
]

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [openDialog, setOpenDialog] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  // ✅ INDIVIDUAL ZUSTAND SELECTORS: Prevents infinite loops and caching errors
  const tenantId = useTenantStore((s) => s.tenantId)
  const setTenantId = useTenantStore((s) => s.setTenantId)
  const setTenantIds = useTenantStore((s) => s.setTenantIds)
  const clearTenantContext = useTenantStore((s) => s.clearTenantContext)

  useEffect(() => {
    initAuthAndTenants()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Close mobile menu when route changes
  useEffect(() => {
    setIsMobileMenuOpen(false)
  }, [pathname])

  const initAuthAndTenants = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      setUser(user)

      const { data: tenantRows, error: rpcError } = await supabase.rpc('get_my_tenant_ids')
      if (rpcError) throw rpcError

      const tenantIds = tenantRows?.map((t: { tenant_id: string }) => t.tenant_id) || []
      setTenantIds(tenantIds)

      if (tenantIds.length === 0) {
        setLoading(false)
        return
      }

      const { data: tenantData, error: fetchError } = await supabase
        .from('tenants')
        .select('id, name')
        .in('id', tenantIds)

      if (fetchError) throw fetchError

      const fetchedTenants = tenantData || []
      setTenants(fetchedTenants)

      // Auto-select first tenant if none is currently selected
      if (fetchedTenants.length > 0 && !tenantId) {
        setTenantId(fetchedTenants[0].id)
      }

    } catch (error) {
      console.error('Failed to initialize dashboard:', error)
      toast.error('Failed to load kitchen data.')
    } finally {
      setLoading(false)
    }
  }

  const handleTenantChange = (id: string) => {
    setTenantId(id)
    toast.success('Switched kitchen workspace')
    router.refresh()
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearTenantContext()
    router.push('/login')
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
        <div className="relative flex items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-gray-900" />
          <ChefHat className="h-4 w-4 absolute text-gray-500 animate-pulse" />
        </div>
        <p className="mt-4 text-sm font-medium text-gray-500">Preparing your kitchen...</p>
      </div>
    )
  }

  const SidebarContent = () => (
    <>
      <div className="p-6 flex items-center justify-between border-b">
        <div className="flex items-center gap-2">
          <div className="bg-gray-900 p-1.5 rounded-lg">
            <ChefHat className="h-5 w-5 text-white" />
          </div>
          <h2 className="font-bold text-lg tracking-tight">KitchenOS</h2>
        </div>
        {/* Mobile close button inside drawer */}
        <button 
          onClick={() => setIsMobileMenuOpen(false)}
          className="md:hidden p-2 text-gray-500 hover:bg-gray-100 rounded-md"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 custom-scrollbar" aria-label="Main Navigation">
        {navSections.map((section) => (
          <div key={section.title} className="mb-6">
            <p className="px-3 pb-2 text-[11px] font-bold tracking-wider text-gray-400 uppercase">
              {section.title}
            </p>
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon
                const active = pathname === item.path

                return (
                  <Link
                    key={item.name}
                    href={item.path}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                      active
                        ? 'bg-gray-900 text-white shadow-sm'
                        : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-gray-400'}`} />
                    {item.name}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t p-4 bg-gray-50/50">
        <div className="mb-4 text-xs text-gray-500 px-3">
          <p className="font-medium text-gray-900">Signed in as</p>
          <p className="truncate mt-0.5" title={user?.email}>{user?.email}</p>
        </div>

        <Button 
          variant="ghost" 
          className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg" 
          onClick={handleLogout}
        >
          <LogOut className="mr-2 h-4 w-4" />
          Logout
        </Button>
      </div>
    </>
  )

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8F9FA]">
      
      {/* MOBILE OVERLAY */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-gray-900/50 z-40 md:hidden transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* SIDEBAR (Desktop & Mobile Drawer) */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-64 bg-white border-r shadow-lg transform transition-transform duration-300 ease-in-out flex flex-col
        md:relative md:translate-x-0 md:shadow-none
        ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <SidebarContent />
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        
        {/* TOPBAR */}
        <header className="flex items-center justify-between border-b bg-white px-4 md:px-6 py-3 shrink-0 shadow-sm z-10">
          <div className="flex items-center gap-3">
            
            {/* Mobile menu toggle */}
            <button 
              onClick={() => setIsMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-gray-500 hover:bg-gray-100 rounded-md transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            
            {/* TENANT DROPDOWN (Enhanced UI) */}
            {tenants.length > 0 && (
              <div className="relative group flex items-center border border-gray-200 rounded-lg bg-gray-50 hover:bg-gray-100 hover:border-gray-300 transition-all">
                <div className="absolute left-3 pointer-events-none text-gray-500 group-hover:text-gray-700">
                  <Store className="h-4 w-4" />
                </div>
                <select
                  aria-label="Select Kitchen"
                  value={tenantId || ''}
                  onChange={(e) => handleTenantChange(e.target.value)}
                  className="appearance-none bg-transparent py-2 pl-9 pr-10 outline-none text-sm font-semibold text-gray-800 cursor-pointer w-full max-w-[200px] truncate"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 pointer-events-none text-gray-400 group-hover:text-gray-600">
                  <ChevronDown className="h-4 w-4" />
                </div>
              </div>
            )}
          </div>

          {/* NEW KITCHEN BUTTON */}
          <Button 
            onClick={() => setOpenDialog(true)} 
            size="sm" 
            className="rounded-lg shadow-sm"
            variant={tenants.length === 0 ? "default" : "outline"}
          >
            <Plus className="h-4 w-4 md:mr-2" />
            <span className="hidden md:inline">New Kitchen</span>
          </Button>
        </header>

        {/* PAGE CONTENT */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-8">
          {tenants.length === 0 && !loading ? (
            <div className="flex flex-col items-center justify-center h-full max-w-md mx-auto text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="h-20 w-20 bg-gray-100 rounded-full flex items-center justify-center mb-6 border-4 border-white shadow-sm">
                <ChefHat className="h-10 w-10 text-gray-400" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 tracking-tight">No kitchens found</h3>
              <p className="mt-2 text-gray-500 mb-8 leading-relaxed">
                It looks like you don't belong to any workspaces yet. Get started by setting up your first kitchen profile.
              </p>
              <Button onClick={() => setOpenDialog(true)} size="lg" className="w-full sm:w-auto shadow-md">
                <Plus className="h-4 w-4 mr-2" />
                Create a Kitchen Workspace
              </Button>
            </div>
          ) : (
            <div className="mx-auto max-w-7xl animate-in fade-in duration-300">
              {children}
            </div>
          )}
        </div>

        {/* MODALS */}
        <CreateKitchenDialog
          open={openDialog}
          setOpen={setOpenDialog}
          onSuccess={() => {
            initAuthAndTenants()
          }}
        />
      </main>
    </div>
  )
}