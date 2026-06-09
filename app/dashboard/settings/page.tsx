'use client'

import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePagination } from '@/components/ui/pagination'
import { toast } from 'sonner'
import { Package, Tags } from 'lucide-react'

import {
  type Category,
  type Product,
  type VendorRow,
  CategoryDialog,
  CategoryListCard,
  ImagePreviewDialog,
  ProductDialog,
  ProductListCard,
  VendorListCard,
} from './settings-components'

const PRODUCT_IMAGE_UPLOAD_URL = '/api/product-image-upload'

type VendorLog = {
  vendor_name: string | null
  vendor_phone: string | null
  created_at: string
}

export default function SettingsPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])

  const [categoryName, setCategoryName] = useState('')
  const [productName, setProductName] = useState('')

  const [unit, setUnit] = useState('kg')
  const [baseLimit, setBaseLimit] = useState('')

  const [productImageFile, setProductImageFile] =
    useState<File | null>(null)

  const [productImageUrl, setProductImageUrl] = useState('')

  const [imagePreviewUrl, setImagePreviewUrl] = useState('')
  const [imagePreviewLabel, setImagePreviewLabel] =
    useState('Product image')

  const [imagePreviewOpen, setImagePreviewOpen] = useState(false)

  const [selectedCategory, setSelectedCategory] = useState('')

  const [categoryDialogOpen, setCategoryDialogOpen] =
    useState(false)

  const [productDialogOpen, setProductDialogOpen] =
    useState(false)

  const [categoriesLoading, setCategoriesLoading] =
    useState(true)

  const [productsLoading, setProductsLoading] =
    useState(true)

  const [editingCategoryId, setEditingCategoryId] =
    useState<string | null>(null)

  const [editingProductId, setEditingProductId] =
    useState<string | null>(null)

  const [vendors, setVendors] = useState<VendorRow[]>([])

  const [vendorQuery, setVendorQuery] = useState('')

  const [vendorLoading, setVendorLoading] = useState(true)

  const [selectedCategoryFilter, setSelectedCategoryFilter] =
    useState('__all__')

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
      .select(`
        id,
        name,
        unit,
        base_limit,
        current_stock,
        image_url,
        category:categories(name)
      `)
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
        image_url: row.image_url || null,
        category_name: row.category?.name || '-',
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

      if (
        new Date(row.created_at) >
        new Date(existing.last_seen)
      ) {
        existing.last_seen = row.created_at
      }
    })

    const list = Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.last_seen).getTime() -
        new Date(a.last_seen).getTime()
    )

    setVendors(list)
    setVendorLoading(false)
  }

  const categoryExists = async (
    name: string,
    excludeId?: string
  ) => {
    if (!tenantId) return false

    let query = supabase
      .from('categories')
      .select('id')
      .eq('tenant_id', tenantId)
      .ilike('name', name.trim())
      .limit(1)

    if (excludeId) {
      query = query.neq('id', excludeId)
    }

    const { data, error } = await query.maybeSingle()

    if (error) throw error

    return Boolean(data)
  }

  const productExists = async (
    name: string,
    categoryId: string,
    excludeId?: string
  ) => {
    if (!tenantId) return false

    let query = supabase
      .from('products')
      .select('id')
      .eq('tenant_id', tenantId)
      .ilike('name', name.trim())
      .eq('category_id', categoryId)
      .limit(1)

    if (excludeId) {
      query = query.neq('id', excludeId)
    }

    const { data, error } = await query.maybeSingle()

    if (error) throw error

    return Boolean(data)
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

    return vendors.filter((v) =>
      `${v.name} ${v.phone}`
        .toLowerCase()
        .includes(q)
    )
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
    () =>
      categories.find(
        (category) => category.id === selectedCategory
      )?.name || 'Select category',
    [categories, selectedCategory]
  )

  const filteredProducts = useMemo(() => {
    if (selectedCategoryFilter === '__all__') {
      return products
    }

    const categoryName = categories.find(
      (category) =>
        category.id === selectedCategoryFilter
    )?.name

    if (!categoryName) return products

    return products.filter(
      (product) =>
        product.category_name === categoryName
    )
  }, [
    categories,
    products,
    selectedCategoryFilter,
  ])

  const categoriesPager = usePagination(categories, 8)

  const productsPager = usePagination(
    filteredProducts,
    10
  )

  const vendorsPager = usePagination(
    filteredVendors,
    8
  )

  const handleAddCategory = async () => {
    if (!tenantId) {
      return toast.error('Select kitchen first')
    }

    if (!categoryName.trim()) {
      return toast.error('Enter category name')
    }

    const trimmedCategoryName = categoryName.trim()

    try {
      if (
        await categoryExists(
          trimmedCategoryName,
          editingCategoryId || undefined
        )
      ) {
        return toast.error(
          'A category with this name already exists'
        )
      }
    } catch (error) {
      return toast.error(
        error instanceof Error
          ? error.message
          : 'Unable to verify category name'
      )
    }

    if (editingCategoryId) {
      const { error } = await supabase
        .from('categories')
        .update({
          name: trimmedCategoryName,
        })
        .eq('id', editingCategoryId)

      if (error) {
        return toast.error(error.message)
      }

      toast.success('Category updated')

      setEditingCategoryId(null)
    } else {
      const { error } = await supabase
        .from('categories')
        .insert({
          name: trimmedCategoryName,
          tenant_id: tenantId,
        })

      if (error) {
        return toast.error(error.message)
      }

      toast.success('Category added')
    }

    setCategoryName('')
    setCategoryDialogOpen(false)

    fetchCategories()
  }

  const clearProductForm = () => {
    setProductName('')
    setUnit('kg')
    setBaseLimit('')
    setSelectedCategory('')
    setProductImageFile(null)
    setProductImageUrl('')
    setEditingProductId(null)
  }

  const openImagePreview = (
    url: string,
    label: string
  ) => {
    if (!url) return

    setImagePreviewUrl(url)
    setImagePreviewLabel(label)
    setImagePreviewOpen(true)
  }

  const uploadProductImage = async (file: File) => {
    if (
      ![
        'image/jpeg',
        'image/jpg',
        'image/webp',
        'image/png',
      ].includes(file.type)
    ) {
      throw new Error(
        'Only JPG, JPEG, PNG and WEBP images are supported'
      )
    }

    const formData = new FormData()

    formData.append('image', file)

    const response = await fetch(
      PRODUCT_IMAGE_UPLOAD_URL,
      {
        method: 'POST',
        body: formData,
      }
    )

    if (!response.ok) {
      throw new Error('Image upload failed')
    }

    const payload = await response.json()

    const imageUrl =
      payload?.image ||
      payload?.data?.image ||
      payload?.url

    if (
      !imageUrl ||
      typeof imageUrl !== 'string'
    ) {
      throw new Error(
        payload?.message ||
          'Image upload did not return a link'
      )
    }

    return imageUrl
  }

  const handleProductImageChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file =
      event.target.files?.[0] || null

    setProductImageFile(file)

    setProductImageUrl(
      file ? URL.createObjectURL(file) : ''
    )
  }

  const handleAddProduct = async () => {
    if (!tenantId) {
      return toast.error('Select kitchen first')
    }

    if (
      !productName.trim() ||
      !selectedCategory
    ) {
      return toast.error('Fill all fields')
    }

    const trimmedProductName =
      productName.trim()

    const trimmedUnit =
      unit.trim() || 'kg'

    try {
      if (
        await productExists(
          trimmedProductName,
          selectedCategory,
          editingProductId || undefined
        )
      ) {
        return toast.error(
          'A product with this name already exists in this category'
        )
      }
    } catch (error) {
      return toast.error(
        error instanceof Error
          ? error.message
          : 'Unable to verify product name'
      )
    }

    try {
      let uploadedImageUrl: string | null =
        null

      if (productImageFile) {
        uploadedImageUrl =
          await uploadProductImage(
            productImageFile
          )
      }

      // UPDATE PRODUCT
      if (editingProductId) {
        const { error } = await supabase
          .from('products')
          .update({
            name: trimmedProductName,
            unit: trimmedUnit,
            base_limit:
              Number(baseLimit) || 0,
            category_id: selectedCategory,
            image_url:
              uploadedImageUrl ||
              productImageUrl ||
              null,
          })
          .eq('id', editingProductId)

        if (error) {
          throw error
        }

        toast.success('Product updated')

        setEditingProductId(null)
      }

      // CREATE PRODUCT
      else {
        const { error } = await supabase
          .from('products')
          .insert({
            tenant_id: tenantId,
            name: trimmedProductName,
            unit: trimmedUnit,
            base_limit:
              Number(baseLimit) || 0,
            category_id: selectedCategory,
            image_url: uploadedImageUrl,
          })

        if (error) {
          throw error
        }

        toast.success('Product added')
      }

      clearProductForm()

      setProductDialogOpen(false)

      fetchProducts()
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Failed to save product'
      )
    }
  }

  const handleEditCategory = (
    category: Category
  ) => {
    setCategoryName(category.name)
    setEditingCategoryId(category.id)
    setCategoryDialogOpen(true)
  }

  const handleEditProduct = (
    product: any
  ) => {
    setProductName(product.name)

    setUnit(product.unit || 'kg')

    setBaseLimit(
      String(product.base_limit || '')
    )

    setProductImageUrl(
      product.image_url || ''
    )

    setProductImageFile(null)

    const categoryMatch = categories.find(
      (c) =>
        c.name === product.category_name
    )

    setSelectedCategory(
      categoryMatch ? categoryMatch.id : ''
    )

    setEditingProductId(product.id)

    setProductDialogOpen(true)
  }

  const openNewProductDialog = () => {
    clearProductForm()
    setProductDialogOpen(true)
  }

  useEffect(() => {
    productsPager.setPage(1)
  }, [
    productsPager.setPage,
    selectedCategoryFilter,
  ])

  return (
    <div className="w-full space-y-6 p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">
          Settings & Master Data
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Manage categories, products,
          and vendor history from one
          place.
        </p>
      </div>

      <Tabs
        defaultValue="categories"
        className="gap-6"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-700">
              Catalog
            </p>

            <h2 className="text-xl font-semibold text-slate-900">
              Categories and Products
            </h2>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={() =>
                setCategoryDialogOpen(true)
              }
              className="gap-2"
            >
              <Tags className="h-4 w-4" />
              Add Category
            </Button>

            <Button
              variant="outline"
              onClick={
                openNewProductDialog
              }
              className="gap-2"
            >
              <Package className="h-4 w-4" />
              Add Product
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <TabsList
            variant="line"
            className="w-full justify-start gap-4 rounded-none border-b border-slate-200"
          >
            <TabsTrigger value="categories">
              Categories
            </TabsTrigger>

            <TabsTrigger value="vendors">
              Vendors
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="categories"
          className="space-y-6"
        >
          <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
            <CategoryListCard
              categories={categories}
              categoriesLoading={
                categoriesLoading
              }
              categoriesPager={
                categoriesPager
              }
              productCounts={productCounts}
              onEditCategory={
                handleEditCategory
              }
            />

            <ProductListCard
              categories={categories}
              filteredProducts={
                filteredProducts
              }
              productsLoading={
                productsLoading
              }
              productsPager={productsPager}
              selectedCategoryFilter={
                selectedCategoryFilter
              }
              onSelectedCategoryFilterChange={
                setSelectedCategoryFilter
              }
              onOpenImagePreview={
                openImagePreview
              }
              onEditProduct={
                handleEditProduct
              }
            />
          </div>
        </TabsContent>

        <TabsContent value="vendors">
          <VendorListCard
            vendorQuery={vendorQuery}
            onVendorQueryChange={
              setVendorQuery
            }
            filteredVendors={
              filteredVendors
            }
            vendorsLoading={
              vendorLoading
            }
            vendorsPager={vendorsPager}
          />
        </TabsContent>
      </Tabs>

      <CategoryDialog
        open={categoryDialogOpen}
        onOpenChange={(open) => {
          setCategoryDialogOpen(open)

          if (!open) {
            setEditingCategoryId(null)
          }
        }}
        categoryName={categoryName}
        onCategoryNameChange={
          setCategoryName
        }
        isEditing={Boolean(
          editingCategoryId
        )}
        onSave={handleAddCategory}
      />

      <ProductDialog
        open={productDialogOpen}
        onOpenChange={(open) => {
          setProductDialogOpen(open)

          if (!open) {
            clearProductForm()
          }
        }}
        productName={productName}
        onProductNameChange={
          setProductName
        }
        unit={unit}
        onUnitChange={setUnit}
        baseLimit={baseLimit}
        onBaseLimitChange={
          setBaseLimit
        }
        categories={categories}
        selectedCategory={
          selectedCategory
        }
        onSelectedCategoryChange={
          setSelectedCategory
        }
        selectedCategoryLabel={
          selectedCategoryLabel
        }
        productImageFile={
          productImageFile
        }
        productImageUrl={
          productImageUrl
        }
        onProductImageChange={
          handleProductImageChange
        }
        onOpenImagePreview={
          openImagePreview
        }
        isEditing={Boolean(
          editingProductId
        )}
        onSave={handleAddProduct}
        onCancel={clearProductForm}
      />

      <ImagePreviewDialog
        open={imagePreviewOpen}
        onOpenChange={
          setImagePreviewOpen
        }
        imagePreviewUrl={
          imagePreviewUrl
        }
        imagePreviewLabel={
          imagePreviewLabel
        }
      />
    </div>
  )
}