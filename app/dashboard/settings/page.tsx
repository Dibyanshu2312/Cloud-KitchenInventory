'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { usePagination, PaginationControls } from '@/components/ui/pagination'
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Loader2, Package, Plus, Tags, Edit2 } from 'lucide-react'
import { toast } from 'sonner'

type Category = {
  id: string
  name: string
}

type Product = {
  id: string
  name: string
  unit: string
  base_limit: number
  current_stock: number
  category_name?: string | null
}

type VendorLog = {
  vendor_name: string | null
  vendor_phone: string | null
  created_at: string
}

type VendorRow = {
  name: string
  phone: string
  last_seen: string
  invoice_count: number
}

const formatDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

export default function SettingsPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [categoryName, setCategoryName] = useState('')
  const [productName, setProductName] = useState('')
  const [unit, setUnit] = useState('kg')
  const [baseLimit, setBaseLimit] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false)
  const [productDialogOpen, setProductDialogOpen] = useState(false)
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(true)

  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editingProductId, setEditingProductId] = useState<string | null>(null)

  const [vendors, setVendors] = useState<VendorRow[]>([])
  const [vendorQuery, setVendorQuery] = useState('')
  const [vendorLoading, setVendorLoading] = useState(true)
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('__all__')

  const fetchCategories = async () => {
    if (!tenantId) return
    setCategoriesLoading(true)

    const { data, error } = await supabase
      .from('categories')
      .select('id, name')
      .eq('tenant_id', tenantId)
      .order('name')

    if (error) {
      toast.error(error.message)
      setCategories([])
      setCategoriesLoading(false)
      return
    }

    setCategories(data || [])
    setCategoriesLoading(false)
  }

  const fetchProducts = async () => {
    if (!tenantId) return
    setProductsLoading(true)

    const { data, error } = await supabase
      .from('products')
      .select('id, name, unit, base_limit, current_stock, category:categories(name)')
      .eq('tenant_id', tenantId)
      .order('name')

    if (error) {
      toast.error(error.message)
      setProducts([])
      setProductsLoading(false)
      return
    }

    const normalized =
      data?.map((row: any) => ({
        id: row.id,
        name: row.name,
        unit: row.unit,
        base_limit: Number(row.base_limit) || 0,
        current_stock: Number(row.current_stock) || 0,
        category_name: row.category?.name || row.category_name || '-',
      })) || []

    setProducts(normalized)
    setProductsLoading(false)
  }

  const fetchVendors = async () => {
    if (!tenantId) return
    setVendorLoading(true)

    const { data, error } = await supabase
      .from('inventory_logs')
      .select('vendor_name, vendor_phone, created_at')
      .eq('tenant_id', tenantId)
      .eq('reason', 'purchase')
      .not('vendor_name', 'is', null)
      .order('created_at', { ascending: false })
      .limit(500)

    if (error) {
      toast.error(error.message)
      setVendors([])
      setVendorLoading(false)
      return
    }

    const map = new Map<string, VendorRow>()
    ;(data || []).forEach((row: VendorLog) => {
      const name = (row.vendor_name || '').trim()
      if (!name) return
      const phone = (row.vendor_phone || '').trim()
      const key = `${name}::${phone}`
      const existing = map.get(key)

      if (!existing) {
        map.set(key, {
          name,
          phone,
          last_seen: row.created_at,
          invoice_count: 1,
        })
        return
      }

      existing.invoice_count += 1
      if (new Date(row.created_at) > new Date(existing.last_seen)) {
        existing.last_seen = row.created_at
      }
    })

    const list = Array.from(map.values()).sort(
      (a, b) => new Date(b.last_seen).getTime() - new Date(a.last_seen).getTime()
    )

    setVendors(list)
    setVendorLoading(false)
  }

  useEffect(() => {
    if (tenantId) {
      fetchCategories()
      fetchProducts()
      fetchVendors()
    }
  }, [tenantId])

  const filteredVendors = useMemo(() => {
    if (!vendorQuery.trim()) return vendors
    const q = vendorQuery.toLowerCase()
    return vendors.filter((v) => `${v.name} ${v.phone}`.toLowerCase().includes(q))
  }, [vendors, vendorQuery])

  const productCounts = useMemo(() => {
    const counts = new Map<string, number>()
    products.forEach((product) => {
      const key = product.category_name || '-'
      counts.set(key, (counts.get(key) || 0) + 1)
    })
    return counts
  }, [products])

  const selectedCategoryLabel = useMemo(
    () => categories.find((category) => category.id === selectedCategory)?.name || 'Select category',
    [categories, selectedCategory]
  )

  const filteredProducts = useMemo(() => {
    if (selectedCategoryFilter === '__all__') return products
    const categoryName = categories.find((category) => category.id === selectedCategoryFilter)?.name

    if (!categoryName) return products

    return products.filter((product) => product.category_name === categoryName)
  }, [categories, products, selectedCategoryFilter])

  // Pagination hooks (always call hooks at top level)
  const categoriesPager = usePagination(categories, 8)
  const productsPager = usePagination(filteredProducts, 10)
  const vendorsPager = usePagination(filteredVendors, 8)

  const handleAddCategory = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (!categoryName.trim()) return toast.error('Enter category name')

    if (editingCategoryId) {
      const { error } = await supabase.from('categories').update({ name: categoryName.trim() }).eq('id', editingCategoryId)
      if (error) return toast.error(error.message)
      toast.success('Category updated')
      setEditingCategoryId(null)
    } else {
      const { error } = await supabase.from('categories').insert({
        name: categoryName.trim(),
        tenant_id: tenantId,
      })
      if (error) return toast.error(error.message)
      toast.success('Category added')
    }

    setCategoryName('')
    setCategoryDialogOpen(false)
    fetchCategories()
  }

  const handleAddProduct = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (!productName.trim() || !selectedCategory) return toast.error('Fill all fields')

    if (editingProductId) {
      const { error } = await supabase.from('products').update({
        name: productName.trim(),
        unit: unit.trim() || 'kg',
        base_limit: Number(baseLimit) || 0,
        category_id: selectedCategory,
      }).eq('id', editingProductId)

      if (error) return toast.error(error.message)

      toast.success('Product updated')
      setEditingProductId(null)
    } else {
      const { error } = await supabase.rpc('add_product', {
        p_tenant_id: tenantId,
        p_name: productName.trim(),
        p_unit: unit.trim() || 'kg',
        p_base_limit: Number(baseLimit) || 0,
        p_category_id: selectedCategory,
      })

      if (error) return toast.error(error.message)

      toast.success('Product added')
    }

    setProductName('')
    setUnit('kg')
    setBaseLimit('')
    setSelectedCategory('')
    setProductDialogOpen(false)
    fetchProducts()
  }

  const handleEditCategory = (category: Category) => {
    setCategoryName(category.name)
    setEditingCategoryId(category.id)
    setCategoryDialogOpen(true)
  }

  const handleEditProduct = (product: any) => {
    setProductName(product.name)
    setUnit(product.unit || 'kg')
    setBaseLimit(String(product.base_limit || ''))
    const categoryMatch = categories.find((c) => c.name === product.category_name)
    setSelectedCategory(categoryMatch ? categoryMatch.id : '')
    setEditingProductId(product.id)
    setProductDialogOpen(true)
  }

  useEffect(() => {
    productsPager.setPage(1)
  }, [productsPager.setPage, selectedCategoryFilter])

  return (
    <div className="w-full space-y-6 p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">Settings & Master Data</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage categories, products, and vendor history from one place.
        </p>
      </div>

      <Tabs defaultValue="categories" className="gap-6">
        <div className="overflow-x-auto">
          <TabsList variant="line" className="w-full justify-start gap-4 rounded-none border-b border-slate-200">
            <TabsTrigger value="categories">Categories</TabsTrigger>
            <TabsTrigger value="vendors">Vendors</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="categories" className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-amber-700">Catalog</p>
              <h2 className="text-xl font-semibold text-slate-900">Categories and Products</h2>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => setCategoryDialogOpen(true)} className="gap-2">
                <Tags className="h-4 w-4" /> Add Category
              </Button>
              <Button variant="outline" onClick={() => setProductDialogOpen(true)} className="gap-2">
                <Package className="h-4 w-4" /> Add Product
              </Button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
            <Card>
              <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <CardTitle>Category List</CardTitle>
                <span className="text-sm text-slate-500">{categories.length} total</span>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Products</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categoriesLoading ? (
                      [...Array(4)].map((_, idx) => (
                        <TableRow key={idx}>
                          <TableCell>
                            <div className="h-3 w-32 animate-pulse rounded bg-slate-200" />
                          </TableCell>
                          <TableCell>
                            <div className="ml-auto h-3 w-10 animate-pulse rounded bg-slate-200" />
                          </TableCell>
                          <TableCell>
                            <div className="ml-auto h-3 w-10 animate-pulse rounded bg-slate-200" />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : categories.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="p-6 text-center text-slate-500">
                          No categories found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      <>
                        {categoriesPager.paged.map((category) => (
                          <TableRow key={category.id}>
                            <TableCell className="font-medium text-slate-900">{category.name}</TableCell>
                            <TableCell className="text-right tabular-nums text-slate-600">
                              {productCounts.get(category.name) || 0}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button variant="ghost" onClick={() => handleEditCategory(category)} className="p-2">
                                <Edit2 className="h-4 w-4 text-slate-600" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {categories.length > categoriesPager.pageSize && (
                          <tr>
                            <td colSpan={3} className="p-3">
                              <PaginationControls
                                page={categoriesPager.page}
                                setPage={categoriesPager.setPage}
                                totalPages={categoriesPager.totalPages}
                                fromRow={categoriesPager.fromRow}
                                toRow={categoriesPager.toRow}
                                totalCount={categoriesPager.totalCount}
                              />
                            </td>
                          </tr>
                        )}
                      </>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <CardTitle>Product List</CardTitle>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <span className="text-sm text-slate-500">
                    {filteredProducts.length} total
                  </span>
                  <Select
                    value={selectedCategoryFilter}
                    onValueChange={(value) => setSelectedCategoryFilter(value ?? '__all__')}
                  >
                    <SelectTrigger className="w-full sm:w-44">
                      <span
                        className={
                          selectedCategoryFilter && selectedCategoryFilter !== '__all__'
                            ? 'text-foreground'
                            : 'text-muted-foreground'
                        }
                      >
                        {selectedCategoryFilter === '__all__'
                          ? 'Show by category'
                          : categories.find((c) => c.id === selectedCategoryFilter)?.name || 'Unknown'}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Show by category</SelectItem>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Unit</TableHead>
                          <TableHead className="text-right">Base Limit</TableHead>
                          <TableHead className="text-right">Stock</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {productsLoading ? (
                        [...Array(5)].map((_, idx) => (
                          <TableRow key={idx}>
                            <TableCell><div className="h-3 w-32 animate-pulse rounded bg-slate-200" /></TableCell>
                            <TableCell><div className="h-3 w-24 animate-pulse rounded bg-slate-200" /></TableCell>
                            <TableCell><div className="h-3 w-12 animate-pulse rounded bg-slate-200" /></TableCell>
                              <TableCell><div className="ml-auto h-3 w-12 animate-pulse rounded bg-slate-200" /></TableCell>
                              <TableCell><div className="ml-auto h-3 w-12 animate-pulse rounded bg-slate-200" /></TableCell>
                              <TableCell><div className="ml-auto h-3 w-10 animate-pulse rounded bg-slate-200" /></TableCell>
                          </TableRow>
                        ))
                      ) : products.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={6} className="p-6 text-center text-slate-500">
                              No products found.
                            </TableCell>
                          </TableRow>
                      ) : (
                        <>
                          {productsPager.paged.map((product) => (
                            <TableRow key={product.id}>
                              <TableCell className="font-medium text-slate-900">{product.name}</TableCell>
                              <TableCell>{product.category_name || '-'}</TableCell>
                              <TableCell>{product.unit}</TableCell>
                              <TableCell className="text-right tabular-nums">{product.base_limit}</TableCell>
                              <TableCell className="text-right tabular-nums text-slate-600">
                                {product.current_stock}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button variant="ghost" onClick={() => handleEditProduct(product)} className="p-2">
                                  <Edit2 className="h-4 w-4 text-slate-600" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                          {products.length > productsPager.pageSize && (
                            <tr>
                                <td colSpan={6} className="p-3">
                                <PaginationControls
                                  page={productsPager.page}
                                  setPage={productsPager.setPage}
                                  totalPages={productsPager.totalPages}
                                  fromRow={productsPager.fromRow}
                                  toRow={productsPager.toRow}
                                  totalCount={productsPager.totalCount}
                                />
                              </td>
                            </tr>
                          )}
                        </>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="vendors">
          <Card>
            <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <CardTitle>Vendor List</CardTitle>
              <Input
                placeholder="Search vendors..."
                value={vendorQuery}
                onChange={(e) => setVendorQuery(e.target.value)}
                className="md:w-64"
              />
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Vendor</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Last Seen</TableHead>
                      <TableHead className="text-right">Invoices</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vendorLoading ? (
                      [...Array(5)].map((_, idx) => (
                        <TableRow key={idx}>
                          <TableCell><div className="h-3 w-32 animate-pulse rounded bg-slate-200" /></TableCell>
                          <TableCell><div className="h-3 w-24 animate-pulse rounded bg-slate-200" /></TableCell>
                          <TableCell><div className="h-3 w-24 animate-pulse rounded bg-slate-200" /></TableCell>
                          <TableCell><div className="ml-auto h-3 w-10 animate-pulse rounded bg-slate-200" /></TableCell>
                        </TableRow>
                      ))
                    ) : filteredVendors.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="p-6 text-center text-slate-500">
                          No vendors found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      <>
                        {vendorsPager.paged.map((vendor) => (
                          <TableRow key={`${vendor.name}-${vendor.phone}`}>
                            <TableCell className="font-medium text-slate-900">{vendor.name}</TableCell>
                            <TableCell>{vendor.phone || '-'}</TableCell>
                            <TableCell>{formatDate(vendor.last_seen)}</TableCell>
                            <TableCell className="text-right tabular-nums">{vendor.invoice_count}</TableCell>
                          </TableRow>
                        ))}
                        {filteredVendors.length > vendorsPager.pageSize && (
                          <tr>
                            <td colSpan={4} className="p-3">
                              <PaginationControls
                                page={vendorsPager.page}
                                setPage={vendorsPager.setPage}
                                totalPages={vendorsPager.totalPages}
                                fromRow={vendorsPager.fromRow}
                                toRow={vendorsPager.toRow}
                                totalCount={vendorsPager.totalCount}
                              />
                            </td>
                          </tr>
                        )}
                      </>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Category</DialogTitle>
            <DialogDescription>Create a new category for your product catalog.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="Category name"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCategoryDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleAddCategory}>Save Category</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Product</DialogTitle>
            <DialogDescription>Add a new ingredient or stock item and attach it to a category.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="Product name"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              autoFocus
            />
            <Input
              placeholder="Unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Base stock limit"
              value={baseLimit}
              onChange={(e) => setBaseLimit(e.target.value)}
            />
            <Select
              value={selectedCategory}
              onValueChange={(value) => setSelectedCategory(value ?? '')}
            >
              <SelectTrigger className="w-full">
                <span className={selectedCategory ? 'text-foreground' : 'text-muted-foreground'}>
                  {selectedCategoryLabel}
                </span>
              </SelectTrigger>
              <SelectContent>
                {categories.length === 0 ? (
                  <SelectItem value="__no_categories" disabled>
                    No categories available
                  </SelectItem>
                ) : (
                  categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setProductDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleAddProduct}>Save Product</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
