'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Button } from '@/components/ui/button'
import { DataTableSkeleton } from '@/components/ui/page-loaders'
import { toast } from 'sonner'
import { 
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow , 
} from "@/components/ui/table"
import { 
  Plus, Trash2, Loader2, Save, Search, ShoppingCart, Package, XCircle, ReceiptIndianRupee,Receipt, Calendar as CalendarIcon 
} from 'lucide-react'
import { format } from 'date-fns'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import { cn } from '@/lib/utils'
import DatePicker, { DateRangePicker } from '@/components/ui/date-picker'

// --- Types ---
type Product = {
  id: string
  name: string
  unit: string
  category_name?: string
}

type PurchaseRow = {
  product_id: string
  product_name: string
  category: string
  unit: string
  qty: string | number
  price: string | number
  last_qty: number | null
  last_price: number | null
  last_unit_price: number | null
  last_vendor: string
  last_phone: string
}

type PurchaseDraft = {
  rows: PurchaseRow[]
  search: string
  vendorName: string
  vendorPhone: string
  purchaseDate: string
  invoiceNumber: string
  updatedAt: string
}

const PURCHASE_DRAFT_PREFIX = 'purchase-entry-draft:v1'
const todayIso = () => new Date().toISOString().slice(0, 10)

const createEmptyRow = (): PurchaseRow => ({
  product_id: '', product_name: '', category: '', unit: '', qty: '', price: '',
  last_qty: null, last_price: null, last_unit_price: null, last_vendor: '', last_phone: '',
})

const getDraftStorageKey = (tenantId: string, userId: string | null) =>
  `${PURCHASE_DRAFT_PREFIX}:${tenantId}:${userId ?? 'guest'}`

const snapshotDraft = (draft: Omit<PurchaseDraft, 'updatedAt'>) =>
  JSON.stringify({
    rows: draft.rows, search: draft.search, vendorName: draft.vendorName,
    vendorPhone: draft.vendorPhone, purchaseDate: draft.purchaseDate, invoiceNumber: draft.invoiceNumber,
  })

const emptyDraftSnapshot = () =>
  snapshotDraft({
    rows: [createEmptyRow()], search: '', vendorName: '', vendorPhone: '',
    purchaseDate: todayIso(), invoiceNumber: 'INV-000001',
  })

const isValidPhoneNumber = (value: string) => {
  const trimmed = value.trim()
  const digits = trimmed.replace(/\D/g, '')
  return trimmed.length > 0 && digits.length >= 10 && digits.length <= 15
}

const digitsOnly = (value: string) => value.replace(/\D/g, '')

// ================= PREMIUM AUTOCOMPLETE COMPONENT =================
function ProductAutocomplete({
  products,
  value,
  onSelect
}: {
  products: Product[]
  value: string
  onSelect: (p: Product) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  
  const wrapperRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const searchTerm = isOpen ? query.trim().toLowerCase() : ''
  const filteredProducts = searchTerm.length > 0
    ? products.filter(p => p.name.toLowerCase().includes(searchTerm))
    : []

  // Handle click outside to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Auto-scroll the highlighted item into view
  useEffect(() => {
    if (isOpen && listRef.current && filteredProducts.length > 0) {
      const activeElement = listRef.current.children[highlightedIndex] as HTMLElement
      if (activeElement) {
        activeElement.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [highlightedIndex, isOpen, filteredProducts.length])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setIsOpen(true)
        setQuery('')
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex(prev => Math.min(prev + 1, filteredProducts.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex(prev => Math.max(prev - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (filteredProducts[highlightedIndex]) {
        handleSelect(filteredProducts[highlightedIndex])
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false)
    }
  }

  const handleSelect = (p: Product) => {
    onSelect(p)
    setIsOpen(false)
    setQuery('')
  }

  return (
    <div ref={wrapperRef} className="relative w-full">
      {/* Sleek Input Field - Microsoft/Google style focus rings */}
      <div 
        className={`flex items-center rounded-md border bg-white px-3 py-2 transition-all duration-200 ease-out ${
          isOpen 
            ? 'border-blue-500 ring-4 ring-blue-500/10 shadow-sm' 
            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
        }`}
      >
        <Search 
          className={`mr-2 h-4 w-4 shrink-0 transition-colors ${
            isOpen ? 'text-blue-500' : 'text-slate-400'
          }`} 
        />
        <input
          type="text"
          placeholder="Search product to add..."
          value={isOpen ? query : value}
          onFocus={() => {
            setIsOpen(true)
            setQuery('')
            setHighlightedIndex(0)
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            setHighlightedIndex(0)
            setIsOpen(true)
          }}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
        />
      </div>

      {/* Elevated Dropdown */}
      {isOpen && (
        <div 
          ref={listRef}
          className="absolute top-[calc(100%+6px)] left-0 z-9999 w-full min-w-70 max-h-65 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl animate-in fade-in zoom-in-95"
        >
          {searchTerm.length === 0 ? (
            <div className="px-3 py-4 text-center text-sm text-slate-500">Start typing to see matching products</div>
          ) : filteredProducts.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-slate-500">
              No products found for "<span className="font-medium text-slate-900">{query}</span>"
            </div>
          ) : (
            filteredProducts.map((p, idx) => (
              <div
                key={p.id}
                onMouseDown={(e) => {
                  e.preventDefault() 
                  handleSelect(p)
                }}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2.5 transition-colors ${
                  highlightedIndex === idx 
                    ? 'bg-blue-50 text-blue-900' 
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {p.name}
                </span>
                <span 
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                    highlightedIndex === idx 
                      ? 'bg-blue-100/60 text-blue-700' 
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {p.unit}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
// ================= END PREMIUM AUTOCOMPLETE =================

export default function PurchasePage() {
  const tenantId = useTenantStore((s) => s.tenantId)
  const [userId, setUserId] = useState<string | null>(null)
  const [products, setProducts] = useState<Product[]>([])

  const [rows, setRows] = useState<PurchaseRow[]>([createEmptyRow()])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPageLoading, setIsPageLoading] = useState(true)
  const [isDraftReady, setIsDraftReady] = useState(false)

  const [vendorName, setVendorName] = useState('')
  const [vendorPhone, setVendorPhone] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(todayIso())
  const [touched, setTouched] = useState({
    vendorName: false,
    vendorPhone: false,
    purchaseDate: false,
  })
  
  const [invoiceNumber, setInvoiceNumber] = useState<string>('INV-000001')
  const [isInvoiceLoading, setIsInvoiceLoading] = useState(true)
  const draftSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSavedSnapshotRef = useRef('')

  const resetDraftForm = () => {
    setRows([createEmptyRow()])
    setVendorName('')
    setVendorPhone('')
    setPurchaseDate(todayIso())
    setTouched({ vendorName: false, vendorPhone: false, purchaseDate: false })
  }

  const validators = useMemo(() => {
    return {
      vendorName: vendorName.trim().length > 0,
      vendorPhone: isValidPhoneNumber(vendorPhone),
      purchaseDate: Boolean(purchaseDate),
    }
  }, [vendorName, vendorPhone, purchaseDate])

  const persistDraft = async (draft: PurchaseDraft) => {
    if (typeof window !== 'undefined' && tenantId) {
      window.sessionStorage.setItem(
        getDraftStorageKey(tenantId, userId),
        JSON.stringify(draft)
      )
    }
  }

  useEffect(() => {
    if (!tenantId) return

    let active = true

    const init = async () => {
      setIsPageLoading(true)
      setIsInvoiceLoading(true)
      setIsDraftReady(false)

      const { data: authData } = await supabase.auth.getUser()

      if (!active) return

      const resolvedUserId = authData.user?.id ?? null
      setUserId(resolvedUserId)

      await Promise.all([fetchProducts(), loadPendingInvoice()])

      if (!active) return

      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(getDraftStorageKey(tenantId, resolvedUserId))
      }

      lastSavedSnapshotRef.current = emptyDraftSnapshot()

      setIsPageLoading(false)
      setIsInvoiceLoading(false)
      setIsDraftReady(true)
    }

    init()

    return () => {
      active = false
      if (draftSyncTimerRef.current) {
        clearTimeout(draftSyncTimerRef.current)
      }
    }
  }, [tenantId])

  useEffect(() => {
    if (!tenantId || !isDraftReady) return

    const draft: PurchaseDraft = {
      rows,
      search: '', // legacy field, kept for snapshot shape compatibility
      vendorName,
      vendorPhone,
      purchaseDate,
      invoiceNumber,
      updatedAt: new Date().toISOString(),
    }

    const baseSnapshot = snapshotDraft(draft)
    if (baseSnapshot === lastSavedSnapshotRef.current) return

    lastSavedSnapshotRef.current = baseSnapshot

    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(
        getDraftStorageKey(tenantId, userId),
        JSON.stringify(draft)
      )
    }

    if (draftSyncTimerRef.current) {
      clearTimeout(draftSyncTimerRef.current)
    }

    draftSyncTimerRef.current = setTimeout(() => {
      void persistDraft(draft)
    }, 500)

    return () => {
      if (draftSyncTimerRef.current) {
        clearTimeout(draftSyncTimerRef.current)
      }
    }
  }, [
    tenantId, userId, isDraftReady, rows, vendorName, vendorPhone, purchaseDate, invoiceNumber
  ])

  const fetchProducts = async () => {
    const { data, error } = await supabase.rpc('get_products', { p_tenant_id: tenantId })
    if (error) {
      toast.error(error.message)
      return
    }
    setProducts(data || [])
  }

  // If products load after rows exist, populate missing `unit` values on rows
  useEffect(() => {
    if (!products || products.length === 0) return
    setRows(prev => {
      let changed = false
      const next = prev.map(r => {
        if (r.product_id && !r.unit) {
          const prod = products.find(p => p.id === r.product_id)
          if (prod && prod.unit) {
            changed = true
            return { ...r, unit: prod.unit }
          }
        }
        return r
      })
      return changed ? next : prev
    })
  }, [products])

  const loadPendingInvoice = async () => {
    try {
      const { data, error } = await supabase.rpc('get_pending_invoice_number', {
        p_tenant_id: tenantId
      })
      if (error) throw error
      if (data) setInvoiceNumber(data)
    } catch (err: any) {
      toast.error('Failed to load invoice number')
      setInvoiceNumber('INV-000001')
    }
  }

  const fetchLast = async (id: string) => {
    const { data } = await supabase.rpc('get_last_product_purchase', { p_product_id: id })
    return data?.[0]
  }

  const pickFirstValue = (source: Record<string, unknown> | null | undefined, keys: string[]) => {
    if (!source) return null
    for (const key of keys) {
      const value = source[key]
      if (value !== undefined && value !== null && value !== '') return value
    }
    return null
  }

  const toNumberOrNull = (value: unknown) => {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  const addRow = () => {
    setRows([...rows, createEmptyRow()])
  }

  const selectProduct = async (i: number, p: Product) => {
    if (rows.find((row, idx) => row.product_id === p.id && idx !== i)) {
      return toast.error('Product already added to another row')
    }
    const updated = [...rows]
    updated[i] = { ...updated[i], product_id: p.id, product_name: p.name, category: p.category_name || '', unit: p.unit || '' }
    
    // Optimistically update UI so it feels snappy
    setRows(updated)

    // Fetch previous purchase data
    const last = await fetchLast(p.id)
    if (last) {
      const lastQty = toNumberOrNull(pickFirstValue(last, ['qty', 'quantity', 'purchase_qty', 'last_qty']))
      const lastPrice = toNumberOrNull(pickFirstValue(last, ['price', 'total_price', 'amount', 'last_price']))
      const unitPriceFromApi = toNumberOrNull(pickFirstValue(last, ['unit_price', 'price_per_unit', 'last_unit_price']))
      const lastUnitPrice = unitPriceFromApi ?? (lastQty && lastPrice ? lastPrice / lastQty : null)
      const lastVendor = String(pickFirstValue(last, ['vendor_name', 'vendor', 'supplier_name']) ?? '')
      const lastPhone = String(pickFirstValue(last, ['vendor_phone', 'phone', 'mobile']) ?? '')

      setRows(prevRows => {
        const newRows = [...prevRows]
        newRows[i] = {
          ...newRows[i],
          last_qty: lastQty, last_price: lastPrice, last_unit_price: lastUnitPrice,
          last_vendor: lastVendor, last_phone: lastPhone,
        }
        return newRows
      })
    }
  }

  const updateRow = (i: number, field: keyof PurchaseRow, value: string | number) => {
    const updated = [...rows]
    updated[i] = { ...updated[i], [field]: value }
    setRows(updated)
  }

  const handleCancel = () => {
    resetDraftForm()
    lastSavedSnapshotRef.current = emptyDraftSnapshot()
    toast.success('Draft cleared')
  }

  const handleSubmit = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (rows.length === 0) return toast.error('Add at least one item')
    if (!rows.every(r => r.product_id && Number(r.qty) > 0 && Number(r.price) > 0)) {
      return toast.error('Please fill product, qty and total for all rows')
    }
    setTouched({ vendorName: true, vendorPhone: true, purchaseDate: true })
    if (!validators.vendorName) {
      return toast.error('Vendor name is required')
    }
    if (!validators.vendorPhone) {
      return toast.error('Enter a valid vendor phone number')
    }
    if (!validators.purchaseDate) {
      return toast.error('Purchase date is required')
    }

    setIsSubmitting(true)
    try {
      for (const r of rows) {
        const { error } = await supabase.rpc('add_stock', {
          p_tenant_id: tenantId,
          p_product_id: r.product_id,
          p_quantity: Number(r.qty),
          p_total_price: Number(r.price),
          p_vendor: vendorName,
          p_vendor_phone: vendorPhone,
          p_invoice: invoiceNumber,
        })
        if (error) throw error
      }

      await supabase.rpc('commit_invoice_number', {
        p_tenant_id: tenantId,
        p_invoice_no: invoiceNumber
      })

      toast.success(`Purchase #${invoiceNumber} saved successfully`)
      resetDraftForm()
      await loadPendingInvoice()
      
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save purchase')
    } finally {
      setIsSubmitting(false)
    }
  }

  const totalAmount = rows.reduce((sum, r) => sum + (Number(r.price) || 0), 0)

  if (isPageLoading || isInvoiceLoading) {
    return (
      <div className="p-6 lg:p-10">
        <DataTableSkeleton title="Purchase Entry" subtitle="Loading setup" columns={5} rows={4} />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-5 lg:p-6 text-slate-900">
      <div className="flex w-full flex-col gap-4">
        {/* HEADER */}
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <ReceiptIndianRupee className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">Inventory</p>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight">Purchase Entry</h1>
                </div>
              </div>
              <p className="mt-2 max-w-2xl text-sm text-slate-500">
                Add a vendor, search a product, enter the amounts, and save.
              </p>
            </div>
          </div>
        </div>

        {/* CONTROLS */}
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-[1.1fr_1.1fr_0.8fr]">
          <label className="space-y-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Vendor name</span>
            <input
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              onBlur={() => setTouched((prev) => ({ ...prev, vendorName: true }))}
              placeholder="Vendor name"
              className={`h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none transition focus:border-slate-400 ${touched.vendorName && !validators.vendorName ? 'border-destructive focus:border-destructive' : 'border-slate-200'}`}
            />
            {touched.vendorName && !validators.vendorName && (
              <p className="text-xs text-destructive">Vendor name is required</p>
            )}
          </label>
          <label className="space-y-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Phone number</span>
            <input
              value={vendorPhone}
              onChange={(e) => setVendorPhone(digitsOnly(e.target.value))}
              onBlur={() => setTouched((prev) => ({ ...prev, vendorPhone: true }))}
              placeholder="Phone number"
              inputMode="tel"
              pattern="[0-9]*"
              className={`h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none transition focus:border-slate-400 ${touched.vendorPhone && !validators.vendorPhone ? 'border-destructive focus:border-destructive' : 'border-slate-200'}`}
            />
            {touched.vendorPhone && validators.vendorPhone && (
              <p className="text-xs text-emerald-600">Valid phone number</p>
            )}
            {touched.vendorPhone && !validators.vendorPhone && (
              <p className="text-xs text-destructive">Enter a valid phone number</p>
            )}
          </label>

          <div className="flex flex-col space-y-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Purchase date</span>
            <div>
              <DatePicker
                value={purchaseDate || null}
                onChange={(iso) => {
                  setPurchaseDate(iso ?? '')
                  setTouched((prev) => ({ ...prev, purchaseDate: true }))
                }}
              />
            </div>
            {touched.purchaseDate && !validators.purchaseDate && (
              <p className="text-xs text-destructive">Purchase date is required</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 min-w-32">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Receipts</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900">{invoiceNumber}</p>
          </div>
        </div>

        {/* MAIN CONTENT */}
        {rows.length === 0 ? (
          <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <ShoppingCart className="mb-3 h-10 w-10 text-slate-300" />
            <h2 className="text-lg font-semibold text-slate-700">No items yet</h2>
            <p className="mt-1 max-w-xs text-sm text-slate-500">Add one row to start.</p>
          </div>
        ) : (
          <div className="flex min-h-[74vh] flex-col overflow-visible rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Line items</p>
                <p className="mt-1 text-xs text-slate-500">Search, qty, total, save.</p>
              </div>
            </div>

            <div className="flex-1 overflow-x-auto overflow-y-visible [&>div]:overflow-visible pb-12">
              <Table className="w-full table-fixed min-w-200">
                <TableHeader className="bg-slate-50 sticky top-0 z-10">
                  <TableRow className="hover:bg-transparent border-slate-200">
                    <TableHead className="w-[45%] py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Product</TableHead>
                    <TableHead className="w-[15%] text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Qty</TableHead>
                    <TableHead className="w-[18%] text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Total</TableHead>
                    <TableHead className="w-[12%] text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Unit Rate</TableHead>
                    <TableHead className="w-[10%] pr-4 text-right text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Action</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="bg-white">
                  {rows.map((r, i) => {
                    const currentQty = Number(r.qty)
                    const currentPrice = Number(r.price)
                    const currentUnitPrice = (Number.isFinite(currentQty) && currentQty > 0 && Number.isFinite(currentPrice) && currentPrice > 0) 
                      ? currentPrice / currentQty : null

                    return (
                    <TableRow key={i} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <TableCell className="align-top py-4 overflow-visible">
                        <div className="flex flex-col gap-2">
                          <ProductAutocomplete 
                            products={products}
                            value={r.product_name}
                            onSelect={(p) => selectProduct(i, p)}
                          />

                          {(r.category || r.last_qty !== null || r.last_vendor) && (
                            <div className="flex flex-col gap-1 px-1">
                              <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-slate-400">
                                <Package className="h-3 w-3" /> {r.category || 'No category'}
                              </div>
                              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
                                {r.last_qty !== null && <span>Prev: {r.last_qty}</span>}
                                {r.last_price !== null && <span>₹{r.last_price.toFixed(2)} total</span>}
                                {r.last_unit_price !== null && <span>(₹{r.last_unit_price.toFixed(2)}/unit)</span>}
                                {r.last_vendor && <span className="text-slate-400">— {r.last_vendor}</span>}
                              </div>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      
                      <TableCell className="align-top py-4">
                        <div className="flex items-center gap-3">
                          <input 
                            type="number" 
                            value={r.qty} 
                            onKeyDown={(e) => { if (e.key === '-' || e.key === 'e') e.preventDefault() }} 
                            onChange={(e) => { if (Number(e.target.value) < 0) return; updateRow(i, 'qty', e.target.value) }} 
                            className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-slate-400" 
                          />
                          <span className="text-sm text-slate-600">{r.unit || ''}</span>
                        </div>
                      </TableCell>

                      <TableCell className="align-top py-4">
                        <div className="flex w-32 items-center rounded-lg border border-slate-200 bg-white px-3 py-2 transition focus-within:border-slate-400 focus-within:ring-1 focus-within:ring-slate-400">
                          <span className="mr-1 text-xs text-slate-400">₹</span>
                          <input 
                            type="number" 
                            value={r.price} 
                            onKeyDown={(e) => { if (e.key === '-' || e.key === 'e') e.preventDefault() }} 
                            onChange={(e) => { if (Number(e.target.value) < 0) return; updateRow(i, 'price', e.target.value) }} 
                            className="w-full border-none bg-transparent text-sm outline-none focus:ring-0" 
                          />
                        </div>
                      </TableCell>

                      <TableCell className="align-top py-4 pt-6">
                        <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-600">
                          ₹{currentUnitPrice?.toFixed(2) ?? '0.00'}
                        </span>
                      </TableCell>

                      <TableCell className="align-top py-4 pr-4 pt-5">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={addRow} className="rounded-full text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"><Plus className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => setRows(rows.filter((_, idx) => idx !== i))} disabled={rows.length === 1} className="rounded-full text-slate-300 hover:bg-red-50 hover:text-red-500 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-300"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )})}
                </TableBody>
              </Table>
            </div>

            {/* FOOTER */}
            <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-8 w-full sm:w-auto">
                  <div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Items</p><p className="text-base font-semibold text-slate-900">{rows.length}</p></div>
                  <div className="w-px h-8 bg-slate-200" />
                  <div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Total</p><p className="text-lg font-semibold text-slate-900">₹{totalAmount.toLocaleString('en-IN')}</p></div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <Button variant="outline" size="sm" onClick={handleCancel} disabled={isSubmitting} className="rounded-full border-slate-300 px-4 text-slate-700 hover:bg-white"><XCircle className="w-4 h-4 mr-2" /> Clear</Button>
                  <Button size="sm" onClick={handleSubmit} disabled={isSubmitting} className="rounded-full bg-slate-950 px-5 font-semibold text-white hover:bg-slate-800">
                    {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} 
                    {isSubmitting ? 'Saving...' : `Save`}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}