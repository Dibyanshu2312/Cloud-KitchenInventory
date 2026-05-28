'use client'

import { ReactNode, useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useTenantStore } from '@/store/tenant'
import CreateKitchenDialog from '@/components/ui/CreateKitchenDialog'
import {
  LayoutDashboard, Receipt,ReceiptIndianRupee, UtensilsCrossed,
   Tag, BarChart3, Settings, LogOut,ReceiptText, Wallet,
  ChefHat, Plus, Loader2, Store,Boxes, ShoppingBasket,IndianRupee, ShoppingCart, ChartLine,
} from 'lucide-react'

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
  
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [tenants, setTenants] = useState<any[]>([])
  const [openDialog, setOpenDialog] = useState(false)


  
  //  Zustand store
  const tenantId = useTenantStore((s) => s.tenantId)
  const setTenantId = useTenantStore((s) => s.setTenantId)
  const setTenantIds = useTenantStore((s) => s.setTenantIds)
  const clearTenantContext = useTenantStore((s) => s.clearTenantContext)

  useEffect(() => {
    init()
  }, [])

  const init = async () => {
    const { data } = await supabase.auth.getUser()

    if (!data.user) {
      router.push('/login')
      return
    }

    setUser(data.user)

    // 🔥 get tenant ids
    const { data: tenantRows, error } = await supabase.rpc('get_my_tenant_ids')

    if (error) {
      console.error(error)
      return
    }

    const tenantIds = tenantRows?.map((t: any) => t.tenant_id) || []

    // 🔥 store tenant ids globally
    setTenantIds(tenantIds)

    if (tenantIds.length === 0) {
      setLoading(false)
      return
    }

    // 🔥 fetch tenant details
    const { data: tenantData } = await supabase
      .from('tenants')
      .select('*')
      .in('id', tenantIds)

    setTenants(tenantData || [])

    setLoading(false)
  }

  // 🔥 tenant switch
  const handleTenantChange = (id: string) => {
    setTenantId(id)
    toast.success('Switched kitchen')
    router.refresh()
  }

  // 🔥 logout
  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearTenantContext()
    router.push('/login')
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin mb-3" />
        <p className="text-sm text-gray-500">Loading kitchens...</p>
      </div>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">

      {/* SIDEBAR */}
      <aside className="hidden h-screen w-64 shrink-0 flex-col border-r bg-white md:flex">
        <div className="p-6 flex items-center gap-2 border-b">
          <ChefHat className="h-5 w-5 text-primary" />
          <h2 className="font-bold">KitchenOS</h2>
        </div>

        <nav className="flex-1 overflow-y-auto p-4">
          {navSections.map((section) => (
            <div key={section.title} className="mb-4">
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-widest text-gray-400 uppercase">
                {section.title}
              </p>
              <div className="space-y-2">
                {section.items.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.path

                  return (
                    <Link
                      key={item.name}
                      href={item.path}
                      className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm ${
                        active
                          ? 'bg-black text-white'
                          : 'text-gray-500 hover:bg-gray-100'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.name}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t p-4">
          <div className="mb-3 text-xs text-gray-500">
            <p className="font-medium text-gray-900">Logged in</p>
            <p className="truncate">{user?.email}</p>
          </div>

          <Button variant="ghost" className="w-full justify-start px-3" onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      </aside>

      {/* MAIN */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">

        {/* TOPBAR */}
        <div className="flex items-center justify-between border-b bg-white px-6 py-4">

          {/* LEFT */}
          <div className="flex items-center gap-3">

            {/* TENANT DROPDOWN */}
            <div className="flex items-center border rounded-md px-2">
              <Store className="h-4 w-4 mr-2 text-gray-500" />
              <select
                value={tenantId || ''}
                onChange={(e) => handleTenantChange(e.target.value)}
                className="bg-transparent py-2 outline-none text-sm"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <Button onClick={() => setOpenDialog(true)} size="sm">
              <Plus className="h-4 w-4 mr-1" />
              New Kitchen
            </Button>
          </div>

          {/* RIGHT */}
          <div />
        </div>

        {/* CONTENT */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {children}
        </div>

        {/* CREATE KITCHEN MODAL */}
        <CreateKitchenDialog
          open={openDialog}
          setOpen={setOpenDialog}
          onSuccess={() => router.refresh()}
        />
      </main>
    </div>
  )
}