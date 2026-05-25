'use client'

import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DatePicker } from '@/components/ui/date-picker'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  PaginationControls,
  usePagination,
} from '@/components/ui/pagination'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  CalendarRange,
  IndianRupee,
  Loader2,
  FileText,
  PencilLine,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react'

type ExpenseType = 'salary' | 'rent' | 'gas' | 'miscellaneous' | 'other'

type ExpenseRow = {
  id: string
  tenant_id: string
  expense_type: ExpenseType
  amount: number
  expense_date: string
  description: string | null
  created_at: string
  updated_at: string
}

const expenseTypeOptions: Array<{ value: ExpenseType; label: string }> = [
  { value: 'salary', label: 'Salary' },
  { value: 'rent', label: 'Rent' },
  { value: 'gas', label: 'Gas' },
  { value: 'miscellaneous', label: 'Miscellaneous' },
  { value: 'other', label: 'Other' },
]

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0)

const todayIso = () => format(new Date(), 'yyyy-MM-dd')

const formatDisplayDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

const createDefaultForm = () => ({
  expenseType: 'salary' as ExpenseType,
  amount: '',
  expenseDate: todayIso(),
  description: '',
})

export default function ExpensesPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [activeType, setActiveType] = useState<'all' | ExpenseType>('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<ExpenseRow | null>(null)
  const [form, setForm] = useState(createDefaultForm())

  const fetchExpenses = async () => {
    if (!tenantId) return

    setLoading(true)
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      toast.error(error.message)
      setExpenses([])
      setLoading(false)
      return
    }

    setExpenses((data || []).map((row: ExpenseRow) => ({ ...row, amount: Number(row.amount) || 0 })))
    setLoading(false)
  }

  useEffect(() => {
    if (!tenantId) return

    let cancelled = false

    const loadExpenses = async () => {
      const { data, error } = await supabase
        .from('expenses')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (cancelled) return

      if (error) {
        toast.error(error.message)
        setExpenses([])
        setLoading(false)
        return
      }

      setExpenses((data || []).map((row: ExpenseRow) => ({ ...row, amount: Number(row.amount) || 0 })))
      setLoading(false)
    }

    void loadExpenses()

    return () => {
      cancelled = true
    }
  }, [tenantId])

  const filteredExpenses = useMemo(() => {
    const q = query.trim().toLowerCase()

    return expenses.filter((expense) => {
      const matchesType = activeType === 'all' || expense.expense_type === activeType
      if (!q) return matchesType

      const typeLabel = expenseTypeOptions.find((item) => item.value === expense.expense_type)?.label || expense.expense_type
      const searchable = [
        typeLabel,
        expense.description || '',
        expense.amount.toString(),
        formatDisplayDate(expense.expense_date),
      ]
        .join(' ')
        .toLowerCase()

      return matchesType && searchable.includes(q)
    })
  }, [expenses, query, activeType])

  const pager = usePagination(filteredExpenses, 8)
  const { page, setPage, pageSize, totalCount, totalPages, paged, fromRow, toRow } = pager

  useEffect(() => {
    setPage(1)
  }, [query, activeType, setPage])

  const resetForm = () => {
    setEditingExpense(null)
    setForm(createDefaultForm())
  }

  const openCreateDialog = () => {
    resetForm()
    setDialogOpen(true)
  }

  const openEditDialog = (expense: ExpenseRow) => {
    setEditingExpense(expense)
    setForm({
      expenseType: expense.expense_type,
      amount: String(expense.amount),
      expenseDate: expense.expense_date,
      description: expense.description || '',
    })
    setDialogOpen(true)
  }

  const handleDialogChange = (open: boolean) => {
    setDialogOpen(open)
    if (!open) resetForm()
  }

  const handleSubmit = async () => {
    if (!tenantId) return toast.error('Select a kitchen first')

    const amount = Number(form.amount)
    if (!form.expenseType) return toast.error('Select an expense type')
    if (!Number.isFinite(amount) || amount <= 0) return toast.error('Enter a valid amount')
    if (!form.expenseDate) return toast.error('Select a date')

    setSaving(true)

    try {
      const payload = {
        tenant_id: tenantId,
        expense_type: form.expenseType,
        amount,
        expense_date: form.expenseDate,
        description: form.description.trim() || null,
      }

      const { error } = editingExpense
        ? await supabase.from('expenses').update(payload).eq('id', editingExpense.id)
        : await supabase.from('expenses').insert(payload)

      if (error) throw error

      toast.success(editingExpense ? 'Expense updated' : 'Expense added')
      handleDialogChange(false)
      await fetchExpenses()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save expense'
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (expense: ExpenseRow) => {
    if (!tenantId) return toast.error('Select a kitchen first')

    const label = expenseTypeOptions.find((item) => item.value === expense.expense_type)?.label || expense.expense_type
    const confirmed = window.confirm(`Delete ${label} expense of ${money(expense.amount)}?`)
    if (!confirmed) return

    const { error } = await supabase.from('expenses').delete().eq('id', expense.id)
    if (error) return toast.error(error.message)

    toast.success('Expense deleted')
    fetchExpenses()
  }

  const totalSpend = useMemo(
    () => expenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0),
    [expenses]
  )

  const averageSpend = useMemo(
    () => (expenses.length > 0 ? totalSpend / expenses.length : 0),
    [expenses.length, totalSpend]
  )

  const monthSpend = useMemo(() => {
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    return expenses.reduce((sum, expense) => {
      const expenseDate = new Date(expense.expense_date)
      if (expenseDate >= monthStart) return sum + (Number(expense.amount) || 0)
      return sum
    }, 0)
  }, [expenses])

  return (
    <div className="-mx-6 -my-6 min-h-[calc(100vh-3rem)] bg-slate-50 px-6 py-6">
      <div className="mx-auto flex w-full max-w-none flex-col gap-5">
        <section className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Finance</p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950">Expenses</h1>
            <p className="max-w-xl text-sm text-slate-600">
              Track fixed and variable costs like salary, rent, gas, and other operating spend in one place.
            </p>
          </div>
          <Button onClick={openCreateDialog} className="w-fit bg-slate-950 text-white hover:bg-slate-800">
            <Plus className="mr-2 h-4 w-4" />
            New Expense
          </Button>
        </section>

        <section className="grid gap-4 border-b border-slate-200 pb-5 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="border-slate-200/70 bg-white/95 shadow-[0_18px_50px_-40px_rgba(15,23,42,0.35)]">
            <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Total spend</p>
                <CardTitle className="mt-2 text-2xl font-semibold text-slate-950">{money(totalSpend)}</CardTitle>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
                <IndianRupee className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-slate-500">All expense entries recorded so far.</CardContent>
          </Card>

          <Card className="border-slate-200/70 bg-white/95 shadow-[0_18px_50px_-40px_rgba(15,23,42,0.35)]">
            <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-slate-400">This month</p>
                <CardTitle className="mt-2 text-2xl font-semibold text-slate-950">{money(monthSpend)}</CardTitle>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <CalendarRange className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-slate-500">Spend since the start of the current month.</CardContent>
          </Card>

          <Card className="border-slate-200/70 bg-white/95 shadow-[0_18px_50px_-40px_rgba(15,23,42,0.35)]">
            <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Entries</p>
                <CardTitle className="mt-2 text-2xl font-semibold text-slate-950">{expenses.length}</CardTitle>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <FileText className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-slate-500">All expense rows currently in the list.</CardContent>
          </Card>

          <Card className="border-slate-200/70 bg-white/95 shadow-[0_18px_50px_-40px_rgba(15,23,42,0.35)] sm:col-span-2 xl:col-span-1">
            <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Average spend</p>
                <CardTitle className="mt-2 text-2xl font-semibold text-slate-950">{money(averageSpend)}</CardTitle>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-50 text-slate-700">
                <Wallet className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-slate-500">Average amount per recorded expense.</CardContent>
          </Card>
        </section>

        <section className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button
              variant={activeType === 'all' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveType('all')}
            >
              All
            </Button>
            {expenseTypeOptions.map((option) => (
              <Button
                key={option.value}
                variant={activeType === option.value ? 'default' : 'outline'}
                size="sm"
                onClick={() => setActiveType(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search expenses"
              className="pl-10"
            />
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between text-sm text-slate-500">
            <p>
              {totalCount > 0
                ? `Showing ${fromRow}-${toRow} of ${totalCount}`
                : 'No records to show'}
            </p>
            <p className="hidden sm:block">Keep this list lean. Add only what matters.</p>
          </div>

          <div className="overflow-x-auto border-t border-slate-200">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80">
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  [...Array(8)].map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell><div className="h-3 w-28 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="h-5 w-20 animate-pulse rounded-full bg-slate-200" /></TableCell>
                      <TableCell><div className="h-3 w-56 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-3 w-20 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-8 w-20 animate-pulse rounded bg-slate-200" /></TableCell>
                    </TableRow>
                  ))
                ) : paged.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-56 text-center">
                      <div className="flex flex-col items-center justify-center text-slate-500">
                        <Wallet className="mb-3 h-10 w-10 opacity-20" />
                        <p className="text-base font-medium text-slate-900">No expenses found</p>
                        <p className="text-sm">
                          {query.trim() || activeType !== 'all'
                            ? 'Try a different search or filter.'
                            : 'Add your first expense to start tracking spend.'}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.map((expense) => {
                    const typeLabel =
                      expenseTypeOptions.find((item) => item.value === expense.expense_type)?.label || expense.expense_type

                    return (
                      <TableRow key={expense.id}>
                        <TableCell className="whitespace-nowrap text-slate-600">
                          {formatDisplayDate(expense.expense_date)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="rounded-full px-2.5 capitalize">
                            {typeLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-105 text-slate-700">
                          <span className="line-clamp-1">{expense.description?.trim() || '-'}</span>
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-slate-900">
                          {money(expense.amount)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => openEditDialog(expense)}
                              aria-label="Update expense"
                            >
                              <PencilLine className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleDelete(expense)}
                              aria-label="Delete expense"
                              className="text-rose-600 hover:text-rose-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {totalCount > pageSize && (
            <div className="pt-2">
              <PaginationControls
                page={page}
                setPage={setPage}
                totalPages={totalPages}
                fromRow={fromRow}
                toRow={toRow}
                totalCount={totalCount}
              />
            </div>
          )}
        </section>
      </div>

      <Dialog open={dialogOpen} onOpenChange={handleDialogChange}>
        <DialogContent className="sm:max-w-130">
          <DialogHeader>
            <DialogTitle>{editingExpense ? 'Update Expense' : 'New Expense'}</DialogTitle>
            <DialogDescription>
              {editingExpense
                ? 'Adjust the expense type, amount, date, or description.'
                : 'Add a new recurring or one-time operating cost.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-1">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Expense type</label>
              <Select
                value={form.expenseType}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, expenseType: value as ExpenseType }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select expense type" />
                </SelectTrigger>
                <SelectContent>
                  {expenseTypeOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Amount (₹)</label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Date</label>
                <DatePicker
                  value={form.expenseDate}
                  onChange={(value) => setForm((prev) => ({ ...prev, expenseDate: value || todayIso() }))}
                  placeholder="Pick expense date"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Optional note, vendor, purpose, or extra context"
                className="min-h-24 w-full rounded-3xl border border-transparent bg-input/50 px-3 py-2 text-sm outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => handleDialogChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingExpense ? 'Save Changes' : 'Create Expense'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}