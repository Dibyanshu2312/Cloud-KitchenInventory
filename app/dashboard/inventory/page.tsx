'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { toast } from 'sonner'

// UI Components
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

// Icons
import {
  AlertTriangle,
  Edit2,
  Info,
  Loader2,
  Package,
  Search,
} from 'lucide-react'

// Types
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

// Formatters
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

  // Data State
  const [products, setProducts] = useState<Product[]>([])
  const [query, setQuery] = useState('')
  const [initialLoading, setInitialLoading] = useState(true)
  const [lowStockCount, setLowStockCount] = useState<number | null>(null)

  // Pagination State
  const [page, setPage] = useState(1)
  const pageSize = 10
  const [totalCount, setTotalCount] = useState(0)

  // Edit Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [editName, setEditName] = useState('')
  const [editUnit, setEditUnit] = useState('')
  const [editBaseLimit, setEditBaseLimit] = useState('')

  // History Modal State
  const [historyModalOpen, setHistoryModalOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [purchaseHistory, setPurchaseHistory] = useState<PurchaseLog[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // Derived Pagination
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

  // Fetch Logic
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

  const fetchLowStockCount = async () => {
    if (!tenantId) return

    const { data, error } = await supabase
      .from('products')
      .select('current_stock, base_limit')
      .eq('tenant_id', tenantId)

    if (error) {
      toast.error(error.message)
      setLowStockCount(null)
      return
    }

    const rows = (data || []) as Array<{
      current_stock: number | null
      base_limit: number | null
    }>

    const count = rows.reduce<number>((total, product) => {
      const currentStock = Number(product.current_stock) || 0
      const baseLimit = Number(product.base_limit) || 0

      return currentStock <= baseLimit ? total + 1 : total
    }, 0)

    setLowStockCount(count)
  }

  useEffect(() => {
    if (tenantId) fetchProducts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, page, query])

  useEffect(() => {
    if (tenantId) fetchLowStockCount()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId])

  useEffect(() => {
    setPage(1)
  }, [query])

  // Handlers
  const openHistoryModal = async (product: Product) => {
    setSelectedProduct(product)
    setHistoryModalOpen(true)
    setHistoryLoading(true)
    setPurchaseHistory([])

    try {
      const { data, error } = await supabase
        .from('inventory_logs')
        .select(
          'id, created_at, invoice_no, vendor_name, vendor_phone, quantity_change, purchase_price_snapshot, reason'
        )
        .eq('tenant_id', tenantId)
        .eq('product_id', product.id)
        .eq('reason', 'purchase')
        .order('created_at', { ascending: false })
        .limit(20)

      if (error) throw error
      setPurchaseHistory(data || [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to load history')
    } finally {
      setHistoryLoading(false)
    }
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

    toast.success('Product updated successfully')
    setEditingProduct(null)
    fetchProducts()
    fetchLowStockCount()
  }

  const fromRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const toRow = Math.min(page * pageSize, totalCount)

  return (
    <div className="w-full p-6 space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Inventory</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your stock, pricing, and view purchase logs.
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Low Stock Alert */}
      {lowStockCount !== null && lowStockCount > 0 && (
        <Alert variant="destructive" className="bg-red-50 border-red-200 text-red-800">
          <AlertTriangle className="h-4 w-4 stroke-red-600" />
          <AlertTitle className="text-red-800 font-semibold">Low Stock Warning</AlertTitle>
          <AlertDescription className="text-red-700">
            You have {lowStockCount} item(s) running below their designated base limit.
          </AlertDescription>
        </Alert>
      )}

      {/* Main Table Card */}
      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50">
                <TableHead className="w-62.5">Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Purchase Price</TableHead>
                <TableHead className="text-right w-24">Actions</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {initialLoading ? (
                // Skeleton Loading State
                [...Array(pageSize)].map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell>
                      <Skeleton className="h-4 w-50" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-25" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-20" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-20 ml-auto" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-20 ml-auto" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-8 w-8 ml-auto rounded-md" />
                    </TableCell>
                  </TableRow>
                ))
              ) : products.length === 0 ? (
                // Empty State
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div className="flex flex-col items-center justify-center text-slate-500">
                      <Package className="h-10 w-10 mb-3 opacity-20" />
                      <p className="text-base font-medium text-slate-900">No products found</p>
                      <p className="text-sm">Try adjusting your search query.</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                // Data Rows
                products.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium text-slate-900">{p.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="font-normal text-xs">
                        {p.category_name || 'Uncategorized'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-medium ${
                            p.current_stock <= p.base_limit ? 'text-red-600' : 'text-slate-700'
                          }`}
                        >
                          {p.current_stock}
                        </span>
                        <span className="text-xs text-muted-foreground">{p.unit}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money(p.unit_price)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {money(p.purchase_price)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openHistoryModal(p)}
                          title="View purchase history"
                          aria-label={`View purchase history for ${p.name}`}
                        >
                          <Info className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handleEdit(p)}
                          title="Edit product"
                          aria-label={`Edit product ${p.name}`}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between border-t px-6 py-4">
          <div className="text-sm text-muted-foreground">
            Showing <span className="font-medium text-slate-900">{fromRow}</span> to{' '}
            <span className="font-medium text-slate-900">{toRow}</span> of{' '}
            <span className="font-medium text-slate-900">{totalCount}</span> results
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <div className="hidden sm:flex gap-1 mx-2">
              {pages.map((p, idx) =>
                p === '...' ? (
                  <span key={`ellipsis-${idx}`} className="px-2 py-1 text-slate-500">
                    ...
                  </span>
                ) : (
                  <Button
                    key={p}
                    size="sm"
                    variant={p === page ? 'default' : 'ghost'}
                    onClick={() => setPage(Number(p))}
                    className="w-8"
                  >
                    {p}
                  </Button>
                )
              )}
            </div>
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
      </Card>

      {/* --- MODALS --- */}

      {/* 1. Edit Product Dialog */}
      <Dialog open={!!editingProduct} onOpenChange={(open) => !open && setEditingProduct(null)}>
        <DialogContent className="sm:max-w-106.25">
          <DialogHeader>
            <DialogTitle>Edit Product</DialogTitle>
            <DialogDescription>Update the details for this product below.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Product Name</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Unit</label>
                <Input value={editUnit} onChange={(e) => setEditUnit(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Low Stock Limit</label>
                <Input
                  type="number"
                  value={editBaseLimit}
                  onChange={(e) => setEditBaseLimit(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingProduct(null)}>
              Cancel
            </Button>
            <Button onClick={handleUpdate}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2. Purchase History Dialog */}
      <Dialog open={historyModalOpen} onOpenChange={setHistoryModalOpen}>
        <DialogContent className="sm:max-w-200 max-h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b bg-slate-50/50">
            <DialogTitle>Purchase History</DialogTitle>
            <DialogDescription>
              {selectedProduct?.name} • {selectedProduct?.unit}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-6">
            {historyLoading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-8 h-8 animate-spin text-slate-300" />
              </div>
            ) : purchaseHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                <Package className="w-12 h-12 mb-4 opacity-20" />
                <p className="font-medium text-slate-900">No purchase records found</p>
                <p className="text-sm">This product hasn't been restocked yet.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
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
                    const total = log.quantity_change * (log.purchase_price_snapshot || 0)
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="text-slate-600 whitespace-nowrap">
                          {formatDate(log.created_at)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-700">
                          {log.invoice_no || '-'}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900">{log.vendor_name || '-'}</span>
                            {log.vendor_phone && (
                              <span className="text-[10px] text-muted-foreground">
                                {log.vendor_phone}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {log.quantity_change}{' '}
                          <span className="text-xs text-muted-foreground font-normal">
                            {selectedProduct?.unit}
                          </span>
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
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}