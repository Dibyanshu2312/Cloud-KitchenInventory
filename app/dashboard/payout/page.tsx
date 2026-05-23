'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Calendar, CalendarRange, Loader2, Wallet } from 'lucide-react'

type OrderChannel = 'zomato' | 'swiggy' | 'direct' | 'website'

type RevenueSummary = {
  gross: number
  platformFee: number
  additionalCharges: number
  net: number
  count: number
}

type ChannelRow = {
  channel: OrderChannel
  label: string
  startDate: string
  endDate: string
  summary: RevenueSummary
  receivedAmount: string
  isLoading: boolean
}

type OrderRow = {
  gross_amount: number | null
  platform_fee: number | null
  additional_charges: number | null
  net_amount: number | null
}

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0)

const pad2 = (value: number) => String(value).padStart(2, '0')

const formatDisplayDate = (date: Date) => {
  const shortYear = String(date.getFullYear()).slice(-2)
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${shortYear}`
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
  return formatDisplayDate(new Date(year, month - 1, day))
}

const toIsoDate = (value: string) => {
  const date = parseDisplayDate(value)
  if (!date) return null
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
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

const defaultSummary: RevenueSummary = {
  gross: 0,
  platformFee: 0,
  additionalCharges: 0,
  net: 0,
  count: 0,
}

const channelConfig: Array<{ channel: OrderChannel; label: string }> = [
  { channel: 'zomato', label: 'Zomato' },
  { channel: 'swiggy', label: 'Swiggy' },
  { channel: 'direct', label: 'Personal' },
  { channel: 'website', label: 'Website' },
]

export default function PayoutPage() {
  const tenantId = useTenantStore((s) => s.tenantId)
  const today = formatDisplayDate(new Date())
  const pickerRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const [rows, setRows] = useState<ChannelRow[]>(() =>
    channelConfig.map((item) => ({
      channel: item.channel,
      label: item.label,
      startDate: today,
      endDate: today,
      summary: defaultSummary,
      receivedAmount: '',
      isLoading: false,
    }))
  )

  const [isSaving, setIsSaving] = useState(false)

  const updateRow = (index: number, updates: Partial<ChannelRow>) => {
    setRows((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], ...updates }
      return next
    })
  }

  const openPicker = (key: string) => {
    const input = pickerRefs.current[key]
    if (!input) return

    if (typeof (input as HTMLInputElement & { showPicker?: () => void }).showPicker === 'function') {
      ;(input as HTMLInputElement & { showPicker: () => void }).showPicker()
      return
    }

    input.click()
  }

  const fetchSummaryForRow = async (
    index: number,
    channel: OrderChannel,
    startDate: string,
    endDate: string
  ) => {
    if (!tenantId || !startDate || !endDate) return
    const startValue = parseDisplayDate(startDate)
    const endValue = parseDisplayDate(endDate)

    if (!startValue || !endValue) {
      updateRow(index, { summary: defaultSummary, isLoading: false })
      return
    }

    if (startValue.getTime() > endValue.getTime()) {
      updateRow(index, { summary: defaultSummary })
      return
    }

    updateRow(index, { isLoading: true })

    const { data, error, count } = await supabase
      .from('orders')
      .select('gross_amount, platform_fee, additional_charges, net_amount', { count: 'exact' })
      .eq('tenant_id', tenantId)
      .eq('channel', channel)
      .gte('created_at', startOfDayIso(startDate) || '')
      .lte('created_at', endOfDayIso(endDate) || '')

    if (error) {
      toast.error(error.message)
      updateRow(index, { summary: defaultSummary, isLoading: false })
      return
    }

    const gross = data?.reduce((sum: number, row: OrderRow) => sum + Number(row.gross_amount || 0), 0) || 0
    const platformFee = data?.reduce((sum: number, row: OrderRow) => sum + Number(row.platform_fee || 0), 0) || 0
    const additionalCharges = data?.reduce((sum: number, row: OrderRow) => sum + Number(row.additional_charges || 0), 0) || 0
    const net = data?.reduce((sum: number, row: OrderRow) => sum + Number(row.net_amount || 0), 0) || 0

    updateRow(index, {
      summary: {
        gross,
        platformFee,
        additionalCharges,
        net,
        count: count || 0,
      },
      isLoading: false,
    })
  }

  useEffect(() => {
    if (!tenantId) return
    rows.forEach((row, index) => {
      fetchSummaryForRow(index, row.channel, row.startDate, row.endDate)
    })
  }, [tenantId])

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => ({
        expected: acc.expected + row.summary.net,
        received: acc.received + (Number(row.receivedAmount) || 0),
      }),
      { expected: 0, received: 0 }
    )
  }, [rows])

  const burnAmount = totals.expected - totals.received

  const handleSaveAll = async () => {
    if (!tenantId) return toast.error('Select kitchen first')

    const payload = rows
      .filter((row) => row.receivedAmount && row.startDate && row.endDate)
      .map((row) => {
        const startIso = toIsoDate(row.startDate)
        const endIso = toIsoDate(row.endDate)
        return {
          tenant_id: tenantId,
          channel: row.channel,
          start_date: startIso,
          end_date: endIso,
          total_revenue: row.summary.gross,
          platform_fee_total: row.summary.platformFee,
          additional_charges_total: row.summary.additionalCharges,
          net_revenue: row.summary.net,
          received_amount: Number(row.receivedAmount) || 0,
          status: 'pending',
        }
      })
      .filter((row) => row.start_date && row.end_date)

    if (payload.length === 0) {
      toast.error('Enter received amount for at least one channel')
      return
    }

    const invalidRange = payload.find(
      (row) => row.start_date && row.end_date && row.start_date > row.end_date
    )
    if (invalidRange) {
      toast.error('Start date must be before end date')
      return
    }

    setIsSaving(true)
    const { error } = await supabase.from('payouts').insert(payload)

    if (error) {
      toast.error(error.message)
      setIsSaving(false)
      return
    }

    toast.success('Payouts saved')
    setRows((prev) => prev.map((row) => ({ ...row, receivedAmount: '' })))
    setIsSaving(false)
  }

  return (
    <div className="mx-auto max-w-7xl p-6">
      <div className="mb-6 rounded-2xl border border-amber-100 bg-amber-50/70 shadow-sm">
        <div className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-700">Payouts</p>
            <h1 className="text-2xl font-semibold text-slate-900">Channel Payout Tracker</h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <CalendarRange className="h-4 w-4" /> Select date range per channel
          </div>
        </div>
      </div>

      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" /> Expected vs Received
          </CardTitle>
          <Button onClick={handleSaveAll} disabled={isSaving}>
            {isSaving ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Saving
              </span>
            ) : (
              'Save Payouts'
            )}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-[120px_1.4fr_1fr_1fr] gap-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <span>Channel</span>
            <span>Date Range</span>
            <span>Expected Revenue</span>
            <span>Received Amount</span>
          </div>
          {rows.map((row, index) => (
            <div key={row.channel} className="grid grid-cols-[120px_1.4fr_1fr_1fr] items-center gap-4 rounded-xl border p-3">
              <div className="text-sm font-semibold text-slate-900">{row.label}</div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => openPicker(`${row.channel}-start`)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Pick start date"
                  >
                    <Calendar className="h-4 w-4" />
                  </button>
                  <Input
                    type="text"
                    placeholder="dd//mm/yy"
                    value={row.startDate}
                    className="pl-9"
                    onChange={(e) => {
                      const value = e.target.value
                      updateRow(index, { startDate: value })
                      fetchSummaryForRow(index, row.channel, value, row.endDate)
                    }}
                  />
                  <input
                    ref={(el) => {
                      pickerRefs.current[`${row.channel}-start`] = el
                    }}
                    type="date"
                    className="absolute left-0 top-0 h-0 w-0 opacity-0"
                    value={toIsoDate(row.startDate) || ''}
                    onChange={(e) => {
                      const value = formatFromIso(e.target.value)
                      updateRow(index, { startDate: value })
                      fetchSummaryForRow(index, row.channel, value, row.endDate)
                    }}
                  />
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => openPicker(`${row.channel}-end`)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Pick end date"
                  >
                    <Calendar className="h-4 w-4" />
                  </button>
                  <Input
                    type="text"
                    placeholder="dd//mm/yy"
                    value={row.endDate}
                    className="pl-9"
                    onChange={(e) => {
                      const value = e.target.value
                      updateRow(index, { endDate: value })
                      fetchSummaryForRow(index, row.channel, row.startDate, value)
                    }}
                  />
                  <input
                    ref={(el) => {
                      pickerRefs.current[`${row.channel}-end`] = el
                    }}
                    type="date"
                    className="absolute left-0 top-0 h-0 w-0 opacity-0"
                    value={toIsoDate(row.endDate) || ''}
                    onChange={(e) => {
                      const value = formatFromIso(e.target.value)
                      updateRow(index, { endDate: value })
                      fetchSummaryForRow(index, row.channel, row.startDate, value)
                    }}
                  />
                </div>
              </div>
              <div className="text-sm">
                {row.isLoading ? (
                  <span className="inline-flex items-center gap-2 text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading
                  </span>
                ) : (
                  <div>
                    <p className="font-semibold text-emerald-700">{money(row.summary.net)}</p>
                    <p className="text-[11px] text-slate-400">Orders {row.summary.count}</p>
                  </div>
                )}
              </div>
              <div>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.receivedAmount}
                  onChange={(e) => updateRow(index, { receivedAmount: e.target.value })}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Totals</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">Burn Amount</p>
            <p className="text-2xl font-semibold text-slate-900">{money(burnAmount)}</p>
          </div>
          <div className="rounded-xl border p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">Total Expected</p>
            <p className="text-2xl font-semibold text-emerald-700">{money(totals.expected)}</p>
          </div>
          <div className="rounded-xl border p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">Received</p>
            <p className="text-2xl font-semibold text-slate-900">{money(totals.received)}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
