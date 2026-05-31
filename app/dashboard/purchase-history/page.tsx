'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Card, CardContent } from '@/components/ui/card'
import { InvoiceCardsSkeleton } from '@/components/ui/page-loaders'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Hash,
  Package,
  Receipt,
  ReceiptIndianRupee,
  Smartphone,
  User,
} from 'lucide-react'

type Invoice = {
  invoice_no: string
  vendor_name: string
  vendor_phone: string
  total_amount: number
  created_at: string
}

type Item = {
  product_name: string
  category_name: string
  qty: number
  total_price: number
  per_unit: number
  vendor_name?: string
  vendor_phone?: string
  vendor?: string
  phone?: string
  supplier_name?: string
  supplier_phone?: string
  unit:string
}

const formatPurchaseDate = (value: string | number | null | undefined) => {
  if (!value) return '-'

  if (typeof value === 'number') {
    const parsedNumberDate = new Date(value)
    if (!Number.isNaN(parsedNumberDate.getTime())) {
      return parsedNumberDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    }
  }

  const normalized = String(value).trim()
  if (!normalized) return '-'

  if (/^\d{10}$/.test(normalized)) {
    const parsedSeconds = new Date(Number(normalized) * 1000)
    return parsedSeconds.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  if (/^\d{13}$/.test(normalized)) {
    const parsedMillis = new Date(Number(normalized))
    return parsedMillis.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  const candidates = [
    normalized,
    normalized.replace(' ', 'T'),
    normalized.split('T')[0],
    normalized.replace('Z', ''),
  ]

  for (const candidate of candidates) {
    const parsed = new Date(candidate)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    }
  }

  return value
}

const getInvoiceDateValue = (invoice: Invoice & Record<string, unknown>) =>
  invoice.created_at ??
  invoice.invoice_date ??
  invoice.purchase_date ??
  invoice.date ??
  invoice.inserted_at ??
  invoice.updated_at ??
  invoice.timestamp ??
  invoice.createdAt ??
  null

export default function PurchaseHistoryPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [isPageLoading, setIsPageLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [error, setError] = useState<string | null>(null)
  

  const getItemVendorName = (item: Item, invoice: Invoice) =>
    item.vendor_name || item.vendor || item.supplier_name || invoice.vendor_name||  '-'

  const getItemVendorPhone = (item: Item, invoice: Invoice) =>
    item.vendor_phone || item.phone || item.supplier_phone || invoice.vendor_phone || '-'

  // ================= FETCH INVOICES =================
  const fetchInvoices = async () => {
    const { data, error } = await supabase.rpc('get_purchase_history', {
      
      p_tenant_id: tenantId,
    })

    if (error) {
      setInvoices([])
      setError(error.message)
      return
    }

    setInvoices(data || [])
  }

  useEffect(() => {
    if (!tenantId) return

    const load = async () => {
      setIsPageLoading(true)
      await fetchInvoices()
      setIsPageLoading(false)
    }

    load()
  }, [tenantId])

  // ================= TOGGLE =================
  const toggle = async (invoice: string) => {
    if (expanded === invoice) {
      setExpanded(null)
      return
    }

    const { data } = await supabase.rpc('get_invoice_items', {
      p_tenant_id: tenantId,
      p_invoice: invoice,
    })

    setItems(data || [])
    setExpanded(invoice)
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F9FAFB] p-6 lg:p-10 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-black rounded-lg">
          <ReceiptIndianRupee className="text-white h-6 w-6" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Purchase History</h1>
        </div>
      </div>

      {isPageLoading && <InvoiceCardsSkeleton />}

      {!isPageLoading && invoices.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-3xl bg-white p-12 text-center">
          <ReceiptIndianRupee className="h-12 w-12 text-gray-300 mb-4" />
          <h2 className="text-xl font-semibold text-gray-700">No Purchase History</h2>
          <p className="text-gray-400 max-w-xs mt-1">Saved invoices will appear here once purchases are recorded.</p>
        </div>
      )}

      {!isPageLoading && invoices.map((inv) => (
        <Card key={inv.invoice_no} className="rounded-none border-none shadow-sm overflow-hidden">
          <CardContent className="p-0">
            <button
              type="button"
              className="w-full text-left px-6 py-5 bg-white border-b border-gray-100 hover:bg-gray-50 transition-colors"
              onClick={() => toggle(inv.invoice_no)}
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-3 text-[11px] text-gray-500">
                    <span className="flex items-center font-mono">
                      <Hash className="w-3 h-3 mr-1" /> {inv.invoice_no}
                    </span>
                    <span className="flex items-center">
                      <Calendar className="w-3 h-3 mr-1" /> {formatPurchaseDate(getInvoiceDateValue(inv as Invoice & Record<string, unknown>))}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 text-[11px] text-gray-500">
                    <span className="flex items-center">
                      <User className="w-3 h-3 mr-1 text-gray-400" /> {inv.vendor_name || '-'}
                    </span>
                    <span className="flex items-center font-mono">
                      <Smartphone className="w-3 h-3 mr-1 text-gray-400" /> {inv.vendor_phone || '-'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <p className="text-xl font-bold text-gray-900">₹{Number(inv.total_amount).toFixed(2)}</p>
                  {expanded === inv.invoice_no ? (
                    <ChevronUp className="w-4 h-4 text-gray-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  )}
                </div>
              </div>
            </button>

            {expanded === inv.invoice_no && (
              <div className="bg-white">
                <Table>
                  <TableHeader className="bg-white border-b">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400 py-5">Product Details</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Qty</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Total (₹)</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Unit Price</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="bg-white">
                    {items.map((it, i) => (
                      <TableRow key={`${inv.invoice_no}-${i}`} className="border-b last:border-0">
                        <TableCell className="py-4 align-top min-w-70">
                          <div className="space-y-2">
                            <p className="text-sm font-medium text-gray-900">{it.product_name}</p>
                            <p className="text-[10px] text-gray-400 uppercase tracking-wider flex items-center">
                              <Package className="w-3 h-3 mr-1" /> {it.category_name || 'NO CATEGORY'}
                            </p>
                          </div>
                        </TableCell>

                      <TableCell className="align-top py-4 text-sm text-gray-700">{it.qty} {it.unit}</TableCell>

                        <TableCell className="align-top py-4 text-sm font-semibold text-gray-800">
                          ₹{Number(it.total_price).toFixed(2)}
                        </TableCell>

                        <TableCell className="align-top py-4">
                          <span className="text-sm font-mono text-gray-500 bg-gray-100 px-2 py-1 rounded">
                            ₹{Number(it.per_unit).toFixed(2)}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}