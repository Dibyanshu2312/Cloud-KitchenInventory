'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usePagination, PaginationControls } from '@/components/ui/pagination'
import { toast } from 'sonner'
import { Calendar, Download, FileDown, Loader2, Sparkles } from 'lucide-react'
import DatePicker, { DateRangePicker } from '@/components/ui/date-picker'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'

type OrderRow = {
  id: string
  created_at: string
  net_amount: number | null
}

type OrderItemRow = {
  quantity: number
  purchase_cost_snapshot: number | null
}

type PurchaseRow = {
  created_at: string
  quantity_change: number | null
  purchase_price_snapshot: number | null
  reason: string
}

type ExpenseRow = {
  expense_date: string
  amount: number | null
}

type PayoutRow = {
  id: string
  channel: string
  end_date: string
  received_amount: number | null
}

type PayoutTableRow = {
  dateKey: string
  displayDate: string
  zomato: number
  swiggy: number
  personal: number
  website: number
}

type ReportRow = {
  dateKey: string
  displayDate: string
  expenses: number
  totalCost: number
  salesExpected: number
  purchases: number
  payouts: number
}

type ExportRow = {
  Date: string
  Expenses: number | string
  'Total Cost': number | string
  'Sales Expected': number | string
  Purchases: number | string
  'Payouts Received': number | string
}

const pad2 = (value: number) => String(value).padStart(2, '0')

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0)

const moneyOrNil = (value: number) => (value === 0 ? '-' : money(value))

const formatDisplayDate = (date: Date) => {
  const shortYear = String(date.getFullYear()).slice(-2)
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${shortYear}`
}

const formatFullDisplayDate = (date: Date) => {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`
}

const toStartOfDay = (date: Date) => {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

const parseDisplayDate = (value: string) => {
  const parts = value.split('/')
  if (parts.length !== 3) return null

  const day = Number(parts[0])
  const month = Number(parts[1])
  const yearRaw = parts[2]
  const yearNum = Number(yearRaw)

  if (!day || !month || !yearNum) return null

  let year = yearNum
  if (yearRaw.length === 2) {
    year = 2000 + yearNum
  } else if (yearRaw.length !== 4) {
    return null
  }

  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }

  return date
}

const formatFromIso = (value: string) => {
  const parts = value.split('-').map(Number)
  if (parts.length !== 3) return ''
  const [year, month, day] = parts
  if (!year || !month || !day) return ''
  return formatFullDisplayDate(new Date(year, month - 1, day))
}

const toIsoDate = (value: string) => {
  const date = parseDisplayDate(value)
  if (!date) return null
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

const clampFutureDate = (value: string, today: Date) => {
  const parsed = parseDisplayDate(value)
  if (!parsed) return value
  const inputDate = toStartOfDay(parsed)
  if (inputDate.getTime() > today.getTime()) {
    return formatDisplayDate(today)
  }
  return value
}

const startOfDayIso = (value: string) => {
  const iso = toIsoDate(value)
  if (!iso) return null
  return new Date(`${iso}T00:00:00`).toISOString()
}

const endOfDayIso = (value: string) => {
  const iso = toIsoDate(value)
  if (!iso) return null
  return new Date(`${iso}T23:59:59.999`).toISOString()
}

const buildDateRange = (start: Date, end: Date) => {
  const days: Date[] = []
  const cursor = new Date(start)
  while (cursor.getTime() <= end.getTime()) {
    days.push(new Date(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

const formatKey = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

const getIsoDateKey = (value: string) => value.slice(0, 10)

const parsePayoutAmount = (value: number | string | null) => {
  const parsed = Number.parseFloat(String(value ?? 0).replace(/,/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

const getPayoutDateKey = (row: { end_date?: string | null; start_date?: string | null; created_at?: string | null }) => {
  if (row.end_date) return getIsoDateKey(row.end_date)
  if ((row as any).start_date) return getIsoDateKey((row as any).start_date)
  if ((row as any).created_at) return getIsoDateKey((row as any).created_at)
  return null
}

const payoutColumns = [
  { key: 'zomato', label: 'Zomato' },
  { key: 'swiggy', label: 'Swiggy' },
  { key: 'personal', label: 'Personal' },
  { key: 'website', label: 'Website' },
] as const

const normalizePayoutChannel = (channel: string) => {
  const value = channel.trim().toLowerCase()
  if (value.includes('zom')) return 'zomato'
  if (value.includes('swig') || value.includes('sqig')) return 'swiggy'
  if (value.includes('person') || value === 'direct') return 'personal'
  if (value.includes('web')) return 'website'
  return null
}

export default function ReportsPage() {
  const tenantId = useTenantStore((s) => s.tenantId)
  const pickerRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const todayDate = toStartOfDay(new Date())
  const today = formatDisplayDate(todayDate)

  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [rows, setRows] = useState<ReportRow[]>([])
  const [activeTab, setActiveTab] = useState<'daily' | 'payouts'>('daily')
  const [payoutHistory, setPayoutHistory] = useState<PayoutRow[]>([])
  const [isLoadingPayouts, setIsLoadingPayouts] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 31
  const payoutsPager = usePagination(payoutHistory, 8)
  const payoutTableRows = useMemo<PayoutTableRow[]>(() => {
    const grouped = new Map<string, PayoutTableRow>()

    payoutHistory.forEach((row) => {
      const dateKey = getIsoDateKey(row.end_date)
      const current = grouped.get(dateKey) || {
        dateKey,
        displayDate: formatFromIso(dateKey),
        zomato: 0,
        swiggy: 0,
        personal: 0,
        website: 0,
      }

      const columnKey = normalizePayoutChannel(row.channel)
      if (columnKey) {
        current[columnKey] += parsePayoutAmount(row.received_amount)
      }

      grouped.set(dateKey, current)
    })

    return Array.from(grouped.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey))
  }, [payoutHistory])

  const payoutPager = usePagination(payoutTableRows, 8)

  const openPicker = (key: string) => {
    const input = pickerRefs.current[key]
    if (!input) return

    if (typeof (input as HTMLInputElement & { showPicker?: () => void }).showPicker === 'function') {
      ;(input as HTMLInputElement & { showPicker: () => void }).showPicker()
      return
    }

    input.click()
  }

  const fetchReport = async () => {
    if (!tenantId) return

    const normalizedStart = clampFutureDate(startDate, todayDate)
    const normalizedEnd = clampFutureDate(endDate, todayDate)

    if (normalizedStart !== startDate) setStartDate(normalizedStart)
    if (normalizedEnd !== endDate) setEndDate(normalizedEnd)

    const startIso = startOfDayIso(normalizedStart)
    const endIso = endOfDayIso(normalizedEnd)
    const startValue = parseDisplayDate(normalizedStart)
    const endValue = parseDisplayDate(normalizedEnd)

    if (!startIso || !endIso || !startValue || !endValue) {
      setRows([])
      return
    }

    if (startValue.getTime() > endValue.getTime()) {
      toast.error('Start date must be before end date')
      setRows([])
      return
    }

    setIsLoading(true)

    try {
      const startDateKey = toIsoDate(normalizedStart) || ''
      const endDateKey = toIsoDate(normalizedEnd) || ''
      const [ordersRes, purchasesRes, payoutsRes, expensesRes] = await Promise.all([
        supabase
          .from('orders')
          .select('id, created_at, net_amount')
          .eq('tenant_id', tenantId)
          .gte('created_at', startIso)
          .lte('created_at', endIso),
        supabase
          .from('inventory_logs')
          .select('created_at, quantity_change, purchase_price_snapshot, reason')
          .eq('tenant_id', tenantId)
          .eq('reason', 'purchase')
          .gte('created_at', startIso)
          .lte('created_at', endIso),
        supabase
          .from('payouts')
          .select('end_date, received_amount, start_date, created_at')
          .eq('tenant_id', tenantId)
          .order('end_date', { ascending: true }),
        supabase
          .from('expenses')
          .select('expense_date, amount')
          .eq('tenant_id', tenantId)
          .gte('expense_date', toIsoDate(normalizedStart) || '')
          .lte('expense_date', toIsoDate(normalizedEnd) || ''),
      ])

      if (ordersRes.error || purchasesRes.error || payoutsRes.error || expensesRes.error) {
        throw new Error(
          ordersRes.error?.message ||
            purchasesRes.error?.message ||
            payoutsRes.error?.message ||
            expensesRes.error?.message ||
            'Failed to load report'
        )
      }

      const orders = (ordersRes.data || []) as OrderRow[]
      const purchases = (purchasesRes.data || []) as PurchaseRow[]
      const payouts = (payoutsRes.data || []) as PayoutRow[]
      const expenses = (expensesRes.data || []) as ExpenseRow[]
      // startDateKey and endDateKey were computed earlier for the payouts query

      const salesByDay: Record<string, number> = {}
      const totalCostByDay: Record<string, number> = {}
      const purchasesByDay: Record<string, number> = {}
      const payoutsByDay: Record<string, number> = {}
      const expensesByDay: Record<string, number> = {}

      orders.forEach((order) => {
        const dateKey = formatKey(new Date(order.created_at))
        salesByDay[dateKey] = (salesByDay[dateKey] || 0) + Number(order.net_amount || 0)
      })

      await Promise.all(
        orders.map(async (order) => {
          const { data, error } = await supabase.rpc('get_order_items', {
            p_order_id: order.id,
          })

          if (error) {
            throw new Error(error.message)
          }

          const orderCost = (data || []).reduce((sum: number, item: OrderItemRow) => {
            return sum + Number(item.purchase_cost_snapshot || 0) * Number(item.quantity || 0)
          }, 0)

          const dateKey = formatKey(new Date(order.created_at))
          totalCostByDay[dateKey] = (totalCostByDay[dateKey] || 0) + orderCost
        })
      )

      purchases.forEach((row) => {
        const dateKey = formatKey(new Date(row.created_at))
        const amount = Math.abs(Number(row.quantity_change || 0)) * Number(row.purchase_price_snapshot || 0)
        purchasesByDay[dateKey] = (purchasesByDay[dateKey] || 0) + amount
      })

      payouts.forEach((row) => {
        const dateKey = getPayoutDateKey(row)
        if (!dateKey) return
        if (dateKey < startDateKey || dateKey > endDateKey) return
        const value = parsePayoutAmount((row as any).received_amount)
        payoutsByDay[dateKey] = (payoutsByDay[dateKey] || 0) + value
      })

      expenses.forEach((row) => {
        const dateKey = row.expense_date
        expensesByDay[dateKey] = (expensesByDay[dateKey] || 0) + Number(row.amount || 0)
      })

      const dateRange = buildDateRange(startValue, endValue)
      const nextRows = dateRange.map((date) => {
        const dateKey = formatKey(date)
        return {
          dateKey,
          displayDate: formatDisplayDate(date),
          expenses: expensesByDay[dateKey] || 0,
          totalCost: totalCostByDay[dateKey] || 0,
          salesExpected: salesByDay[dateKey] || 0,
          purchases: purchasesByDay[dateKey] || 0,
          payouts: payoutsByDay[dateKey] || 0,
        }
      })

      setRows(nextRows)
    } catch (error: any) {
      toast.error(error?.message || 'Failed to load report')
      setRows([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchReport()
  }, [tenantId, startDate, endDate])

  useEffect(() => {
    setPage(1)
  }, [startDate, endDate, rows.length])

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const pagedRows = useMemo(
    () => rows.slice((page - 1) * pageSize, page * pageSize),
    [rows, page]
  )
  const fromRow = rows.length === 0 ? 0 : (page - 1) * pageSize + 1
  const toRow = Math.min(page * pageSize, rows.length)

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => ({
        expenses: acc.expenses + row.expenses,
        totalCost: acc.totalCost + row.totalCost,
        expected: acc.expected + row.salesExpected,
        purchases: acc.purchases + row.purchases,
        payouts: acc.payouts + row.payouts,
      }),
      { expenses: 0, totalCost: 0, expected: 0, purchases: 0, payouts: 0 }
    )
  }, [rows])

  const profit = totals.payouts -(totals.expenses + totals.totalCost + totals.purchases) 
  const profitPct = 0

  const exportRows = useMemo<ExportRow[]>(() => {
    const data: ExportRow[] = rows.map((row) => ({
      Date: row.displayDate,
      Expenses: row.expenses,
      'Total Cost': row.totalCost,
      'Sales Expected': row.salesExpected,
      Purchases: row.purchases,
      'Payouts Received': row.payouts,
    }))

    data.push({
      Date: 'Total',
      Expenses: totals.expenses,
      'Total Cost': totals.totalCost,
      'Sales Expected': totals.expected,
      Purchases: totals.purchases,
      'Payouts Received': totals.payouts,
    })

    data.push({
      Date: 'Profit',
      Expenses: profit,
      'Total Cost': '-',
      'Sales Expected': `${profitPct.toFixed(2)}%`,
      Purchases: '-',
      'Payouts Received': '-',
    })

    return data
  }, [rows, totals, profit, profitPct])

  const handleExportCsv = async () => {
    if (exportRows.length === 0) return toast.error('No data to export')
    setIsExporting(true)
    try {
      const headers = ['Date', 'Expenses', 'Total Cost', 'Sales Expected', 'Purchases', 'Payouts Received']
      const csvEscape = (value: unknown) => {
        const text = String(value ?? '')
        const escaped = text.replace(/"/g, '""')
        return `"${escaped}"`
      }

      const lines = [
        headers.join(','),
        ...exportRows.map((row) => [
          csvEscape(row.Date),
          csvEscape(row.Expenses),
          csvEscape(row['Total Cost']),
          csvEscape(row['Sales Expected']),
          csvEscape(row.Purchases),
          csvEscape(row['Payouts Received']),
        ].join(',')),
      ]

      const csv = lines.join('\n')
      const startIso = toIsoDate(startDate) || 'start'
      const endIso = toIsoDate(endDate) || 'end'
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `report-${startIso}-to-${endIso}.csv`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (error: any) {
      toast.error(error?.message || 'Failed to export CSV')
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportPdf = async () => {
    if (exportRows.length === 0) return toast.error('No data to export')
    setIsExporting(true)
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt' })

      doc.setFontSize(14)
      doc.text('Daily Report', 40, 40)

      autoTable(doc, {
        startY: 60,
        head: [['Date', 'Expenses', 'Total Cost', 'Sales Expected', 'Purchases', 'Payouts Received']],
        body: exportRows.map((row) => [
          row.Date,
          String(row.Expenses),
          String(row['Total Cost']),
          String(row['Sales Expected']),
          String(row.Purchases),
          String(row['Payouts Received']),
        ]),
      })

      const startIso = toIsoDate(startDate) || 'start'
      const endIso = toIsoDate(endDate) || 'end'
      doc.save(`report-${startIso}-to-${endIso}.pdf`)
    } catch (error: any) {
      toast.error(error?.message || 'Failed to export PDF')
    } finally {
      setIsExporting(false)
    }
  }

  useEffect(() => {
    if (activeTab !== 'payouts') return
    const fetchPayoutHistory = async () => {
      if (!tenantId) return
      const startIso = toIsoDate(startDate) || ''
      const endIso = toIsoDate(endDate) || ''
      setIsLoadingPayouts(true)
      try {
        const { data, error } = await supabase
          .from('payouts')
          .select('id, channel, start_date, end_date, received_amount, status, created_at')
          .eq('tenant_id', tenantId)
          .order('end_date', { ascending: true })

        if (error) throw error
        const payoutRows = ((data || []) as PayoutRow[]).filter((row) => {
          const dateKey = getPayoutDateKey(row)
          if (!dateKey) return false
          return dateKey >= startIso.slice(0, 10) && dateKey <= endIso.slice(0, 10)
        })
        setPayoutHistory(payoutRows)
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load payout history')
        setPayoutHistory([])
      } finally {
        setIsLoadingPayouts(false)
      }
    }

    fetchPayoutHistory()
  }, [tenantId, startDate, endDate, activeTab])

  return (
    <div
      className="relative w-full p-6"
      style={{ fontFamily: '"Space Grotesk", "Sora", "Trebuchet MS", sans-serif' }}
    >
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,#fef3c7_0%,#f8fafc_45%,#ffffff_100%)]" />

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'daily' | 'payouts')}>
      <Card className="mb-6 border border-slate-200/60 bg-white/90 shadow-[0_25px_60px_-50px_rgba(15,23,42,0.45)]">
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Reports</p>
            <CardTitle className="flex items-center gap-2 text-2xl">
             Daily Performance Ledger
            </CardTitle>
            <p className="text-sm text-slate-500">
              Track sales, sold cost, purchases, and payouts in one view.
            </p>
          </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <TabsList>
              <TabsTrigger value="daily">Daily</TabsTrigger>
              <TabsTrigger value="payouts">Payout History</TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2">
                <DateRangePicker
                  fromIso={toIsoDate(startDate)}
                  toIso={toIsoDate(endDate)}
                  onChange={(fromIso, toIso) => {
                    const start = fromIso ? formatFromIso(fromIso) : ''
                    const end = toIso ? formatFromIso(toIso) : ''
                    setStartDate(start)
                    setEndDate(end)
                  }}
                />
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={handleExportCsv} disabled={isExporting}>
                  <FileDown className="mr-2 h-4 w-4" /> CSV
                </Button>
                <Button variant="outline" onClick={handleExportPdf} disabled={isExporting}>
                  <Download className="mr-2 h-4 w-4" /> PDF
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Card className="border border-slate-200/60 bg-white/90">
          <TabsContent value="daily">
            <CardContent className="p-0">
          <div className="grid grid-cols-[150px_1fr_1fr_1fr_1fr_1fr] gap-0 border-b border-slate-200 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
            <div className="px-5 py-4">Days</div>
            <div className="px-5 py-4">Expenses</div>
            <div className="px-5 py-4">Total Cost</div>
            <div className="px-5 py-4">Sales (Expected Per Day)</div>
            <div className="px-5 py-4">Purchases Per Day</div>
            <div className="px-5 py-4">Payouts (Received Amount)</div>
          </div>

          {isLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              <Loader2 className="mx-auto mb-3 h-5 w-5 animate-spin" /> Loading report...
            </div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No data found for the selected range.
            </div>
          ) : (
            <div className="divide-y">
              {pagedRows.map((row) => (
                <div key={row.dateKey} className="grid grid-cols-[150px_1fr_1fr_1fr_1fr_1fr] gap-0 text-sm">
                  <div className="px-5 py-4 font-semibold text-slate-900">{row.displayDate}</div>
                  <div className="px-5 py-4 text-slate-600">{moneyOrNil(row.expenses)}</div>
                  <div className="px-5 py-4 text-slate-600">{moneyOrNil(row.totalCost)}</div>
                  <div className="px-5 py-4 text-emerald-700">{moneyOrNil(row.salesExpected)}</div>
                  <div className="px-5 py-4 text-slate-700">{moneyOrNil(row.purchases)}</div>
                  <div className="px-5 py-4 text-slate-700">{moneyOrNil(row.payouts)}</div>
                </div>
              ))}
            </div>
          )}
            </CardContent>
          </TabsContent>

          <TabsContent value="payouts">
            <CardContent className="p-0">
              {isLoadingPayouts ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  <Loader2 className="mx-auto mb-3 h-5 w-5 animate-spin" /> Loading payout history...
                </div>
              ) : payoutTableRows.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">No payouts found for the selected range.</div>
              ) : (
                <div>
                  <Table className="text-sm">
                    <TableHeader className="text-xs text-slate-400">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="px-5 py-3 text-left">Date</TableHead>
                        {payoutColumns.map((column) => (
                          <TableHead key={column.key} className="px-5 py-3 text-right">
                            {column.label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                      <TableBody>
                        {payoutPager.paged.map((row) => (
                          <TableRow key={row.dateKey} className="border-t">
                            <TableCell className="px-5 py-3 font-medium text-slate-900">{row.displayDate}</TableCell>
                            <TableCell className="px-5 py-3 text-right">{moneyOrNil(row.zomato)}</TableCell>
                            <TableCell className="px-5 py-3 text-right">{moneyOrNil(row.swiggy)}</TableCell>
                            <TableCell className="px-5 py-3 text-right">{moneyOrNil(row.personal)}</TableCell>
                            <TableCell className="px-5 py-3 text-right">{moneyOrNil(row.website)}</TableCell>
                          </TableRow>
                        ))}
                        {payoutTableRows.length > payoutPager.pageSize && (
                          <TableRow>
                            <TableCell colSpan={5} className="p-3">
                              <PaginationControls
                                page={payoutPager.page}
                                setPage={payoutPager.setPage}
                                totalPages={payoutPager.totalPages}
                                fromRow={payoutPager.fromRow}
                                toRow={payoutPager.toRow}
                                totalCount={payoutPager.totalCount}
                              />
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                  </Table>
                  <div className="p-4">
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (payoutTableRows.length === 0) return toast.error('No data to export')
                        setIsExporting(true)
                        try {
                          const headers = ['Date', 'Zomato', 'Swiggy', 'Personal', 'Website']
                          const lines = [headers.join(',')].concat(
                            payoutTableRows.map((row) => [
                              `"${String(row.displayDate || '')}"`,
                              `"${String(row.zomato || '')}"`,
                              `"${String(row.swiggy || '')}"`,
                              `"${String(row.personal || '')}"`,
                              `"${String(row.website || '')}"`,
                            ].join(','))
                          )
                          const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
                          const url = URL.createObjectURL(blob)
                          const a = document.createElement('a')
                          a.href = url
                          a.setAttribute('download', `payouts-${toIsoDate(startDate)||'start'}-to-${toIsoDate(endDate)||'end'}.csv`)
                          document.body.appendChild(a)
                          a.click()
                          document.body.removeChild(a)
                          URL.revokeObjectURL(url)
                        } catch (err: any) {
                          toast.error(err?.message || 'Failed to export payouts')
                        } finally {
                          setIsExporting(false)
                        }
                      }}
                      disabled={isExporting}
                    >
                      Export Payouts CSV
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </TabsContent>
      </Card>
      </Tabs>

      {rows.length > pageSize && (
        <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="text-xs text-slate-500">
            Showing {fromRow}-{toRow} of {rows.length}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Prev
            </Button>
            <span className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page === totalPages}
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-[2fr_1fr]">
        <Card className="border border-slate-200/60 bg-white/90">
          <CardHeader>
            <CardTitle>Total Summary</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Expenses</p>
              <p className="text-xl font-semibold text-slate-900">{moneyOrNil(totals.expenses)}</p>
            </div>
            <div className="rounded-xl border p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Total Cost</p>
              <p className="text-xl font-semibold text-slate-900">{moneyOrNil(totals.totalCost)}</p>
            </div>
            <div className="rounded-xl border p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Expected Sales</p>
              <p className="text-xl font-semibold text-emerald-700">{moneyOrNil(totals.expected)}</p>
            </div>
            <div className="rounded-xl border p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Purchases</p>
              <p className="text-xl font-semibold text-slate-900">{moneyOrNil(totals.purchases)}</p>
            </div>
            <div className="rounded-xl border p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Total Payouts</p>
              <p className="text-xl font-semibold text-slate-900">{moneyOrNil(totals.payouts)}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200/60 bg-white/90">
          <CardHeader>
            <CardTitle>Profit</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-600">
          
            <p className="text-2xl font-semibold text-amber-600">{money(profit)}</p>
            <p className="text-xs uppercase tracking-wide text-slate-400">% of expected sales after cost</p>
            <p className="text-lg font-semibold text-slate-900">{profitPct.toFixed(2)}%</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}