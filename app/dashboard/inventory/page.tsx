'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { AlertTriangle, Edit2, X } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

// ================= TYPES =================
type Product = {
  id: string
  name: string
  unit: string
  current_stock: number
  purchase_price: number
  base_limit: number
  category_name?: string
}

type Category = {
  id: string
  name: string
}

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

  // ================= FETCH =================
  const fetchProducts = async () => {
    const { data, error } = await supabase.rpc('get_products', {
      p_tenant_id: tenantId,
    })
    if (error) return toast.error(error.message)
    setProducts(data || [])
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
  }, [tenantId])

  // ================= ADD CATEGORY =================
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

  // ================= ADD PRODUCT =================
  const handleAddProduct = async () => {
    if (!name || !selectedCategory)
      return toast.error('Fill all fields')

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

  // ================= EDIT =================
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

  const lowStock = products.filter(
    (p) => p.current_stock <= p.base_limit
  )

  return (
    <div className="max-w-7xl mx-auto p-6">

      <h1 className="text-2xl font-bold mb-6">Inventory</h1>

      <div className="flex gap-6">

        {/* LEFT SIDE TABLE */}
        <div className="flex-1">

          {lowStock.length > 0 && (
            <div className="bg-red-100 text-red-600 p-3 mb-4 flex items-center gap-2">
              <AlertTriangle size={16} />
              {lowStock.length} items low stock
            </div>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead>Unit Price</TableHead>
                <TableHead>Total Value</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{p.name}</TableCell>
                  <TableCell>{p.category_name}</TableCell>
                  <TableCell>{p.current_stock}</TableCell>
                  <TableCell>₹{p.purchase_price}</TableCell>
                  <TableCell>
                    ₹{(p.current_stock * p.purchase_price).toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Button size="icon" onClick={() => handleEdit(p)}>
                      <Edit2 size={14} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

        </div>

        {/* RIGHT SIDE FORMS */}
        <div className="w-80 space-y-6">

          {/* CATEGORY */}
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
              <Button onClick={handleAddCategory}>
                Add Category
              </Button>
            </CardContent>
          </Card>

          {/* PRODUCT */}
          <Card>
            <CardHeader>
              <CardTitle>Add Product</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">

              <Input
                placeholder="Product name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />

              <select
                className="border p-2 w-full"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <Input
                placeholder="Unit (kg, pcs)"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />

              <Input
                type="number"
                placeholder="Low stock limit"
                value={baseLimit}
                onChange={(e) => setBaseLimit(e.target.value)}
              />

              <Button onClick={handleAddProduct}>
                Add Product
              </Button>

            </CardContent>
          </Card>

        </div>

      </div>

      {/* EDIT MODAL */}
      {editingProduct && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center">
          <Card className="w-96">
            <CardHeader>
              <CardTitle>Edit Product</CardTitle>
            </CardHeader>

            <CardContent className="space-y-3">

              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
              <Input value={editUnit} onChange={(e) => setEditUnit(e.target.value)} />
              <Input
                type="number"
                value={editBaseLimit}
                onChange={(e) => setEditBaseLimit(e.target.value)}
              />

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setEditingProduct(null)}>
                  Cancel
                </Button>
                <Button onClick={handleUpdate}>
                  Save
                </Button>
              </div>

            </CardContent>
          </Card>
        </div>
      )}

    </div>
  )
}