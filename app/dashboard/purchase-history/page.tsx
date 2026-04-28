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
}

export default function PurchaseHistoryPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [isPageLoading, setIsPageLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [items, setItems] = useState<Item[]>([])

  const getItemVendorName = (item: Item, invoice: Invoice) =>
    item.vendor_name || item.vendor || item.supplier_name || invoice.vendor_name || '-'

  const getItemVendorPhone = (item: Item, invoice: Invoice) =>
    item.vendor_phone || item.phone || item.supplier_phone || invoice.vendor_phone || '-'

  // ================= FETCH INVOICES =================
  const fetchInvoices = async () => {
    const { data, error } = await supabase.rpc('get_purchase_history', {
      p_tenant_id: tenantId,
    })

    if (error) {
      setInvoices([])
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
      p_invoice: invoice,
    })

    setItems(data || [])
    setExpanded(invoice)
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F9FAFB] p-6 lg:p-10 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-black rounded-lg">
          <Receipt className="text-white h-6 w-6" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Purchase History</h1>
          <p className="text-gray-500 mt-1">View past invoices in a read-only format.</p>
        </div>
      </div>

      {isPageLoading && <InvoiceCardsSkeleton />}

      {!isPageLoading && invoices.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-3xl bg-white p-12 text-center">
          <Receipt className="h-12 w-12 text-gray-300 mb-4" />
          <h2 className="text-xl font-semibold text-gray-700">No Purchase History</h2>
          <p className="text-gray-400 max-w-xs mt-1">Saved invoices will appear here once purchases are recorded.</p>
        </div>
      )}

      {!isPageLoading && invoices.map((inv) => (
        <Card key={inv.invoice_no} className="rounded-2xl border-none shadow-sm overflow-hidden">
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
                      <Calendar className="w-3 h-3 mr-1" /> {new Date(inv.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500">Tap to view item-wise vendor details.</p>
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
                        <TableCell className="py-4 align-top min-w-[280px]">
                          <div className="space-y-2">
                            <p className="text-sm font-medium text-gray-900">{it.product_name}</p>
                            <p className="text-[10px] text-gray-400 uppercase tracking-wider flex items-center">
                              <Package className="w-3 h-3 mr-1" /> {it.category_name || 'NO CATEGORY'}
                            </p>
                            <div className="flex flex-wrap gap-3 text-[11px] text-gray-500">
                              <span className="flex items-center">
                                <User className="w-3 h-3 mr-1 text-gray-400" /> {getItemVendorName(it, inv)}
                              </span>
                              <span className="flex items-center font-mono">
                                <Smartphone className="w-3 h-3 mr-1 text-gray-400" /> {getItemVendorPhone(it, inv)}
                              </span>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="align-top py-4 text-sm text-gray-700">{it.qty}</TableCell>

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