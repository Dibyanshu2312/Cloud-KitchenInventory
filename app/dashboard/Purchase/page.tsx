'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTableSkeleton } from '@/components/ui/page-loaders'
import { toast } from 'sonner'
import { 
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow 
} from "@/components/ui/table"
import { 
  Plus, Trash2, Loader2, Save, Search, ShoppingCart, Package, Hash, XCircle, Receipt 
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
  last_qty: number | null
  last_price: number | null
  last_unit_price: number | null
  last_vendor: string
  last_phone: string
}

export default function PurchasePage() {
  const tenantId = useTenantStore((s) => s.tenantId)
  const [products, setProducts] = useState<Product[]>([])

  const [rows, setRows] = useState<PurchaseRow[]>([{
    product_id: '', product_name: '', category: '', qty: '', price: '',
    last_qty: null, last_price: null, last_unit_price: null, last_vendor: '', last_phone: '',
  }])

  const [searchIndex, setSearchIndex] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPageLoading, setIsPageLoading] = useState(true)

  const [vendorName, setVendorName] = useState('')
  const [vendorPhone, setVendorPhone] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10))
  
  //  Invoice State
  const [invoiceNumber, setInvoiceNumber] = useState<string>('INV-000001')
  const [isInvoiceLoading, setIsInvoiceLoading] = useState(true)

  // ================= INIT =================
  useEffect(() => {
    if (!tenantId) return

    const init = async () => {
      setIsPageLoading(true)
      setIsInvoiceLoading(true)
      await Promise.all([fetchProducts(), loadPendingInvoice()])
      setIsPageLoading(false)
      setIsInvoiceLoading(false)
    }

    init()
  }, [tenantId])

  // ================= DATA FETCH =================
  const fetchProducts = async () => {
    const { data, error } = await supabase.rpc('get_products', { p_tenant_id: tenantId })
    if (error) {
      toast.error(error.message)
      return
    }
    setProducts(data || [])
  }

  // 🔥 READS next available invoice (NO increment)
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

  // ================= ROW ACTIONS =================
  const addRow = () => {
    setRows([...rows, {
      product_id: '', product_name: '', category: '', qty: '', price: '',
      last_qty: null, last_price: null, last_unit_price: null, last_vendor: '', last_phone: '',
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
      const lastQty = toNumberOrNull(pickFirstValue(last, ['qty', 'quantity', 'purchase_qty', 'last_qty']))
      const lastPrice = toNumberOrNull(pickFirstValue(last, ['price', 'total_price', 'amount', 'last_price']))
      const unitPriceFromApi = toNumberOrNull(pickFirstValue(last, ['unit_price', 'price_per_unit', 'last_unit_price']))
      const lastUnitPrice = unitPriceFromApi ?? (lastQty && lastPrice ? lastPrice / lastQty : null)
      const lastVendor = String(pickFirstValue(last, ['vendor_name', 'vendor', 'supplier_name']) ?? '')
      const lastPhone = String(pickFirstValue(last, ['vendor_phone', 'phone', 'mobile']) ?? '')

      updated[i] = {
        ...updated[i],
        last_qty: lastQty, last_price: lastPrice, last_unit_price: lastUnitPrice,
        last_vendor: lastVendor, last_phone: lastPhone,
      }

      if (!vendorName && lastVendor) setVendorName(lastVendor)
      if (!vendorPhone && lastPhone) setVendorPhone(lastPhone)
    }
    
    setRows(updated)
    setSearchIndex(null)
    setHighlightedIndex(0)
  }

  const updateRow = (i: number, field: keyof PurchaseRow, value: string | number) => {
    const updated = [...rows]
    updated[i] = { ...updated[i], [field]: value }
    setRows(updated)
  }

  const handleCancel = () => {
    setRows([{
      product_id: '', product_name: '', category: '', qty: '', price: '',
      last_qty: null, last_price: null, last_unit_price: null, last_vendor: '', last_phone: '',
    }])
    setSearch('')
    setSearchIndex(null)
    setVendorName('')
    setVendorPhone('')
    setPurchaseDate(new Date().toISOString().slice(0, 10))
    toast.success('Draft cleared')
  }

  // ================= SAVE LOGIC (CORRECT FLOW) =================
  const handleSubmit = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (rows.length === 0) return toast.error('Add at least one item')
    if (!rows.every(r => r.product_id && Number(r.qty) > 0 && Number(r.price) > 0)) {
      return toast.error('Please fill product, qty and total for all rows')
    }
    if (!vendorName.trim() || !vendorPhone.trim() || !purchaseDate) {
      return toast.error('Please fill vendor details and date')
    }

    setIsSubmitting(true)
    try {
      // 1️⃣ SAVE all rows with current invoiceNumber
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

      // 2️⃣ COMMIT invoice number ONLY after successful save
      await supabase.rpc('commit_invoice_number', {
        p_tenant_id: tenantId,
        p_invoice_no: invoiceNumber
      })

      toast.success(`Purchase #${invoiceNumber} saved successfully`)
      
      // 3️⃣ Reset form
      setRows([{
        product_id: '', product_name: '', category: '', qty: '', price: '',
        last_qty: null, last_price: null, last_unit_price: null, last_vendor: '', last_phone: '',
      }])
      setSearch('')
      setSearchIndex(null)
      setVendorName('')
      setVendorPhone('')
      setPurchaseDate(new Date().toISOString().slice(0, 10))
      
      // 4️⃣ Fetch NEXT pending number for the next entry
      await loadPendingInvoice()
      
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save purchase')
    } finally {
      setIsSubmitting(false)
    }
  }

  const totalAmount = rows.reduce((sum, r) => sum + (Number(r.price) || 0), 0)

  // ================= LOADING STATE =================
  if (isPageLoading || isInvoiceLoading) {
    return (
      <div className="p-6 lg:p-10">
        <DataTableSkeleton title="Purchase Entry" subtitle="Loading setup" columns={5} rows={4} />
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F9FAFB] p-6 lg:p-10 space-y-8 relative">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-black rounded-lg"><Receipt className="text-white h-6 w-6" /></div>
            <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Purchase Entry</h1>
          </div>
          <p className="text-gray-500 mt-2 ml-1">Update your inventory levels by recording new stock.</p>
        </div>
      </div>

      {/* INVOICE & VENDOR CARD */}
      <Card className="rounded-2xl border-none shadow-sm bg-white p-4 md:p-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Invoice No.</p>
            <div className="flex items-center bg-gray-100/70 rounded-md px-3 border border-transparent">
              <Hash className="w-3.5 h-3.5 text-gray-400 mr-1" />
              <input
                readOnly
                value={invoiceNumber}
                className="w-full bg-transparent py-2.5 text-sm outline-none font-semibold text-gray-700 font-mono"
              />
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Vendor Name</p>
            <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="Enter vendor name" className="w-full bg-gray-50 border-none rounded-md px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-black" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Phone Number</p>
            <input value={vendorPhone} onChange={(e) => setVendorPhone(e.target.value)} placeholder="Enter phone number" className="w-full bg-gray-50 border-none rounded-md px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-black" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Purchase Date</p>
            <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full bg-gray-50 border-none rounded-md px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-black" />
          </div>
        </div>
      </Card>

      {/* MAIN CONTENT */}
      {rows.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-3xl bg-white p-12 text-center">
          <ShoppingCart className="h-12 w-12 text-gray-300 mb-4" />
          <h2 className="text-xl font-semibold text-gray-700">Empty Purchase Order</h2>
          <p className="text-gray-400 max-w-xs mt-1 mb-6">Start by clicking "Add Item" to record new vendor stock.</p>
          <Button onClick={addRow} className="rounded-full px-6 shadow-sm hover:shadow-md transition-all">
            <Plus className="w-4 h-4 mr-2" /> Add Item
          </Button>
        </div>
      ) : (
        <div className="flex-1 pb-10">
          <Card className="rounded-2xl border-none shadow-sm overflow-hidden flex flex-col">
            <div className="overflow-x-auto">
              <Table className="min-w-[800px]">
                <TableHeader className="bg-white border-b">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400 py-6 w-[45%]">Product Details</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400 w-[15%]">Qty</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400 w-[20%]">Total (₹)</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400 w-[10%]">Unit Price</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider font-bold text-gray-400 w-[10%] text-right pr-4">Action</TableHead>
                  </TableRow>
                </TableHeader>
                
                <TableBody className={`bg-white relative transition-all duration-200 ${searchIndex !== null ? 'pb-[200px]' : 'pb-0'}`}>
                  {rows.map((r, i) => {
                    const currentQty = Number(r.qty)
                    const currentPrice = Number(r.price)
                    const currentUnitPrice = (Number.isFinite(currentQty) && currentQty > 0 && Number.isFinite(currentPrice) && currentPrice > 0) 
                      ? currentPrice / currentQty : null
                    const filteredProducts = products.filter(p => p.name.toLowerCase().includes(search.toLowerCase()))

                    return (
                    <TableRow key={i} className="group border-b last:border-0">
                      <TableCell className="py-6 align-top overflow-visible">
                        <div className="relative">
                          <div className="flex items-center border-b border-gray-100 focus-within:border-black transition-all">
                            <Search className="w-4 h-4 text-gray-400 mr-2" />
                            <input 
                              placeholder="Select product..." 
                              value={searchIndex === i ? search : r.product_name}
                              onFocus={(e) => { setSearchIndex(i); setSearch(''); setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100) }}
                              onChange={(e) => { setSearch(e.target.value); setSearchIndex(i); setHighlightedIndex(0); }}
                              onBlur={() => { setTimeout(() => { setSearchIndex(null); setHighlightedIndex(0) }, 200) }}
                              onKeyDown={(e) => {
                                if (searchIndex !== i) return
                                if (e.key === 'ArrowDown') { e.preventDefault(); setHighlightedIndex(prev => Math.min(prev + 1, filteredProducts.length - 1)) }
                                else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlightedIndex(prev => Math.max(prev - 1, 0)) }
                                else if (e.key === 'Enter') { e.preventDefault(); if (filteredProducts[highlightedIndex]) selectProduct(i, filteredProducts[highlightedIndex]) }
                              }}
                              className="w-full bg-transparent py-2.5 text-sm outline-none placeholder:text-gray-300"
                            />
                          </div>

                          {searchIndex === i && (
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border rounded-xl shadow-xl z-[100] max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-1">
                              {filteredProducts.map((p, idx) => (
                                <div key={p.id} onMouseDown={(e) => { e.preventDefault(); selectProduct(i, p) }} onMouseEnter={() => setHighlightedIndex(idx)} className={`p-3 sm:p-4 cursor-pointer flex justify-between items-center border-b last:border-0 transition-colors ${highlightedIndex === idx ? 'bg-gray-100' : 'hover:bg-gray-50'}`}>
                                  <span className="font-medium text-sm">{p.name}</span>
                                  <span className="text-[10px] bg-gray-200 px-2 py-1 rounded uppercase font-bold text-gray-600">{p.unit}</span>
                                </div>
                              ))}
                              {filteredProducts.length === 0 && <div className="p-4 text-center text-sm text-gray-400">No products found</div>}
                            </div>
                          )}
                          
                          <div className="flex items-center gap-3 mt-3 px-1">
                            <span className="flex items-center text-[10px] text-gray-400 font-medium uppercase tracking-tighter">
                              <Package className="w-3 h-3 mr-1" /> {r.category || 'NO CATEGORY'}
                            </span>
                          </div>
                          {(r.last_qty !== null || r.last_price !== null || r.last_unit_price !== null || r.last_vendor) && (
                            <div className="mt-2 px-1 text-[10px] text-gray-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>Prev Qty: {r.last_qty ?? '-'}</span>
                              <span>Prev Total: ₹{r.last_price?.toFixed(2) ?? '-'}</span>
                              <span>Prev Unit: ₹{r.last_unit_price?.toFixed(2) ?? '-'}</span>
                              <span>Prev Vendor: {r.last_vendor || '-'}</span>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      
                      <TableCell className="align-top py-6">
                        <input type="number" value={r.qty} onKeyDown={(e) => { if (e.key === '-' || e.key === 'e') e.preventDefault() }} onChange={(e) => { if (Number(e.target.value) < 0) return; updateRow(i, 'qty', e.target.value) }} className="w-24 bg-gray-50 border-none rounded-md px-3 py-2.5 text-sm focus:ring-1 focus:ring-black outline-none" />
                      </TableCell>

                      <TableCell className="align-top py-6">
                        <div className="flex items-center bg-gray-50 rounded-md px-3 py-2.5 focus-within:ring-1 focus-within:ring-black w-32">
                          <span className="text-gray-400 text-xs mr-1">₹</span>
                          <input type="number" value={r.price} onKeyDown={(e) => { if (e.key === '-' || e.key === 'e') e.preventDefault() }} onChange={(e) => { if (Number(e.target.value) < 0) return; updateRow(i, 'price', e.target.value) }} className="w-full bg-transparent border-none text-sm focus:ring-0 outline-none font-semibold" />
                        </div>
                      </TableCell>

                      <TableCell className="align-top py-8">
                        <span className="text-sm font-mono text-gray-500 bg-gray-100 px-2 py-1.5 rounded">₹{currentUnitPrice?.toFixed(2) ?? '0.00'}</span>
                      </TableCell>

                      <TableCell className="align-top py-6 pr-4">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={addRow} className="text-gray-300 hover:text-emerald-600 hover:bg-emerald-50"><Plus className="w-5 h-5" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => setRows(rows.filter((_, idx) => idx !== i))} disabled={rows.length === 1} className="text-gray-300 hover:text-red-500 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-300"><Trash2 className="w-5 h-5" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )})}
                </TableBody>
              </Table>
            </div>

            {/* FOOTER */}
            <div className="bg-gray-50/80 border-t p-4 md:p-6 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex items-center gap-8 w-full sm:w-auto">
                <div><p className="text-[11px] text-gray-500 uppercase font-bold tracking-widest">Total Items</p><p className="text-lg font-bold text-gray-900">{rows.length}</p></div>
                <div className="w-px h-8 bg-gray-200" />
                <div><p className="text-[11px] text-gray-500 uppercase font-bold tracking-widest">Grand Total</p><p className="text-xl font-black text-gray-900">₹{totalAmount.toLocaleString('en-IN')}</p></div>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <Button variant="outline" onClick={handleCancel} disabled={isSubmitting} className="rounded-full px-6 flex-1 sm:flex-none border-gray-300 text-gray-700 hover:bg-gray-100"><XCircle className="w-4 h-4 mr-2" /> Cancel</Button>
                <Button size="lg" onClick={handleSubmit} disabled={isSubmitting} className="rounded-full px-8 font-bold flex-1 sm:flex-none">
                  {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} 
                  {isSubmitting ? 'Saving...' : `Save #${invoiceNumber}`}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}