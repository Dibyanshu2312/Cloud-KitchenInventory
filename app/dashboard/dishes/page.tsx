'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Label } from '@/components/ui/label'
import { Save, Plus, Trash2, Copy, XCircle, Loader2, Package } from 'lucide-react'
import { toast } from 'sonner'

// ================= TYPES =================
type Product = {
  id: string
  name: string
  unit: string
  unit_price: number
}

type ChannelKey = 'zomato' | 'swiggy' | 'direct'

type Ingredient = {
  product_id: string
  qty: string
  price: number
  unit: string
  product_name?: string
}

type DishOption = {
  dish_id: string
  dish_name: string
}

type DishRow = {
  id: string
  name: string
}

type RecipeIngredient = {
  product_id: string
  product_name: string
  unit: string
  quantity_required: number
  unit_price: number
  ingredient_total: number
}

export default function DishesPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [products, setProducts] = useState<Product[]>([])
  const [dishName, setDishName] = useState('')
  
  const [ingredients, setIngredients] = useState<Ingredient[]>([
    { product_id: '', qty: '', price: 0, unit: '' }
  ])
  
  const [activeDropdown, setActiveDropdown] = useState<number | null>(null)
  const [searchMap, setSearchMap] = useState<Record<number, string>>({})
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0)

  const [prices, setPrices] = useState<Record<ChannelKey, string>>({
    zomato: '',
    swiggy: '',
    direct: '',
  })

  // 🔥 COPY INGREDIENTS MODAL STATE
  const [showCopyModal, setShowCopyModal] = useState(false)
  const [availableDishes, setAvailableDishes] = useState<DishOption[]>([])
  const [selectedSourceDish, setSelectedSourceDish] = useState<string>('')
  const [previewIngredients, setPreviewIngredients] = useState<RecipeIngredient[]>([])
  const [copyMode, setCopyMode] = useState<'replace' | 'merge'>('replace')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [isApplying, setIsApplying] = useState(false)

  // ================= FETCH PRODUCTS =================
  useEffect(() => {
    if (!tenantId) return

    const fetch = async () => {
      const { data } = await supabase
        .from('products')
        .select('id,name,unit,unit_price')
        .eq('tenant_id', tenantId)

      setProducts(data?.map((p: Product) => ({
        ...p,
        unit_price: Number(p.unit_price) || 0
      })) || [])
    }

    fetch()
  }, [tenantId])

  // ================= COPY MODAL: FETCH AVAILABLE DISHES =================
  const fetchAvailableDishes = async () => {
    try {
      const { data, error } = await supabase
        .from('dishes')
        .select('id, name')
        .eq('tenant_id', tenantId)
        .order('name')
      
      if (error) throw error
      setAvailableDishes((data || []).map((d: DishRow) => ({
        dish_id: d.id,
        dish_name: d.name
      })))
    } catch (err: any) {
      toast.error('Failed to load dishes')
    }
  }

  // ================= COPY MODAL: LOAD PREVIEW =================
  const loadPreviewIngredients = async (dishId: string) => {
    setPreviewLoading(true)
    try {
      const { data: recipes, error } = await supabase.rpc('get_dish_recipes', {
        p_dish_id: dishId
      })
      
      if (error) throw error
      if (!recipes || recipes.length === 0) {
        toast.info('This dish has no ingredients')
        setPreviewIngredients([])
        return
      }

      setPreviewIngredients(
        recipes.map((item: RecipeIngredient) => {
          const quantity = Number(item.quantity_required) || 0
          const unitPrice = Number(item.unit_price) || 0
          return {
            ...item,
            quantity_required: quantity,
            unit_price: unitPrice,
            ingredient_total: Number(item.ingredient_total) || quantity * unitPrice
          }
        })
      )
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load ingredients')
      setPreviewIngredients([])
    } finally {
      setPreviewLoading(false)
    }
  }

  // ================= COPY MODAL: APPLY INGREDIENTS =================
  const applyPreviewedIngredients = () => {
    if (previewIngredients.length === 0) return

    const newIngredients = previewIngredients.map(r => ({
      product_id: r.product_id,
      qty: String(r.quantity_required),
      price: r.unit_price,
      unit: r.unit,
      product_name: r.product_name
    }))

    if (copyMode === 'replace') {
      setIngredients(newIngredients)
      toast.success(`Replaced with ${previewIngredients.length} ingredients`)
    } else {
      const existingIds = new Set(ingredients.map(i => i.product_id))
      const uniqueNew = newIngredients.filter(ing => !existingIds.has(ing.product_id))
      
      if (uniqueNew.length === 0) {
        toast.info('All ingredients already exist')
      } else {
        setIngredients(prev => [...prev, ...uniqueNew])
        toast.success(`Added ${uniqueNew.length} new ingredients`)
      }
    }

    setShowCopyModal(false)
    setSelectedSourceDish('')
    setPreviewIngredients([])
  }

  // ================= INGREDIENTS =================
  const addIngredient = () => {
    setIngredients([
      ...ingredients,
      { product_id: '', qty: '', price: 0, unit: '' },
    ])
  }

  const selectProduct = (i: number, productId: string) => {
    const product = products.find((p) => p.id === productId)

    setIngredients(ingredients.map((ing, idx) => 
      idx === i 
        ? { 
            ...ing, 
            product_id: productId,
            price: product?.unit_price ? Number(product.unit_price) : 0,
            unit: product?.unit || '',
            product_name: product?.name
          }
        : ing
    ))
    setActiveDropdown(null)
    setHighlightedIndex(0)
  }

  const updateIngredient = (i: number, field: string, value: any) => {
    setIngredients(ingredients.map((ing, idx) => 
      idx === i ? { ...ing, [field]: value } : ing
    ))
  }

  const removeIngredient = (i: number) => {
    if (ingredients.length === 1) return 
    setIngredients(ingredients.filter((_, idx) => idx !== i))
  }

  // ================= COST =================
  const cost = ingredients.reduce((sum, ing) => {
    return sum + (Number(ing.qty) * Number(ing.price) || 0)
  }, 0)

  // ================= SAVE =================
  const handleSave = async () => {
    if (!dishName) return toast.error('Dish name required')

    try {
      const { data: dish, error } = await supabase.rpc('create_dish', {
        p_tenant_id: tenantId,
        p_name: dishName,
      })

      if (error) throw error
      const dishId = dish?.[0]?.id

      for (const ing of ingredients) {
        if (!ing.product_id || !ing.qty) continue
        await supabase.rpc('upsert_recipe', {
          p_dish_id: dishId,
          p_product_id: ing.product_id,
          p_quantity_required: Number(ing.qty),
        })
      }

      for (const channel of ['zomato', 'swiggy', 'direct'] as ChannelKey[]) {
        const price = prices[channel]
        if (price) {
          await supabase.rpc('upsert_price', {
            p_dish_id: dishId,
            p_channel: channel,
            p_selling_price: Number(price),
          })
        }
      }

      toast.success('Dish created successfully')
      
      setDishName('')
      setIngredients([{ product_id: '', qty: '', price: 0, unit: '' }])
      setSearchMap({})
      setPrices({ zomato: '', swiggy: '', direct: '' })
    } catch (error: any) {
      toast.error(error.message || 'Failed to save dish')
    }
  }

  const channelMap = [
    { key: 'zomato', label: 'Zomato' },
    { key: 'swiggy', label: 'Swiggy' },
    { key: 'direct', label: 'Personal' },
  ] as { key: ChannelKey; label: string }[]

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-8 space-y-8">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Create New Dish</h1>
          <p className="text-muted-foreground">Define recipe and pricing</p>
        </div>
        <Button onClick={handleSave} className="gap-2 w-full sm:w-auto">
          <Save className="w-4 h-4" /> Save Dish
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-2 space-y-6">
          {/* Dish Name */}
          <Card>
            <CardHeader>
              <CardTitle>Dish Info</CardTitle>
            </CardHeader>
            <CardContent>
              <Input
                placeholder="Dish name"
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
              />
            </CardContent>
          </Card>

          {/* Ingredients */}
          <Card>
            <CardHeader className="flex justify-between items-center">
              <CardTitle>Ingredients</CardTitle>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => {
                    fetchAvailableDishes()
                    setShowCopyModal(true)
                  }}
                  className="text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                >
                  <Copy className="w-4 h-4 mr-1" /> Copy from Dish
                </Button>
                <Button onClick={addIngredient} size="sm">
                  <Plus className="w-4 h-4" /> Add Item
                </Button>
              </div>
            </CardHeader>

            <CardContent className="overflow-hidden">
              <div className="max-h-[400px] overflow-y-auto overflow-x-hidden">
                <Table className="min-w-[600px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[45%]">Product</TableHead>
                      <TableHead className="w-[20%]">Qty</TableHead>
                      <TableHead className="w-[20%]">Cost</TableHead>
                      <TableHead className="w-[15%]"></TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody className={`relative transition-all duration-200 ${activeDropdown !== null ? 'pb-[200px]' : 'pb-0'}`}>
                    {ingredients.map((ing, i) => {
                      const filteredProducts = products.filter(p => 
                        p.name.toLowerCase().includes((searchMap[i] || '').toLowerCase())
                      )

                      return (
                        <TableRow key={i} className="border-b last:border-0">
                          <TableCell className="py-4 relative overflow-visible">
                            <div className="relative">
                              <input
                                type="text"
                                value={
                                  activeDropdown === i 
                                    ? searchMap[i] || '' 
                                    : ing.product_id
                                      ? products.find(p => p.id === ing.product_id)?.name || ''
                                      : searchMap[i] || ''
                                }
                                onChange={(e) => {
                                  setSearchMap(prev => ({ ...prev, [i]: e.target.value }))
                                  setHighlightedIndex(0) 
                                }}
                                onFocus={(e) => {
                                  setActiveDropdown(i)
                                  setSearchMap(prev => ({ ...prev, [i]: '' }))
                                  setTimeout(() => {
                                    e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })
                                  }, 100)
                                }}
                                onBlur={() => {
                                  setTimeout(() => {
                                    setActiveDropdown(null)
                                    setHighlightedIndex(0)
                                  }, 200)
                                }}
                                onKeyDown={(e) => {
                                  if (activeDropdown !== i) return
                                  if (e.key === 'ArrowDown') {
                                    e.preventDefault()
                                    setHighlightedIndex(prev => Math.min(prev + 1, filteredProducts.length - 1))
                                  } else if (e.key === 'ArrowUp') {
                                    e.preventDefault()
                                    setHighlightedIndex(prev => Math.max(prev - 1, 0))
                                  } else if (e.key === 'Enter') {
                                    e.preventDefault()
                                    if (filteredProducts[highlightedIndex]) {
                                      selectProduct(i, filteredProducts[highlightedIndex].id)
                                    }
                                  }
                                }}
                                placeholder="Search product..."
                                className="w-full border rounded-md bg-background text-sm p-2 focus:outline-none focus:ring-2 focus:ring-ring"
                              />

                              {activeDropdown === i && (
                                <div className="absolute z-[100] w-full bg-popover border rounded-md shadow-lg mt-1 max-h-48 overflow-y-auto">
                                  {filteredProducts.map((p, idx) => (
                                    <div
                                      key={p.id}
                                      className={`px-3 py-2 cursor-pointer text-sm flex justify-between items-center transition-colors
                                        ${highlightedIndex === idx ? 'bg-primary/10 text-primary' : 'hover:bg-muted'}
                                      `}
                                      onMouseEnter={() => setHighlightedIndex(idx)}
                                      onClick={() => selectProduct(i, p.id)}
                                    >
                                      <span className="font-medium truncate mr-2">{p.name}</span>
                                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                                        ₹{Number(p.unit_price).toFixed(2)} {p.unit}
                                      </span>
                                    </div>
                                  ))}
                                  {filteredProducts.length === 0 && (
                                    <div className="px-3 py-2 text-xs text-muted-foreground text-center">
                                      No products found
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="py-4">
                            <div className="flex items-center gap-2">
                              <Input
                                className="w-16 sm:w-20"
                                value={ing.qty}
                                type="number"
                                min="0"
                                step="0.01"
                                onKeyDown={(e) => {
                                  if (e.key === '-' || e.key === 'e') e.preventDefault()
                                }}
                                onChange={(e) => {
                                  const val = e.target.value
                                  if (Number(val) < 0) return
                                  updateIngredient(i, 'qty', val)
                                }}
                              />
                              {ing.unit && (
                                <span className="text-sm text-muted-foreground whitespace-nowrap min-w-[2rem]">
                                  {ing.unit}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="py-4 font-mono font-medium">
                            ₹ {(Number(ing.qty) * Number(ing.price)).toFixed(2)}
                          </TableCell>

                          <TableCell className="py-4">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="icon" onClick={addIngredient} className="text-primary hover:text-primary hover:bg-primary/10">
                                <Plus size={16} />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => removeIngredient(i)} disabled={ingredients.length === 1} className="text-destructive hover:text-destructive hover:bg-destructive/10 disabled:opacity-30">
                                <Trash2 size={16} />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN - PRICING */}
        <div className="space-y-6">
          <Card className="sticky top-6">
            <CardHeader>
              <CardTitle>Pricing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-4 bg-muted rounded-lg flex justify-between items-center">
                <span className="font-medium">Total Cost</span>
                <span className="text-xl font-bold font-mono">₹ {cost.toFixed(2)}</span>
              </div>

              <div className="space-y-4">
                {channelMap.map((ch) => {
                  const profit = Number(prices[ch.key] || 0) - cost
                  return (
                    <div key={ch.key} className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <Label>{ch.label}</Label>
                        {prices[ch.key] && (
                          <span className={`text-xs font-medium ${profit >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                            {profit >= 0 ? '+' : ''}₹ {profit.toFixed(2)} margin
                          </span>
                        )}
                      </div>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        onKeyDown={(e) => {
                          if (e.key === '-' || e.key === 'e') e.preventDefault()
                        }}
                        placeholder="Selling price"
                        value={prices[ch.key]}
                        onChange={(e) => {
                          const val = e.target.value
                          if (Number(val) < 0) return
                          setPrices({ ...prices, [ch.key]: val })
                        }}
                      />
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 🔥 COPY INGREDIENTS MODAL */}
      {showCopyModal && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowCopyModal(false)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col animate-in fade-in zoom-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-6 border-b bg-gradient-to-r from-emerald-50 to-white flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Copy Ingredients</h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {selectedSourceDish 
                      ? `Editing: ${availableDishes.find(d => d.dish_id === selectedSourceDish)?.dish_name}`
                      : 'Select a dish to copy from'}
                  </p>
                </div>
                <button onClick={() => setShowCopyModal(false)} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                  <XCircle className="w-5 h-5 text-gray-400" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {/* Step 1: Dish Selector */}
              {!selectedSourceDish ? (
                <div className="space-y-2">
                  <Label>Source Dish</Label>
                  <select
                    value={selectedSourceDish}
                    onChange={(e) => {
                      const nextValue = e.target.value
                      setSelectedSourceDish(nextValue)
                      if (!nextValue) {
                        setPreviewIngredients([])
                        return
                      }
                      loadPreviewIngredients(nextValue)
                    }}
                    className="w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Select a dish...</option>
                    {availableDishes.map(dish => (
                      <option key={dish.dish_id} value={dish.dish_id}>{dish.dish_name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Loading State */}
                  {previewLoading ? (
                    <div className="space-y-3">
                      {[...Array(3)].map((_, i) => (
                        <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />
                      ))}
                    </div>
                  ) : previewIngredients.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
                      <p>No ingredients found in this dish</p>
                    </div>
                  ) : (
                    <>
                      {/* Preview Table with Editable Quantities */}
                      <div className="border rounded-lg overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-[40%]">Ingredient</TableHead>
                              <TableHead className="w-[20%]">Unit</TableHead>
                              <TableHead className="w-[20%]">Quantity</TableHead>
                              <TableHead className="w-[20%] text-right">Total Cost</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {previewIngredients.map((ing, idx) => (
                              <TableRow key={ing.product_id}>
                                <TableCell className="font-medium text-sm">{ing.product_name}</TableCell>
                                <TableCell className="text-sm text-gray-500">{ing.unit}</TableCell>
                                <TableCell>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={ing.quantity_required}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0
                                      setPreviewIngredients(prev => 
                                        prev.map((item, i) => 
                                          i === idx 
                                            ? { 
                                                ...item, 
                                                quantity_required: val,
                                                ingredient_total: val * item.unit_price
                                              } 
                                            : item
                                        )
                                      )
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === '-' || e.key === 'e') e.preventDefault()
                                    }}
                                    className="w-20 px-2 py-1 border rounded text-sm focus:ring-2 focus:ring-emerald-500"
                                  />
                                </TableCell>
                                <TableCell className="text-right font-mono text-sm text-gray-700">
                                  ₹{ing.ingredient_total.toFixed(2)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>

                      {/* Copy Mode */}
                      <div className="space-y-2 p-3 bg-gray-50 rounded-lg">
                        <Label>Apply Mode</Label>
                        <div className="flex gap-4">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="copyMode"
                              value="replace"
                              checked={copyMode === 'replace'}
                              onChange={() => setCopyMode('replace')}
                              className="text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="text-sm">Replace all current ingredients</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="copyMode"
                              value="merge"
                              checked={copyMode === 'merge'}
                              onChange={() => setCopyMode('merge')}
                              className="text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="text-sm">Add only missing ingredients</span>
                          </label>
                        </div>
                      </div>

                      {/* Summary */}
                      <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-lg border border-emerald-100">
                        <span className="text-sm text-emerald-800">
                          Preview total: <span className="font-bold">₹{previewIngredients.reduce((sum, i) => sum + i.ingredient_total, 0).toFixed(2)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSourceDish('')
                            setPreviewIngredients([])
                          }}
                          className="text-sm text-emerald-600 hover:text-emerald-700 font-medium"
                        >
                          ← Choose different dish
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t bg-gray-50 flex justify-end gap-3 flex-shrink-0">
              <Button variant="outline" onClick={() => { setShowCopyModal(false); setSelectedSourceDish(''); setPreviewIngredients([]); }} disabled={isApplying}>
                Cancel
              </Button>
              {selectedSourceDish && previewIngredients.length > 0 && (
                <Button onClick={applyPreviewedIngredients} disabled={previewLoading} className="bg-emerald-600 hover:bg-emerald-700">
                  {isApplying ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Copy className="w-4 h-4 mr-2" />}
                  Apply {previewIngredients.length} Ingredients
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}