'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTableSkeleton } from '@/components/ui/page-loaders'
import { toast } from 'sonner'
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table"
import { 
  Plus, 
  Trash2, 
  Loader2, 
  Save, 
  Search, 
  ShoppingCart, 
  Package,
  Hash,
  XCircle,
  Receipt
} from 'lucide-react'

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
  qty: string | number
  price: string | number
  invoice: string
  last_qty: number | null
  last_price: number | null
  last_unit_price: number | null
  last_vendor: string
  last_phone: string
}

export default function PurchasePage() {
  const tenantId = useTenantStore((s) => s.tenantId)
  const [products, setProducts] = useState<Product[]>([])
  const [rows, setRows] = useState<PurchaseRow[]>([])
  const [searchIndex, setSearchIndex] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPageLoading, setIsPageLoading] = useState(true)
  const [vendorName, setVendorName] = useState('')
  const [vendorPhone, setVendorPhone] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10))

  useEffect(() => {
    if (!tenantId) return

    const load = async () => {
      setIsPageLoading(true)
      await fetchProducts()
      setIsPageLoading(false)
    }

    load()
  }, [tenantId])

  const fetchProducts = async () => {
    const { data, error } = await supabase.rpc('get_products', { p_tenant_id: tenantId })
    if (error) {
      toast.error(error.message)
      return
    }
    setProducts(data || [])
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

  const createInvoiceNumber = () => `INV-${Math.floor(100000 + Math.random() * 900000)}`

  const addRow = () => {
    const sharedInvoice = rows[0]?.invoice || createInvoiceNumber()

    setRows([...rows, {
      product_id: '',
      product_name: '',
      category: '',
      qty: '',
      price: '',
      invoice: sharedInvoice,
      last_qty: null,
      last_price: null,
      last_unit_price: null,
      last_vendor: '',
      last_phone: '',
    }])
  }

  const selectProduct = async (i: number, p: Product) => {
    if (rows.find((row, idx) => row.product_id === p.id && idx !== i)) {
      return toast.error('Product already added')
    }
    const updated = [...rows]
    updated[i] = { ...updated[i], product_id: p.id, product_name: p.name, category: p.category_name || '' }
    
    const last = await fetchLast(p.id)
    if (last) {
      const lastQty = toNumberOrNull(
        pickFirstValue(last, ['qty', 'quantity', 'purchase_qty', 'purchased_qty', 'last_qty'])
      )
      const lastPrice = toNumberOrNull(
        pickFirstValue(last, ['price', 'total_price', 'amount', 'total_amount', 'purchase_price', 'last_price'])
      )
      const unitPriceFromApi = toNumberOrNull(
        pickFirstValue(last, ['unit_price', 'price_per_unit', 'ppu', 'last_unit_price'])
      )
      const lastUnitPrice = unitPriceFromApi ?? (lastQty && lastPrice ? lastPrice / lastQty : null)
      const lastVendor = String(
        pickFirstValue(last, ['vendor_name', 'vendor', 'supplier_name', 'supplier']) ?? ''
      )
      const lastPhone = String(
        pickFirstValue(last, ['vendor_phone', 'phone', 'supplier_phone', 'mobile']) ?? ''
      )

      updated[i] = {
        ...updated[i],
        qty: lastQty ?? updated[i].qty,
        price: lastPrice ?? updated[i].price,
        last_qty: lastQty,
        last_price: lastPrice,
        last_unit_price: lastUnitPrice,
        last_vendor: lastVendor,
        last_phone: lastPhone,
      }

      if (!vendorName && lastVendor) setVendorName(lastVendor)
      if (!vendorPhone && lastPhone) setVendorPhone(lastPhone)
    }
    
    setRows(updated)
    setSearchIndex(null)
  }

  const updateRow = (i: number, field: keyof PurchaseRow, value: string | number) => {
    const updated = [...rows]
    updated[i] = { ...updated[i], [field]: value }
    setRows(updated)
  }

  const handleCancel = () => {
    if (rows.length === 0) {
      toast.info('Nothing to clear')
      return
    }

    setRows([])
    setSearch('')
    setSearchIndex(null)
    setVendorName('')
    setVendorPhone('')
    setPurchaseDate(new Date().toISOString().slice(0, 10))
    toast.success('Purchase draft cleared')
  }

  const handleSubmit = async () => {
    if (!tenantId) {
      toast.error('Select kitchen first')
      return
    }

    if (rows.length === 0) {
      toast.error('Add at least one item')
      return
    }

    const isValid = rows.every(
      (r) =>
        r.product_id &&
        Number(r.qty) > 0 &&
        Number(r.price) > 0
    )

    if (!vendorName.trim() || !vendorPhone.trim() || !purchaseDate) {
      toast.error('Please fill vendor name, phone and date')
      return
    }

    if (!isValid) {
      toast.error('Please fill product, qty and total for all rows')
      return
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
          p_invoice: r.invoice,
        })

        if (error) throw error
      }

      toast.success('Purchase saved successfully')
      setRows([])
      setSearch('')
      setSearchIndex(null)
      setVendorName('')
      setVendorPhone('')
      setPurchaseDate(new Date().toISOString().slice(0, 10))
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save purchase')
    } finally {
      setIsSubmitting(false)
    }
  }

  const totalAmount = rows.reduce((sum, r) => sum + (Number(r.price) || 0), 0)

  if (isPageLoading) {
    return (
      <div className="p-6 lg:p-10">
        <DataTableSkeleton
          title="Purchase Entry"
          subtitle="Loading products and purchase setup"
          columns={5}
          rows={4}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F9FAFB] p-6 lg:p-10 space-y-8">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-black rounded-lg">
              <Receipt className="text-white h-6 w-6" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Purchase Entry</h1>
          </div>
          <p className="text-gray-500 mt-2 ml-1">Update your inventory levels by recording new stock.</p>
        </div>
      </div>

      <Card className="rounded-2xl border-none shadow-sm bg-white p-4 md:p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Vendor Name</p>
            <input
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="Enter vendor name"
              className="w-full bg-gray-50 border-none rounded-md px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-black"
            />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Phone Number</p>
            <input
              value={vendorPhone}
              onChange={(e) => setVendorPhone(e.target.value)}
              placeholder="Enter phone number"
              className="w-full bg-gray-50 border-none rounded-md px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-black"
            />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Purchase Date</p>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full bg-gray-50 border-none rounded-md px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-black"
            />
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button onClick={addRow} className="rounded-full px-6 shadow-sm hover:shadow-md transition-all">
          <Plus className="w-4 h-4 mr-2" /> Add Item
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-3xl bg-white p-12 text-center">
          <ShoppingCart className="h-12 w-12 text-gray-300 mb-4" />
          <h2 className="text-xl font-semibold text-gray-700">Empty Purchase Order</h2>
          <p className="text-gray-400 max-w-xs mt-1">Start by clicking "Add Item" to record new vendor stock.</p>
        </div>
      ) : (
        <div className="flex-1 pb-32">
          <Card className="rounded-2xl border-none shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-white border-b">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400 py-5">Product Details</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Qty</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Total (₹)</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Unit Price</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="bg-white">
                {rows.map((r, i) => {
                  const currentQty = Number(r.qty)
                  const currentPrice = Number(r.price)
                  const hasCurrentQty = Number.isFinite(currentQty) && currentQty > 0
                  const hasCurrentPrice = Number.isFinite(currentPrice) && currentPrice > 0
                  const currentUnitPrice = hasCurrentQty && hasCurrentPrice ? currentPrice / currentQty : null

                  return (
                  <TableRow key={i} className="group border-b last:border-0">
                    <TableCell className="py-4 align-top min-w-[280px]">
                      <div className="relative">
                        <div className="flex items-center border-b border-gray-100 focus-within:border-black transition-all">
                          <Search className="w-4 h-4 text-gray-400 mr-2" />
                          <input 
                            placeholder="Select product..." 
                            value={r.product_name}
                            onFocus={() => { setSearchIndex(i); setSearch(''); }}
                            onChange={(e) => { setSearch(e.target.value); setSearchIndex(i); }}
                            className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-gray-300"
                          />
                        </div>
                        {searchIndex === i && (
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border rounded-xl shadow-xl z-50 max-h-60 overflow-auto animate-in fade-in slide-in-from-top-1">
                            {products.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).map(p => (
                              <div key={p.id} onClick={() => selectProduct(i, p)} className="p-3 hover:bg-gray-50 cursor-pointer flex justify-between border-b last:border-0">
                                <span className="font-medium text-sm">{p.name}</span>
                                <span className="text-[10px] bg-gray-100 px-2 py-1 rounded uppercase font-bold text-gray-500">{p.unit}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-3 mt-2 px-1">
                          <span className="flex items-center text-[10px] text-gray-400 font-mono tracking-tighter">
                            <Hash className="w-3 h-3 mr-1" /> {r.invoice}
                          </span>
                          <span className="flex items-center text-[10px] text-gray-400 font-medium uppercase tracking-tighter">
                            <Package className="w-3 h-3 mr-1" /> {r.category || 'NO CATEGORY'}
                          </span>
                        </div>
                        {(r.last_qty !== null || r.last_price !== null || r.last_unit_price !== null || r.last_vendor || r.last_phone) && (
                          <div className="mt-2 px-1 text-[10px] text-gray-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>Prev Qty: {r.last_qty ?? '-'}</span>
                            <span>Prev Total: ₹{r.last_price?.toFixed(2) ?? '-'}</span>
                            <span>Prev Unit: ₹{r.last_unit_price?.toFixed(2) ?? '-'}</span>
                            <span>Prev Vendor: {r.last_vendor || '-'}</span>
                            <span>Prev Phone: {r.last_phone || '-'}</span>
                          </div>
                        )}
                      </div>
                    </TableCell>
                    
                    <TableCell className="align-top py-4">
                      <input 
                        type="number" 
                        value={r.qty} 
                        onChange={(e) => updateRow(i, 'qty', e.target.value)} 
                        className="w-16 bg-gray-50 border-none rounded-md px-2 py-2 text-sm focus:ring-1 focus:ring-black outline-none"
                      />
                    </TableCell>

                    <TableCell className="align-top py-4">
                      <div className="flex items-center bg-gray-50 rounded-md px-3 py-2">
                        <span className="text-gray-400 text-xs mr-1">₹</span>
                        <input 
                          type="number" 
                          value={r.price} 
                          onChange={(e) => updateRow(i, 'price', e.target.value)} 
                          className="w-20 bg-transparent border-none text-sm focus:ring-0 outline-none font-semibold"
                        />
                      </div>
                    </TableCell>

                    <TableCell className="align-top py-6">
                      <span className="text-sm font-mono text-gray-500 bg-gray-100 px-2 py-1 rounded">
                        ₹{currentUnitPrice?.toFixed(2) ?? '0.00'}
                      </span>
                    </TableCell>

                    <TableCell className="align-top py-4">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={addRow}
                          className="text-gray-300 hover:text-emerald-600 hover:bg-emerald-50"
                        >
                          <Plus className="w-4 h-4" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => setRows(rows.filter((_, idx) => idx !== i))} 
                          className="text-gray-300 hover:text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )})}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      {/* STICKY FOOTER */}
      {rows.length > 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 w-[calc(100%-3rem)] max-w-5xl z-50">
          <div className="bg-black/90 backdrop-blur-md rounded-3xl p-5 shadow-2xl border border-white/10 flex items-center justify-between text-white">
            <div className="flex items-center gap-10 ml-4">
              <div>
                <p className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">Total Items</p>
                <p className="text-xl font-bold">{rows.length}</p>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div>
                <p className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">Grand Total</p>
                <p className="text-2xl font-black text-white">₹{totalAmount.toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <Button variant="ghost" onClick={handleCancel} disabled={isSubmitting} className="text-white hover:bg-white/10 rounded-full px-6 disabled:opacity-50">
                <XCircle className="w-4 h-4 mr-2" /> Cancel
              </Button>
              <Button size="lg" onClick={handleSubmit} disabled={isSubmitting} className="bg-white text-black hover:bg-gray-100 rounded-full px-10 font-bold disabled:opacity-50">
                {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} 
                {isSubmitting ? 'Saving...' : 'Save Purchase'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}