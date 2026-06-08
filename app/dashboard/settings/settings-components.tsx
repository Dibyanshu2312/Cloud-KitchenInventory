'use client'

import { type ChangeEvent } from 'react'
import { Edit2, Image as ImageIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { PaginationControls } from '@/components/ui/pagination'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export type Category = {
  id: string
  name: string
}

export type Product = {
  id: string
  name: string
  unit: string
  base_limit: number
  current_stock: number
  image_url?: string | null
  category_name?: string | null
}

export type VendorRow = {
  name: string
  phone: string
  last_seen: string
  invoice_count: number
}

export type PaginationState<T> = {
  paged: T[]
  page: number
  pageSize: number
  totalPages: number
  fromRow: number
  toRow: number
  totalCount: number
  setPage: (page: number) => void
}

export type CategoryListCardProps = {
  categories: Category[]
  categoriesLoading: boolean
  categoriesPager: PaginationState<Category>
  productCounts: Map<string, number>
  onEditCategory: (category: Category) => void
}

export type ProductListCardProps = {
  categories: Category[]
  filteredProducts: Product[]
  productsLoading: boolean
  productsPager: PaginationState<Product>
  selectedCategoryFilter: string
  onSelectedCategoryFilterChange: (value: string) => void
  onOpenImagePreview: (url: string, label: string) => void
  onEditProduct: (product: Product) => void
}

export type VendorListCardProps = {
  vendorQuery: string
  onVendorQueryChange: (value: string) => void
  filteredVendors: VendorRow[]
  vendorsLoading: boolean
  vendorsPager: PaginationState<VendorRow>
}

export type CategoryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryName: string
  onCategoryNameChange: (value: string) => void
  isEditing: boolean
  onSave: () => void
}

export type ProductDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  productName: string
  onProductNameChange: (value: string) => void
  unit: string
  onUnitChange: (value: string) => void
  baseLimit: string
  onBaseLimitChange: (value: string) => void
  categories: Category[]
  selectedCategory: string
  onSelectedCategoryChange: (value: string) => void
  selectedCategoryLabel: string
  productImageFile: File | null
  productImageUrl: string
  onProductImageChange: (event: ChangeEvent<HTMLInputElement>) => void
  onOpenImagePreview: (url: string, label: string) => void
  isEditing: boolean
  onSave: () => void
  onCancel: () => void
}

export type ImagePreviewDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  imagePreviewUrl: string
  imagePreviewLabel: string
}

const renderPagination = <T,>(pager: PaginationState<T>) => {
  if (pager.totalCount <= pager.pageSize) return null

  return (
    <tr>
      <td colSpan={999} className="p-3">
        <PaginationControls
          page={pager.page}
          setPage={pager.setPage}
          totalPages={pager.totalPages}
          fromRow={pager.fromRow}
          toRow={pager.toRow}
          totalCount={pager.totalCount}
        />
      </td>
    </tr>
  )
}

export function CategoryListCard({
  categories,
  categoriesLoading,
  categoriesPager,
  productCounts,
  onEditCategory,
}: CategoryListCardProps) {
  return (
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
                      <Button variant="ghost" onClick={() => onEditCategory(category)} className="p-2">
                        <Edit2 className="h-4 w-4 text-slate-600" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {renderPagination(categoriesPager)}
              </>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

export function ProductListCard({
  categories,
  filteredProducts,
  productsLoading,
  productsPager,
  selectedCategoryFilter,
  onSelectedCategoryFilterChange,
  onOpenImagePreview,
  onEditProduct,
}: ProductListCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <CardTitle>Product List</CardTitle>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <span className="text-sm text-slate-500">{filteredProducts.length} total</span>
          <Select value={selectedCategoryFilter} onValueChange={(value) => onSelectedCategoryFilterChange(value ?? '__all__')}>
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
                <TableHead className="text-right">Base Limit</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productsLoading ? (
                [...Array(5)].map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 animate-pulse rounded-full bg-slate-200" />
                        <div className="h-3 w-32 animate-pulse rounded bg-slate-200" />
                      </div>
                    </TableCell>
                    <TableCell><div className="h-3 w-24 animate-pulse rounded bg-slate-200" /></TableCell>
                    <TableCell><div className="ml-auto h-3 w-12 animate-pulse rounded bg-slate-200" /></TableCell>
                    <TableCell><div className="ml-auto h-3 w-12 animate-pulse rounded bg-slate-200" /></TableCell>
                    <TableCell><div className="ml-auto h-3 w-10 animate-pulse rounded bg-slate-200" /></TableCell>
                  </TableRow>
                ))
              ) : filteredProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="p-6 text-center text-slate-500">
                    No products found.
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {productsPager.paged.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium text-slate-900">
                        <div className="flex items-center gap-3">
                          {product.image_url ? (
                            <button
                              type="button"
                              onClick={() => onOpenImagePreview(product.image_url || '', product.name)}
                              className="group relative block h-10 w-10 shrink-0 cursor-zoom-in rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-slate-400"
                              aria-label={`Open ${product.name} image preview`}
                            >
                              <img
                                src={product.image_url}
                                alt={product.name}
                                className="h-10 w-10 rounded-full border border-slate-200 object-cover"
                              />
                              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/0 text-white transition group-hover:bg-slate-950/35">
                                <span className="rounded-full bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-medium opacity-0 transition group-hover:opacity-100">
                                  View
                                </span>
                              </span>
                            </button>
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                              <ImageIcon className="h-4 w-4" />
                            </div>
                          )}
                          <span>{product.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>{product.category_name || '-'}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        <span>{product.base_limit}</span>
                        <span className="ml-1 text-xs text-slate-500">{product.unit}</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-slate-600">
                        <span>{product.current_stock}</span>
                        <span className="ml-1 text-xs text-slate-500">{product.unit}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" onClick={() => onEditProduct(product)} className="p-2">
                          <Edit2 className="h-4 w-4 text-slate-600" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {renderPagination(productsPager)}
                </>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

export function VendorListCard({
  vendorQuery,
  onVendorQueryChange,
  filteredVendors,
  vendorsLoading,
  vendorsPager,
}: VendorListCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <CardTitle>Vendor List</CardTitle>
        <Input
          placeholder="Search vendors..."
          value={vendorQuery}
          onChange={(e) => onVendorQueryChange(e.target.value)}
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
              {vendorsLoading ? (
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
                      <TableCell>{new Date(vendor.last_seen).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}</TableCell>
                      <TableCell className="text-right tabular-nums">{vendor.invoice_count}</TableCell>
                    </TableRow>
                  ))}
                  {renderPagination(vendorsPager)}
                </>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

export function CategoryDialog({
  open,
  onOpenChange,
  categoryName,
  onCategoryNameChange,
  isEditing,
  onSave,
}: CategoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Category' : 'Add Category'}</DialogTitle>
          <DialogDescription>Create a new category for your product catalog.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Input
            placeholder="Category name"
            value={categoryName}
            onChange={(e) => onCategoryNameChange(e.target.value)}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={onSave}>{isEditing ? 'Update Category' : 'Save Category'}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function ProductDialog({
  open,
  onOpenChange,
  productName,
  onProductNameChange,
  unit,
  onUnitChange,
  baseLimit,
  onBaseLimitChange,
  categories,
  selectedCategory,
  onSelectedCategoryChange,
  selectedCategoryLabel,
  productImageFile,
  productImageUrl,
  onProductImageChange,
  onOpenImagePreview,
  isEditing,
  onSave,
  onCancel,
}: ProductDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Product' : 'Add Product'}</DialogTitle>
          <DialogDescription>
            Add a new ingredient or stock item and attach it to a category.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Input
            placeholder="Product name"
            value={productName}
            onChange={(e) => onProductNameChange(e.target.value)}
            autoFocus
          />
          <Input
            placeholder="Unit"
            value={unit}
            onChange={(e) => onUnitChange(e.target.value)}
          />
          <Input
            type="number"
            placeholder="Base stock limit"
            value={baseLimit}
            onChange={(e) => onBaseLimitChange(e.target.value)}
          />
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Product image</label>
            <Input type="file" accept=".jpg,.jpeg,.webp,image/jpeg,image/jpg,image/webp" onChange={onProductImageChange} />
            {productImageFile ? (
              <p className="text-xs text-slate-500">Selected: {productImageFile.name}</p>
            ) : productImageUrl ? (
              <button
                type="button"
                onClick={() => onOpenImagePreview(productImageUrl, productName || 'Product image preview')}
                className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-slate-400"
              >
                <img
                  src={productImageUrl}
                  alt={productName || 'Product image preview'}
                  className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-slate-700">Click to preview</p>
                  <p className="text-xs text-slate-500">Current image will stay unless you upload a new one.</p>
                </div>
              </button>
            ) : null}
          </div>
          <Select value={selectedCategory} onValueChange={(value) => onSelectedCategoryChange(value ?? '')}>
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
            <Button
              variant="outline"
              onClick={() => {
                onCancel()
                onOpenChange(false)
              }}
            >
              Cancel
            </Button>
            <Button onClick={onSave}>{isEditing ? 'Update Product' : 'Save Product'}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function ImagePreviewDialog({
  open,
  onOpenChange,
  imagePreviewUrl,
  imagePreviewLabel,
}: ImagePreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>{imagePreviewLabel}</DialogTitle>
          <DialogDescription>Preview the selected product image.</DialogDescription>
        </DialogHeader>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
          {imagePreviewUrl ? (
            <img
              src={imagePreviewUrl}
              alt={imagePreviewLabel}
              className="max-h-[70vh] w-full object-contain"
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
