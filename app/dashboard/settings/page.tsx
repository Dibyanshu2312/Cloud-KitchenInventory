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
import { toast } from 'sonner'

type Category = {
  id: string
  name: string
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
  const [categoryName, setCategoryName] = useState('')

  const [productName, setProductName] = useState('')
  const [unit, setUnit] = useState('kg')
  const [baseLimit, setBaseLimit] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')

  const [vendors, setVendors] = useState<VendorRow[]>([])
  const [vendorQuery, setVendorQuery] = useState('')
  const [vendorLoading, setVendorLoading] = useState(true)

  const fetchCategories = async () => {
    if (!tenantId) return
    const { data, error } = await supabase
      .from('categories')
      .select('id, name')
      .eq('tenant_id', tenantId)
      .order('name')

    if (error) {
      toast.error(error.message)
      setCategories([])
      return
    }

    setCategories(data || [])
  }

  const handleAddCategory = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (!categoryName.trim()) return toast.error('Enter category name')

    const { error } = await supabase.from('categories').insert({
      name: categoryName.trim(),
      tenant_id: tenantId,
    })

    if (error) return toast.error(error.message)

    toast.success('Category added')
    setCategoryName('')
    fetchCategories()
  }

  const handleAddProduct = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (!productName.trim() || !selectedCategory) return toast.error('Fill all fields')

    const { error } = await supabase.rpc('add_product', {
      p_tenant_id: tenantId,
      p_name: productName.trim(),
      p_unit: unit.trim() || 'kg',
      p_base_limit: Number(baseLimit) || 0,
      p_category_id: selectedCategory,
    })

    if (error) return toast.error(error.message)

    toast.success('Product added')
    setProductName('')
    setBaseLimit('')
    setSelectedCategory('')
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
      fetchVendors()
    }
  }, [tenantId])

  const filteredVendors = useMemo(() => {
    if (!vendorQuery.trim()) return vendors
    const q = vendorQuery.toLowerCase()
    return vendors.filter((v) =>
      `${v.name} ${v.phone}`.toLowerCase().includes(q)
    )
  }, [vendors, vendorQuery])

  return (
    <div className="mx-auto max-w-7xl p-6 space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6">
        <h1 className="text-2xl font-semibold text-slate-900">Settings & Master Data</h1>
        <p className="text-sm text-slate-500 mt-1">
          Configuration for catalogs, vendors, and operational lists.
        </p>
      </div>

      <Tabs defaultValue="categories" className="gap-6">
        <div className="overflow-x-auto">
          <TabsList variant="line" className="w-full justify-start gap-4 border-b border-slate-200 rounded-none">
            {/* <TabsTrigger value="units">Units</TabsTrigger> */}
            <TabsTrigger value="categories">Categories</TabsTrigger>
            {/* <TabsTrigger value="locations">Locations</TabsTrigger> */}
            <TabsTrigger value="vendors">Vendors</TabsTrigger>
            {/* <TabsTrigger value="raw-materials">Raw Materials</TabsTrigger> */}
            {/* <TabsTrigger value="packaging">Packaging</TabsTrigger> */}
          </TabsList>
        </div>

        <TabsContent value="categories">
          <Card className="max-w-xl">
            <CardHeader>
              <CardTitle>Add Category</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                placeholder="Category name"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
              />
              <Button onClick={handleAddCategory} className="w-full">
                Add Category
              </Button>
            </CardContent>
          </Card>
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
                      filteredVendors.map((vendor) => (
                        <TableRow key={`${vendor.name}-${vendor.phone}`}>
                          <TableCell className="font-medium text-slate-900">{vendor.name}</TableCell>
                          <TableCell>{vendor.phone || '-'}</TableCell>
                          <TableCell>{formatDate(vendor.last_seen)}</TableCell>
                          <TableCell className="text-right tabular-nums">{vendor.invoice_count}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>
    </div>
  )
}
