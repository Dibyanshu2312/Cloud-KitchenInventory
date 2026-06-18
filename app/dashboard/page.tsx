'use client'

import { useEffect, useMemo, useState } from 'react'
import { eachDayOfInterval, endOfMonth, format, startOfMonth } from 'date-fns'
import { toast } from 'sonner'
import { CalendarDays, Package, ShoppingBag, Sparkles, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'

import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type OrderRow = {
  id: string
  channel: 'zomato' | 'swiggy' | 'direct' | 'website'
  gross_amount: number
  platform_fee: number
  additional_charges: number
  net_amount: number
  status: 'completed' | 'pending' | 'refunded'
  created_at: string
  customer_name?: string | null
  customer_phone?: string | null
}

type OrderItemRow = {
  dish_id: string
  dish_name: string
  quantity: number
  selling_price_snapshot: number
}

type ExpenseRow = {
  expense_date: string
  amount: number | null
  description?: string | null
}

type PurchaseRow = {
  id: string
  created_at: string
  vendor_name: string | null
  invoice_no: string | null
  quantity_change: number | null
  purchase_price_snapshot: number | null
}

type ProductRow = {
  id: string
  name: string
  unit: string
  current_stock: number
  base_limit: number
}

type DailySalesPoint = {
  dateKey: string
  label: string
  value: number
}

type DishStat = {
  dish_id: string
  dish_name: string
  quantity: number
  revenue: number
}

const salesChartConfig = {
  sales: {
    label: 'Revenue',
    color: 'hsl(24 95% 52%)',
  },
} satisfies ChartConfig

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0)

const formatMonthLabel = (monthValue: string) => {
  const monthDate = new Date(`${monthValue}-01T00:00:00`)
  if (Number.isNaN(monthDate.getTime())) return monthValue
  return format(monthDate, 'LLLL yyyy')
}


const formatDateKey = (date: Date) => format(date, 'yyyy-MM-dd')

const formatDisplayDate = (value: string) => format(new Date(value), 'dd MMM yyyy')

const isWithinMonth = (value: string, monthValue: string) => value.startsWith(monthValue)

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

const pad2 = (value: number) => String(value).padStart(2, '0')

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Card key={item} className="animate-pulse border-slate-200/70 bg-white/90">
            <CardHeader className="space-y-0 pb-3">
              <div className="h-4 w-28 rounded bg-slate-200" />
            </CardHeader>
            <CardContent>
              <div className="h-8 w-24 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-32 rounded bg-slate-100" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
          <Card className="animate-pulse border-slate-200/70 bg-white/90">
          <CardHeader>
            <div className="h-4 w-36 rounded bg-slate-200" />
          </CardHeader>
          <CardContent className="h-72 rounded-none bg-slate-100/70" />
        </Card>
        <Card className="animate-pulse border-slate-200/70 bg-white/90">
          <CardHeader>
            <div className="h-4 w-36 rounded bg-slate-200" />
          </CardHeader>
          <CardContent className="space-y-3">
            {[1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="h-14 rounded-2xl bg-slate-100" />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function DashboardHome() {
  const tenantId = useTenantStore((s) => s.tenantId)
  const [selectedMonth, setSelectedMonth] = useState(() => format(new Date(), 'yyyy-MM'))
  const [isLoading, setIsLoading] = useState(true)

  const [orders, setOrders] = useState<OrderRow[]>([])
  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [purchases, setPurchases] = useState<PurchaseRow[]>([])
  const [totalPayouts, setTotalPayouts] = useState<number>(0)
  const [products, setProducts] = useState<ProductRow[]>([])
  const [topDishes, setTopDishes] = useState<DishStat[]>([])

  useEffect(() => {
    if (!tenantId) return

    const loadDashboard = async () => {
      setIsLoading(true)

      try {
        const monthStart = startOfMonth(new Date(`${selectedMonth}-01T00:00:00`))
        const monthEnd = endOfMonth(monthStart)
        const monthStartIso = monthStart.toISOString()
        const monthEndIso = monthEnd.toISOString()

        const [ordersRes, expensesRes, purchasesRes, productsRes, payoutsRes] = await Promise.all([
          supabase.rpc('get_orders', { p_tenant_id: tenantId }),
          supabase
            .from('expenses')
            .select('expense_date, amount, description')
            .eq('tenant_id', tenantId)
            .gte('expense_date', format(monthStart, 'yyyy-MM-dd'))
            .lte('expense_date', format(monthEnd, 'yyyy-MM-dd'))
            .order('expense_date', { ascending: false }),
          supabase
            .from('inventory_logs')
            .select('id, created_at, vendor_name, invoice_no, quantity_change, purchase_price_snapshot, reason')
            .eq('tenant_id', tenantId)
            .eq('reason', 'purchase')
            .gte('created_at', monthStartIso)
            .lte('created_at', monthEndIso)
            .order('created_at', { ascending: false }),
          supabase
            .from('products')
            .select('id, name, unit, current_stock, base_limit')
            .eq('tenant_id', tenantId)
            .order('current_stock', { ascending: true }),
          supabase
            .from('payouts')
            .select('end_date, received_amount')
            .eq('tenant_id', tenantId)
            .gte('end_date', format(monthStart, 'yyyy-MM-dd'))
            .lte('end_date', format(monthEnd, 'yyyy-MM-dd')),
        ])

        if (ordersRes.error) throw ordersRes.error
        if (expensesRes.error) throw expensesRes.error
        if (purchasesRes.error) throw purchasesRes.error
        if (productsRes.error) throw productsRes.error
        if (payoutsRes.error) throw payoutsRes.error

        const parsedOrders = ((ordersRes.data || []) as OrderRow[])
          .map((order: OrderRow) => ({
            ...order,
            gross_amount: Number(order.gross_amount) || 0,
            platform_fee: Number(order.platform_fee) || 0,
            additional_charges: Number(order.additional_charges) || 0,
            net_amount: Number(order.net_amount) || 0,
          }))
          .filter((order: OrderRow) => isWithinMonth(order.created_at, selectedMonth))
          .sort((left: OrderRow, right: OrderRow) => right.created_at.localeCompare(left.created_at))

        const monthExpenses = (expensesRes.data || []).map((expense: ExpenseRow) => ({
          ...expense,
          amount: Number(expense.amount) || 0,
        }))

        const monthPurchases = (purchasesRes.data || []).map((purchase: PurchaseRow) => ({
          ...purchase,
          quantity_change: Number(purchase.quantity_change) || 0,
          purchase_price_snapshot: Number(purchase.purchase_price_snapshot) || 0,
        }))

        const monthProducts = (productsRes.data || []).map((product: ProductRow) => ({
          ...product,
          current_stock: Number(product.current_stock) || 0,
          base_limit: Number(product.base_limit) || 0,
        }))

        const monthPayouts = (payoutsRes.data || []).map((p: { end_date: string; received_amount: number | null }) => {
          const raw = p.received_amount ?? 0
          const parsed = parseFloat(String(raw).replace(/,/g, ''))
          return Number.isFinite(parsed) ? parsed : 0
        })

        const payoutsSum = monthPayouts.reduce((s: number, v: number) => s + v, 0)

        const itemResults = await Promise.all(
          parsedOrders.map(async (order: OrderRow) => {
            const { data, error } = await supabase.rpc('get_order_items', {
              p_order_id: order.id,
            })

            if (error) {
              toast.error(error.message)
              return [] as OrderItemRow[]
            }


            return ((data || []) as OrderItemRow[]).map((item) => ({
              ...item,
              quantity: Number(item.quantity) || 0,
              selling_price_snapshot: Number(item.selling_price_snapshot) || 0,
            }))
          })
        )

        const itemRows = itemResults.flat()

        const dishMap = new Map<string, DishStat>()
        itemRows.forEach((item) => {
          const current = dishMap.get(item.dish_id) || {
            dish_id: item.dish_id,
            dish_name: item.dish_name,
            quantity: 0,
            revenue: 0,
          }

          current.quantity += item.quantity
          current.revenue += item.quantity * item.selling_price_snapshot
          dishMap.set(item.dish_id, current)
        })

        setOrders(parsedOrders)
        setExpenses(monthExpenses)
        setPurchases(monthPurchases)
        setTotalPayouts(payoutsSum)
        setProducts(monthProducts)
        setTopDishes(Array.from(dishMap.values()).sort((left, right) => right.quantity - left.quantity).slice(0, 5))
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Failed to load dashboard data'
        toast.error(message)
        setOrders([])
        setExpenses([])
        setPurchases([])
        setProducts([])
        setTopDishes([])
      } finally {
        setIsLoading(false)
      }
    }

    loadDashboard()
  }, [tenantId, selectedMonth])

  const selectedMonthDate = useMemo(() => new Date(`${selectedMonth}-01T00:00:00`), [selectedMonth])
  const daysInMonth = useMemo(
    () => eachDayOfInterval({ start: startOfMonth(selectedMonthDate), end: endOfMonth(selectedMonthDate) }),
    [selectedMonthDate]
  )

  const dailySales = useMemo<DailySalesPoint[]>(() => {
    const salesByDay = new Map<string, number>()

    orders.forEach((order) => {
      const key = formatDateKey(new Date(order.created_at))
      salesByDay.set(key, (salesByDay.get(key) || 0) + order.net_amount)
    })

    return daysInMonth.map((day) => {
      const key = formatDateKey(day)
      return {
        dateKey: key,
        label: format(day, 'd'),
        value: salesByDay.get(key) || 0,
      }
    })
  }, [daysInMonth, orders])

  const salesChartData = useMemo(
    () =>
      dailySales.map((point) => ({
        day: point.label,
        sales: point.value,
        dateKey: point.dateKey,
      })),
    [dailySales]
  )

  const metrics = useMemo(() => {
    const totalRevenue = totalPayouts
    const totalExpenses = expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0)
    const totalStockPurchases = purchases.reduce(
      (sum, purchase) => sum + Math.abs(Number(purchase.quantity_change || 0)) * Number(purchase.purchase_price_snapshot || 0),
      0
    )

    return {
      orders: orders.length,
      totalRevenue,
      totalExpenses,
      totalStockPurchases,
    }
  }, [orders, expenses, purchases, totalPayouts])

  const averageSales = useMemo(() => {
    const nonZeroDays = dailySales.filter((point) => point.value > 0)
    if (nonZeroDays.length === 0) return 0

    return nonZeroDays.reduce((sum, point) => sum + point.value, 0) / nonZeroDays.length
  }, [dailySales])

  const lowStockProducts = useMemo(() => {
    return products
      .filter((product) => product.current_stock <= product.base_limit)
      .sort((left, right) => {
        const leftGap = left.base_limit - left.current_stock
        const rightGap = right.base_limit - right.current_stock
        if (rightGap !== leftGap) return rightGap - leftGap
        return left.name.localeCompare(right.name)
      })
  }, [products])

  const lowStockPreview = useMemo(() => lowStockProducts.slice(0, 5), [lowStockProducts])

  const peakSalesDay = useMemo(
    () => dailySales.reduce<DailySalesPoint | null>((peak, point) => (!peak || point.value > peak.value ? point : peak), null),
    [dailySales]
  )

  const recentPurchases = useMemo(() => purchases.slice(0, 5), [purchases])
  const recentSales = useMemo(() => orders.slice(0, 5), [orders])
  const selectedDate = useMemo(() => new Date(`${selectedMonth}-01T00:00:00`), [selectedMonth])
  const selectedMonthIndex = selectedDate.getMonth()
  const selectedMonthName = monthNames[selectedMonthIndex]
  const selectedYear = selectedDate.getFullYear()
  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear()
    return Array.from({ length: 11 }, (_, index) => currentYear - 5 + index)
  }, [])

  const setMonthIndex = (monthIndex: number) => {
    setSelectedMonth(`${selectedYear}-${pad2(monthIndex + 1)}`)
  }

  const setYear = (year: number) => {
    setSelectedMonth(`${year}-${pad2(selectedMonthIndex + 1)}`)
  }

  return (
    <div className="relative w-full space-y-4">
      <div className="absolute inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(circle_at_top_right,#fff7ed_0%,#f8fafc_45%,#ffffff_100%)]" />

      <section className="flex flex-col gap-3 border-b border-slate-200/70 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-1.5">
          <p className="text-xs uppercase tracking-[0.35em] text-slate-500">Dashboard</p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Kitchen performance</h1>
          <p className="text-sm text-slate-600">
            Track sales, costs, inventory risk, and the most recent activity for the selected month.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start rounded-none border border-slate-200 bg-white px-4 py-3 shadow-sm lg:self-auto">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">Month</p>
            <div className="flex items-center gap-2">
              <Select value={selectedMonthName} onValueChange={(value) => setMonthIndex(monthNames.indexOf(value as (typeof monthNames)[number]))}>
                <SelectTrigger className="w-37.5 bg-slate-50">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  {monthNames.map((month) => (
                    <SelectItem key={month} value={month}>
                      {month}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={String(selectedYear)} onValueChange={(value) => setYear(Number(value))}>
                <SelectTrigger className="w-27.5 bg-slate-50">
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </section>

      {isLoading ? (
        <DashboardSkeleton />
      ) : (
        <>
          <section className="grid gap-3 lg:grid-cols-4">
            <MetricCard title="No. of orders" value={metrics.orders} icon={ShoppingBag} hint={formatMonthLabel(selectedMonth)} tone="slate" />
            <MetricCard title="Total revenue" value={money(metrics.totalRevenue)} icon={TrendingUp} hint="Net revenue for the month" tone="emerald" />
            <MetricCard title="Expenses" value={money(metrics.totalExpenses)} icon={Sparkles} hint="Recorded expenses in the month" tone="amber" />
            <MetricCard title="Stock purchases" value={money(metrics.totalStockPurchases)} icon={Package} hint="Inventory purchases in rupees" tone="blue" />
          </section>

          <section className="grid gap-3 xl:grid-cols-2">
            <Card className="border border-slate-200/70 bg-white/95 shadow-[0_24px_64px_-48px_rgba(15,23,42,0.45)]">
              <CardHeader className="border-b border-slate-100 pb-4">
                <CardTitle className="text-lg text-slate-950">Top selling dishes</CardTitle>
                <p className="text-sm text-slate-500">Based on dish quantity sold in the selected month</p>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-slate-50/80 text-xs uppercase tracking-[0.18em] text-slate-400">
                    <TableRow>
                      <TableHead className="px-5 py-3">Dish</TableHead>
                      <TableHead className="px-5 py-3 text-right">Qty</TableHead>
                      <TableHead className="px-5 py-3 text-right">Revenue</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topDishes.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="px-5 py-8 text-center text-slate-500">
                          No dish sales found for this month.
                        </TableCell>
                      </TableRow>
                    ) : (
                      topDishes.map((dish, index) => (
                        <TableRow key={dish.dish_id} className="hover:bg-slate-50/50">
                          <TableCell className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-amber-100 text-xs font-semibold text-amber-800">
                                {index + 1}
                              </div>
                              <div>
                                <p className="font-medium text-slate-900">{dish.dish_name}</p>
                                <p className="text-xs text-slate-500">Dish ID {dish.dish_id}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="px-5 py-4 text-right tabular-nums text-slate-700">{dish.quantity}</TableCell>
                          <TableCell className="px-5 py-4 text-right tabular-nums font-medium text-emerald-700">
                            {money(dish.revenue)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="border border-slate-200/70 bg-white/95 shadow-[0_24px_64px_-48px_rgba(15,23,42,0.45)]">
              <CardHeader className="border-b border-slate-100 pb-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <CardTitle className="text-lg text-slate-950">Low stock</CardTitle>
                    <p className="text-sm text-slate-500">Products needing refill</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                  <p>{lowStockProducts.length}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
       
                <div className="overflow-hidden rounded-3xl border border-slate-200">
                  <Table>
                    <TableHeader className="bg-slate-50/80 text-xs uppercase tracking-[0.18em] text-slate-400">
                      <TableRow>
                        <TableHead className="px-5 py-3">Product</TableHead>
                        <TableHead className="px-5 py-3 text-right">Stock</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lowStockPreview.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={2} className="px-5 py-8 text-center text-slate-500">
                            No low stock products found.
                          </TableCell>
                        </TableRow>
                      ) : (
                        lowStockPreview.map((product, index) => (
                          <TableRow key={product.id} className="hover:bg-slate-50/50">
                            <TableCell className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-100 text-[10px] font-semibold text-rose-700">
                                  {index + 1}
                                </div>
                                <div>
                                  <p className="font-medium text-slate-900">{product.name}</p>
                                  <p className="text-xs text-slate-500">Limit {product.base_limit}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="px-5 py-4 text-right tabular-nums font-medium text-rose-700">
                              {product.current_stock}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-3">
            <Card className="overflow-hidden border border-slate-200/70 bg-linear-to-br from-white via-white to-amber-50/30 shadow-[0_24px_64px_-48px_rgba(15,23,42,0.45)]">
              <CardHeader className="border-b border-slate-100/90 pb-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-[0.24em]">
                        Revenue trend
                      </Badge>
                      <span className="text-xs text-slate-400">{formatMonthLabel(selectedMonth)}</span>
                    </div>
                    <CardTitle className="text-lg text-slate-950">Daily sales</CardTitle>
                    <p className="max-w-xl text-sm text-slate-500">
                      A compact view of the month’s sales rhythm, highlighting the strongest day and the average daily run rate.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:min-w-65">
                    <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 backdrop-blur">
                      <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Peak day</p>
                      <p className="mt-1 text-lg font-semibold text-slate-950">{peakSalesDay ? money(peakSalesDay.value) : money(0)}</p>
                      <p className="text-xs text-slate-500">{peakSalesDay ? `Day ${peakSalesDay.label}` : 'No sales yet'}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 backdrop-blur">
                      <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Average day</p>
                      <p className="mt-1 text-lg font-semibold text-slate-950">{money(averageSales)}</p>
                      <p className="text-xs text-slate-500">Across active selling days</p>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-6">
                {dailySales.every((point) => point.value === 0) ? (
                  <div className="flex h-80 items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
                    No sales for the selected month.
                  </div>
                ) : (
                  <ChartContainer config={salesChartConfig} className="h-80 w-full aspect-auto">
                    <BarChart data={salesChartData} margin={{ left: 8, right: 12, top: 10 }} barCategoryGap="24%">
                      <defs>
                        <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(24 95% 52%)" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="hsl(24 95% 52%)" stopOpacity={0.45} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="rgba(148,163,184,0.18)" />
                      <XAxis
                        dataKey="day"
                        axisLine={false}
                        tickLine={false}
                        tickMargin={10}
                        interval="preserveStartEnd"
                      />
                      <ChartTooltip
                        cursor={false}
                        content={<ChartTooltipContent indicator="dot" labelFormatter={(value) => `Day ${value}`} />}
                      />
                      <Bar dataKey="sales" fill="url(#fillSales)" radius={[10, 10, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ChartContainer>
                )}
              </CardContent>
            </Card>

          </section>

          <section className="grid gap-3 xl:grid-cols-2">
            <Card className="border border-slate-200/70 bg-white/95 shadow-[0_24px_64px_-48px_rgba(15,23,42,0.45)]">
              <CardHeader className="border-b border-slate-100 pb-4">
                <CardTitle className="text-lg text-slate-950">Recent purchases</CardTitle>
                <p className="text-sm text-slate-500">Latest stock purchase entries for the month</p>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-slate-50/80 text-xs uppercase tracking-[0.18em] text-slate-400">
                    <TableRow>
                      <TableHead className="px-5 py-3">Date</TableHead>
                      <TableHead className="px-5 py-3">Vendor</TableHead>
                      <TableHead className="px-5 py-3 text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentPurchases.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="px-5 py-8 text-center text-slate-500">
                          No recent purchases found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      recentPurchases.map((purchase) => {
                        const total = Math.abs(Number(purchase.quantity_change || 0)) * Number(purchase.purchase_price_snapshot || 0)
                        return (
                          <TableRow key={purchase.id} className="hover:bg-slate-50/50">
                            <TableCell className="px-5 py-4 text-slate-600">{formatDisplayDate(purchase.created_at)}</TableCell>
                            <TableCell className="px-5 py-4">
                              <div>
                                <p className="font-medium text-slate-900">{purchase.vendor_name || 'Vendor'}</p>
                                <p className="text-xs text-slate-500">{purchase.invoice_no || 'No invoice'}</p>
                              </div>
                            </TableCell>
                            <TableCell className="px-5 py-4 text-right tabular-nums font-medium text-slate-900">{money(total)}</TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="border border-slate-200/70 bg-white/95 shadow-[0_24px_64px_-48px_rgba(15,23,42,0.45)]">
              <CardHeader className="border-b border-slate-100 pb-4">
                <CardTitle className="text-lg text-slate-950">Recent sales</CardTitle>
                <p className="text-sm text-slate-500">Latest orders in the selected month</p>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-slate-50/80 text-xs uppercase tracking-[0.18em] text-slate-400">
                    <TableRow>
                      <TableHead className="px-5 py-3">Date</TableHead>
                      <TableHead className="px-5 py-3">Customer</TableHead>
                      <TableHead className="px-5 py-3 text-right">Net</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentSales.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="px-5 py-8 text-center text-slate-500">
                          No recent sales found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      recentSales.map((order) => (
                        <TableRow key={order.id} className="hover:bg-slate-50/50">
                          <TableCell className="px-5 py-4 text-slate-600">{formatDisplayDate(order.created_at)}</TableCell>
                          <TableCell className="px-5 py-4">
                            <div>
                              <p className="font-medium text-slate-900">{order.customer_name || 'Walk-in'}</p>
                              <div className="mt-1 flex flex-wrap gap-2">
                                <Badge variant="secondary" className="rounded-full px-2.5 py-0.5 capitalize">
                                  {order.channel}
                                </Badge>
                                <Badge variant="outline" className="rounded-full px-2.5 py-0.5 capitalize">
                                  {order.status}
                                </Badge>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="px-5 py-4 text-right tabular-nums font-medium text-emerald-700">{money(order.net_amount)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  )
}

function MetricCard({
  title,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  title: string
  value: string | number
  hint: string
  icon: typeof ShoppingBag
  tone: 'slate' | 'emerald' | 'amber' | 'blue'
}) {
  const toneClasses = {
    slate: 'bg-slate-900 text-white',
    emerald: 'bg-emerald-600 text-white',
    amber: 'bg-amber-500 text-white',
    blue: 'bg-sky-600 text-white',
  }

  return (
    <Card className="border border-slate-200/70 bg-white/95 shadow-[0_24px_64px_-48px_rgba(15,23,42,0.45)] transition-transform duration-200 hover:-translate-y-0.5">
      <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-slate-400">{title}</p>
          <CardTitle className="mt-2 text-2xl font-semibold text-slate-950">{value}</CardTitle>
        </div>
        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${toneClasses[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardHeader>
      <CardContent className="pt-0 text-sm text-slate-500">{hint}</CardContent>
    </Card>
  )
}