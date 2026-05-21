'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertTriangle, Edit2, Clock, XCircle, Loader2, Package } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type Product = {
  id: string
  name: string
  unit: string
  current_stock: number
  unit_price: number
  purchase_price: number
  base_limit: number
  category_name?: string
}

type Category = {
  id: string
  name: string
}

// 🔥 NEW: Purchase History Type
type PurchaseLog = {
  id: string
  created_at: string
  invoice_no: string | null
  vendor_name: string | null
  vendor_phone: string | null
  quantity_change: number
  purchase_price_snapshot: number | null
  reason: string
}

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0)

const formatDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

export default function InventoryPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])

  const [categoryName, setCategoryName] = useState('')
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('kg')
  const [baseLimit, setBaseLimit] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')

  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [editName, setEditName] = useState('')
  const [editUnit, setEditUnit] = useState('')
  const [editBaseLimit, setEditBaseLimit] = useState('')

  const [query, setQuery] = useState('')
  const [initialLoading, setInitialLoading] = useState(true)

  const [page, setPage] = useState(1)
  const pageSize = 10
  const [totalCount, setTotalCount] = useState(0)

  // 🔥 History Modal State
  const [historyModalOpen, setHistoryModalOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [purchaseHistory, setPurchaseHistory] = useState<PurchaseLog[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const pages = useMemo(() => {
    const items: Array<number | string> = []
    const start = Math.max(1, page - 2)
    const end = Math.min(totalPages, page + 2)

    if (start > 1) items.push(1)
    if (start > 2) items.push('...')
    for (let p = start; p <= end; p++) items.push(p)
    if (end < totalPages - 1) items.push('...')
    if (end < totalPages) items.push(totalPages)

    return items
  }, [page, totalPages])

  const fetchProducts = async () => {
    setInitialLoading(true)

    const from = (page - 1) * pageSize
    const to = from + pageSize - 1

    let queryBuilder = supabase
      .from('products')
      .select(
        'id,name,unit,current_stock,unit_price,purchase_price,base_limit,category:categories(name)',
        { count: 'exact' }
      )
      .eq('tenant_id', tenantId)
      .order('name', { ascending: true })
      .range(from, to)

    if (query.trim()) {
      queryBuilder = queryBuilder.ilike('name', `%${query.trim()}%`)
    }

    const { data, error, count } = await queryBuilder

    if (error) {
      toast.error(error.message)
      setInitialLoading(false)
      return
    }

    const parsed =
      data?.map((p: any) => ({
        ...p,
        category_name: p.category?.name ?? p.category_name,
        current_stock: Number(p.current_stock) || 0,
        purchase_price: Number(p.purchase_price) || 0,
        unit_price: Number(p.unit_price) || 0,
        base_limit: Number(p.base_limit) || 0,
      })) || []

    setProducts(parsed)
    setTotalCount(count || 0)
    setInitialLoading(false)
  }

  const fetchCategories = async () => {
    const { data } = await supabase
      .from('categories')
      .select('id, name')
      .eq('tenant_id', tenantId)
    setCategories(data || [])
  }

  useEffect(() => {
    if (tenantId) {
      fetchProducts()
      fetchCategories()
    }
  }, [tenantId, page, query])

  useEffect(() => {
    setPage(1)
  }, [query])

  // 🔥 Fetch Purchase History
  const openHistoryModal = async (product: Product) => {
    setSelectedProduct(product)
    setHistoryModalOpen(true)
    setHistoryLoading(true)
    setPurchaseHistory([])

    try {
      const { data, error } = await supabase
        .from('inventory_logs')
        .select('id, created_at, invoice_no, vendor_name, vendor_phone, quantity_change, purchase_price_snapshot, reason')
        .eq('tenant_id', tenantId)
        .eq('product_id', product.id)
        .eq('reason', 'purchase')
        .order('created_at', { ascending: false })
        .limit(20)

      if (error) throw error
      setPurchaseHistory(data || [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to load history')
      setPurchaseHistory([])
    } finally {
      setHistoryLoading(false)
    }
  }

  const handleAddCategory = async () => {
    if (!categoryName) return toast.error('Enter category name')

    const { error } = await supabase.from('categories').insert({
      name: categoryName,
      tenant_id: tenantId,
    })

    if (error) return toast.error(error.message)

    toast.success('Category added')
    setCategoryName('')
    fetchCategories()
  }

  const handleAddProduct = async () => {
    if (!name || !selectedCategory) return toast.error('Fill all fields')

    const { error } = await supabase.rpc('add_product', {
      p_tenant_id: tenantId,
      p_name: name,
      p_unit: unit,
      p_base_limit: Number(baseLimit) || 0,
      p_category_id: selectedCategory,
    })

    if (error) return toast.error(error.message)

    toast.success('Product added')
    setName('')
    setBaseLimit('')
    setSelectedCategory('')
    fetchProducts()
  }

  const handleEdit = (p: Product) => {
    setEditingProduct(p)
    setEditName(p.name)
    setEditUnit(p.unit)
    setEditBaseLimit(String(p.base_limit))
  }

  const handleUpdate = async () => {
    if (!editingProduct) return

    const { error } = await supabase.rpc('update_product', {
      p_product_id: editingProduct.id,
      p_name: editName,
      p_unit: editUnit,
      p_base_limit: Number(editBaseLimit),
    })

    if (error) return toast.error(error.message)

    toast.success('Updated')
    setEditingProduct(null)
    fetchProducts()
  }

  const lowStock = products.filter((p) => p.current_stock <= p.base_limit)
  const fromRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const toRow = Math.min(page * pageSize, totalCount)

  return (
    <div className="mx-auto max-w-7xl p-6">
      <div className="mb-6 rounded-2xl border border-amber-100 bg-amber-50/70 shadow-sm">
        <div className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-700">Inventory</p>
            <h1 className="text-2xl font-semibold text-slate-900">Stock Overview</h1>
          </div>
          <div className="flex w-full gap-2 md:w-auto">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search product..."
              className="md:w-64"
            />
            {/* <Button variant="outline">Sort</Button> */}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {lowStock.length > 0 && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
              <AlertTriangle size={16} />
              {lowStock.length} items low stock
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-white/95 backdrop-blur">
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead className="text-right">Unit Price</TableHead>
                  <TableHead className="text-right">Total Value</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {initialLoading ? (
                  [...Array(6)].map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell><div className="h-3 w-32 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="h-3 w-24 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="h-3 w-20 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-3 w-20 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-7 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                    </TableRow>
                  ))
                ) : products.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="p-10 text-center text-slate-500">
                      No products match your search.
                    </TableCell>
                  </TableRow>
                ) : (
                  products.map((p) => (
                    <TableRow key={p.id} className="border-b hover:bg-slate-50/50 transition-colors">
                      <TableCell className="font-medium text-slate-900">{p.name}</TableCell>
                      <TableCell>{p.category_name}</TableCell>
                      <TableCell>
                        <span className={`font-medium ${p.current_stock <= p.base_limit ? 'text-red-600' : 'text-slate-700'}`}>
                          {p.current_stock} {p.unit}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{money(p.unit_price)}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(p.purchase_price)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" onClick={() => openHistoryModal(p)} title="View purchase history">
                            <Clock size={16} />
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => handleEdit(p)} title="Edit product">
                            <Edit2 size={14} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex flex-col items-center justify-between gap-3 md:flex-row">
            <div className="text-sm text-slate-600">
              Showing {fromRow}-{toRow} of {totalCount}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Button>

              {pages.map((p, idx) =>
                p === '...' ? (
                  <span key={`ellipsis-${idx}`} className="px-2 text-slate-500">...</span>
                ) : (
                  <Button
                    key={p}
                    size="sm"
                    variant={p === page ? 'default' : 'outline'}
                    onClick={() => setPage(Number(p))}
                  >
                    {p}
                  </Button>
                )
              )}

              <Button
                variant="outline"
                size="sm"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Add Category</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                placeholder="Category name"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
              />
              <Button onClick={handleAddCategory} className="w-full">Add Category</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Add Product</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input placeholder="Product name" value={name} onChange={(e) => setName(e.target.value)} />
              <select
                className="w-full rounded-md border px-3 py-2 text-sm bg-white"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <Input placeholder="Unit (kg, pcs)" value={unit} onChange={(e) => setUnit(e.target.value)} />
              <Input type="number" placeholder="Low stock limit" value={baseLimit} onChange={(e) => setBaseLimit(e.target.value)} />
              <Button onClick={handleAddProduct} className="w-full">Add Product</Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/*  PURCHASE HISTORY MODAL */}
      {historyModalOpen && selectedProduct && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => setHistoryModalOpen(false)}
        >
          <Card 
            className="w-full max-w-3xl max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <CardHeader className="border-b bg-gradient-to-r from-slate-50 to-white">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl">Purchase History</CardTitle>
                  <p className="text-sm text-slate-500 mt-1">{selectedProduct.name} • {selectedProduct.unit}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setHistoryModalOpen(false)}>
                  <XCircle className="w-5 h-5 text-slate-500" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="flex-1 overflow-auto p-0">
              {historyLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                </div>
              ) : purchaseHistory.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <Package className="w-12 h-12 mb-3 opacity-30" />
                  <p className="font-medium">No purchase records found</p>
                  <p className="text-sm">This product hasn't been restocked yet.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader className="sticky top-0 bg-white/95 backdrop-blur z-10">
                    <TableRow>
                      <TableHead className="w-32">Date</TableHead>
                      <TableHead>Invoice</TableHead>
                      <TableHead>Vendor</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Unit Price</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {purchaseHistory.map((log) => {
                      const total = (log.quantity_change * (log.purchase_price_snapshot || 0))
                      return (
                        <TableRow key={log.id} className="hover:bg-slate-50/50">
                          <TableCell className="text-slate-600 whitespace-nowrap">{formatDate(log.created_at)}</TableCell>
                          <TableCell className="font-mono text-xs text-slate-700">{log.invoice_no || '-'}</TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-slate-900">{log.vendor_name || '-'}</span>
                              {log.vendor_phone && (
                                <span className="text-[10px] text-slate-500">{log.vendor_phone}</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {log.quantity_change} {selectedProduct.unit}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-slate-600">
                            {log.purchase_price_snapshot ? money(log.purchase_price_snapshot) : '-'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-semibold text-emerald-700">
                            {total > 0 ? money(total) : '-'}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* EDIT MODAL (Existing) */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <Card className="w-full max-w-md animate-in zoom-in-95 duration-200">
            <CardHeader className="border-b">
              <CardTitle>Edit Product</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <Input placeholder="Product name" value={editName} onChange={(e) => setEditName(e.target.value)} />
              <Input placeholder="Unit" value={editUnit} onChange={(e) => setEditUnit(e.target.value)} />
              <Input type="number" placeholder="Low stock limit" value={editBaseLimit} onChange={(e) => setEditBaseLimit(e.target.value)} />
              <div className="flex gap-2 pt-2">
                <Button variant="outline" className="flex-1" onClick={() => setEditingProduct(null)}>Cancel</Button>
                <Button className="flex-1" onClick={handleUpdate}>Save Changes</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}