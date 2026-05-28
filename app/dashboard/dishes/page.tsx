'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Save, Plus, Trash2, Copy, XCircle, Loader2, Package, PencilLine } from 'lucide-react'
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

type DishListRow = {
  dish_id: string
  dish_name: string
  cost: number
  zomato: number | null
  swiggy: number | null
  direct: number | null
  zomato_active?: boolean | null
  swiggy_active?: boolean | null
  direct_active?: boolean | null
}

type RecipeIngredient = {
  product_id: string
  product_name: string
  unit: string
  quantity_required: number
  unit_price: number
  ingredient_total: number
}

type ComboSelection = {
  dish_id: string
  quantity: string
}

export default function DishesPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [products, setProducts] = useState<Product[]>([])
  const [dishName, setDishName] = useState('')
  const [dishList, setDishList] = useState<DishListRow[]>([])
  const [dishQuery, setDishQuery] = useState('')
  const [listLoading, setListLoading] = useState(true)
  const [dishModalOpen, setDishModalOpen] = useState(false)
  const [editingDish, setEditingDish] = useState<DishListRow | null>(null)
  const [savingDish, setSavingDish] = useState(false)
  const [channelActive, setChannelActive] = useState<Record<ChannelKey, boolean>>({
    zomato: true,
    swiggy: true,
    direct: true,
  })
  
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

  // Persist dish form as draft while modal is open. Mirrors to server when available.
  useEffect(() => {
    if (!tenantId) return
    if (!dishModalOpen) return
    // If editing existing dish, prefer server-loaded content (openEditModal handles it)
    if (editingDish) return

    const key = `dishes-draft:${tenantId}`
    try {
      const raw = sessionStorage.getItem(key)
      if (raw) {
        const parsed = JSON.parse(raw)
        setDishName(parsed.dishName || '')
        setIngredients(parsed.ingredients || [{ product_id: '', qty: '', price: 0, unit: '' }])
        setPrices(parsed.prices || { zomato: '', swiggy: '', direct: '' })
        setChannelActive(parsed.channelActive || { zomato: true, swiggy: true, direct: true })
      }
    } catch (e) {
      // ignore
    }

    ;(async () => {
      try {
        const { data, error } = await supabase
          .from('dishes_drafts')
          .select('payload')
          .eq('tenant_id', tenantId)
          .limit(1)
        if (!error && data && data.length > 0) {
          const payload = data[0].payload
          if (payload) {
            setDishName(payload.dishName || '')
            setIngredients(payload.ingredients || [{ product_id: '', qty: '', price: 0, unit: '' }])
            setPrices(payload.prices || { zomato: '', swiggy: '', direct: '' })
            setChannelActive(payload.channelActive || { zomato: true, swiggy: true, direct: true })
          }
        }
      } catch (e) {
        // noop
      }
    })()
  }, [tenantId, dishModalOpen, editingDish])

  useEffect(() => {
    if (!tenantId) return
    if (!dishModalOpen) return
    if (editingDish) return

    const key = `dishes-draft:${tenantId}`
    const payload = { dishName, ingredients, prices, channelActive }
    try {
      sessionStorage.setItem(key, JSON.stringify(payload))
    } catch (e) {
      // ignore
    }

    ;(async () => {
      try {
        await supabase.from('dishes_drafts').upsert({ tenant_id: tenantId, payload })
      } catch (e) {
        // ignore
      }
    })()
  }, [tenantId, dishModalOpen, editingDish, dishName, ingredients, prices, channelActive])

  // 🔥 COPY INGREDIENTS MODAL STATE
  const [showCopyModal, setShowCopyModal] = useState(false)
  const [availableDishes, setAvailableDishes] = useState<DishOption[]>([])
  const [selectedSourceDish, setSelectedSourceDish] = useState<string>('')
  const [previewIngredients, setPreviewIngredients] = useState<RecipeIngredient[]>([])
  const [copyMode, setCopyMode] = useState<'replace' | 'merge'>('replace')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [showComboModal, setShowComboModal] = useState(false)
  const [comboSelections, setComboSelections] = useState<ComboSelection[]>([
    { dish_id: '', quantity: '1' },
  ])
  const [comboPreviewIngredients, setComboPreviewIngredients] = useState<RecipeIngredient[]>([])
  const [comboPreviewLoading, setComboPreviewLoading] = useState(false)
  const [comboIsApplying, setComboIsApplying] = useState(false)

  const normalizeIngredientRows = (rows: Ingredient[]) => {
    const merged = new Map<string, Ingredient>()

    rows.forEach((row) => {
      if (!row.product_id) return

      const quantity = Number(row.qty) || 0
      const existing = merged.get(row.product_id)

      if (existing) {
        merged.set(row.product_id, {
          ...existing,
          qty: String((Number(existing.qty) || 0) + quantity),
          price: existing.price || row.price,
          unit: existing.unit || row.unit,
          product_name: existing.product_name || row.product_name,
        })
        return
      }

      merged.set(row.product_id, {
        ...row,
        qty: String(quantity),
      })
    })

    return Array.from(merged.values())
  }

  const convertRecipeRows = (rows: RecipeIngredient[], multiplier = 1) =>
    rows.map((item) => {
      const quantity = (Number(item.quantity_required) || 0) * multiplier
      const unitPrice = Number(item.unit_price) || 0

      return {
        product_id: item.product_id,
        qty: String(quantity),
        price: unitPrice,
        unit: item.unit,
        product_name: item.product_name,
      }
    })

  const mergeRecipePreview = (rows: RecipeIngredient[]) =>
    normalizeIngredientRows(
      rows.map((item) => ({
        product_id: item.product_id,
        qty: String(Number(item.quantity_required) || 0),
        price: Number(item.unit_price) || 0,
        unit: item.unit,
        product_name: item.product_name,
      }))
    ).map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name || '',
      unit: item.unit,
      quantity_required: Number(item.qty) || 0,
      unit_price: Number(item.price) || 0,
      ingredient_total: (Number(item.qty) || 0) * (Number(item.price) || 0),
    }))

  const applyIngredientBatch = (incoming: Ingredient[], mode: 'replace' | 'merge') => {
    const normalizedIncoming = normalizeIngredientRows(incoming)

    if (mode === 'replace') {
      setIngredients(normalizedIncoming)
      return normalizedIncoming.length
    }

    setIngredients((prev) => normalizeIngredientRows([...prev, ...normalizedIncoming]))
    return normalizedIncoming.length
  }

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

  const fetchDishList = async () => {
    if (!tenantId) return
    setListLoading(true)
    const { data, error } = await supabase.rpc('get_dishes', {
      p_tenant_id: tenantId,
    })

    if (error) {
      toast.error(error.message)
      setDishList([])
      setListLoading(false)
      return
    }

    const normalized = (data || []).map((row: DishListRow) => ({
      ...row,
      cost: Number(row.cost) || 0,
      zomato: row.zomato === null ? null : Number(row.zomato) || 0,
      swiggy: row.swiggy === null ? null : Number(row.swiggy) || 0,
      direct: row.direct === null ? null : Number(row.direct) || 0,
      zomato_active: row.zomato_active ?? true,
      swiggy_active: row.swiggy_active ?? true,
      direct_active: row.direct_active ?? true,
    }))

    setDishList(normalized)
    setListLoading(false)
  }

  useEffect(() => {
    if (tenantId) fetchDishList()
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
    } catch (err: unknown) {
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
        mergeRecipePreview(
          recipes.map((item: RecipeIngredient) => ({
            ...item,
            quantity_required: Number(item.quantity_required) || 0,
            unit_price: Number(item.unit_price) || 0,
            ingredient_total:
              Number(item.ingredient_total) ||
              (Number(item.quantity_required) || 0) * (Number(item.unit_price) || 0),
          }))
        )
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load ingredients')
      setPreviewIngredients([])
    } finally {
      setPreviewLoading(false)
    }
  }

  // ================= COPY MODAL: APPLY INGREDIENTS =================
  const applyPreviewedIngredients = () => {
    if (previewIngredients.length === 0) return

    setIsApplying(true)

    const newIngredients = previewIngredients.map((r) => ({
      product_id: r.product_id,
      qty: String(r.quantity_required),
      price: r.unit_price,
      unit: r.unit,
      product_name: r.product_name
    }))

    const appliedCount = applyIngredientBatch(newIngredients, copyMode)

    if (copyMode === 'replace') {
      toast.success(`Replaced with ${appliedCount} ingredients`)
    } else {
      toast.success(`Merged ${appliedCount} ingredients`)
    }

    setShowCopyModal(false)
    setSelectedSourceDish('')
    setPreviewIngredients([])
    setIsApplying(false)
  }

  const loadComboPreview = async () => {
    const selectedRows = comboSelections.filter((row) => row.dish_id && Number(row.quantity) > 0)

    if (selectedRows.length === 0) {
      toast.error('Select at least one dish with quantity')
      return
    }

    setComboPreviewLoading(true)
    try {
      const allRows = await Promise.all(
        selectedRows.map(async (row) => {
          const { data: recipes, error } = await supabase.rpc('get_dish_recipes', {
            p_dish_id: row.dish_id,
          })

          if (error) throw error

          return convertRecipeRows(
            (recipes || []) as RecipeIngredient[],
            Number(row.quantity) || 0
          )
        })
      )

      const flattened = allRows.flat()

      if (flattened.length === 0) {
        toast.info('No ingredients found in selected dishes')
        setComboPreviewIngredients([])
        return
      }

      setComboPreviewIngredients(
        mergeRecipePreview(
          flattened.map((item) => ({
            product_id: item.product_id,
            product_name: item.product_name || '',
            unit: item.unit,
            quantity_required: Number(item.qty) || 0,
            unit_price: Number(item.price) || 0,
            ingredient_total: (Number(item.qty) || 0) * (Number(item.price) || 0),
          }))
        )
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to build combo preview')
      setComboPreviewIngredients([])
    } finally {
      setComboPreviewLoading(false)
    }
  }

  const applyComboPreviewedIngredients = () => {
    if (comboPreviewIngredients.length === 0) return

    setComboIsApplying(true)

    const incoming = comboPreviewIngredients.map((item) => ({
      product_id: item.product_id,
      qty: String(item.quantity_required),
      price: item.unit_price,
      unit: item.unit,
      product_name: item.product_name,
    }))

    applyIngredientBatch(incoming, copyMode)

    toast.success(
      copyMode === 'replace'
        ? `Combo replaced with ${comboPreviewIngredients.length} ingredients`
        : `Combo merged with ${comboPreviewIngredients.length} ingredients`
    )

    setShowComboModal(false)
    setComboSelections([{ dish_id: '', quantity: '1' }])
    setComboPreviewIngredients([])
    setComboIsApplying(false)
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

  const updateIngredient = (i: number, field: string, value: string | number) => {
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

  const resetDishForm = () => {
    setDishName('')
    setIngredients([{ product_id: '', qty: '', price: 0, unit: '' }])
    setSearchMap({})
    setActiveDropdown(null)
    setHighlightedIndex(0)
    setPrices({ zomato: '', swiggy: '', direct: '' })
    setChannelActive({ zomato: true, swiggy: true, direct: true })
    setEditingDish(null)
    setSelectedSourceDish('')
    setPreviewIngredients([])
    setComboSelections([{ dish_id: '', quantity: '1' }])
    setComboPreviewIngredients([])
  }

  const clearDishDraft = async () => {
    if (!tenantId) return

    const key = `dishes-draft:${tenantId}`
    try {
      sessionStorage.removeItem(key)
    } catch (e) {
      // ignore
    }

    try {
      await supabase.from('dishes_drafts').delete().eq('tenant_id', tenantId)
    } catch (e) {
      // ignore
    }
  }

  const closeDishModal = () => {
    setDishModalOpen(false)
    void clearDishDraft()
    resetDishForm()
  }

  const openCreateModal = () => {
    resetDishForm()
    setDishModalOpen(true)
  }

  const loadDishIngredients = async (dishId: string) => {
    const { data: recipes, error } = await supabase.rpc('get_dish_recipes', {
      p_dish_id: dishId,
    })

    if (error) {
      toast.error(error.message || 'Failed to load ingredients')
      setIngredients([{ product_id: '', qty: '', price: 0, unit: '' }])
      return
    }

    if (!recipes || recipes.length === 0) {
      setIngredients([{ product_id: '', qty: '', price: 0, unit: '' }])
      return
    }

    setIngredients(
      recipes.map((item: RecipeIngredient) => ({
        product_id: item.product_id,
        qty: String(Number(item.quantity_required) || 0),
        price: Number(item.unit_price) || 0,
        unit: item.unit,
        product_name: item.product_name,
      }))
    )
  }

  const openEditModal = async (row: DishListRow) => {
    setEditingDish(row)
    setDishName(row.dish_name)
    setPrices({
      zomato: row.zomato === null ? '' : String(row.zomato ?? ''),
      swiggy: row.swiggy === null ? '' : String(row.swiggy ?? ''),
      direct: row.direct === null ? '' : String(row.direct ?? ''),
    })
    setChannelActive({
      zomato: row.zomato_active ?? true,
      swiggy: row.swiggy_active ?? true,
      direct: row.direct_active ?? true,
    })
    setDishModalOpen(true)
    await loadDishIngredients(row.dish_id)
  }

  const filteredDishes = useMemo(() => {
    if (!dishQuery.trim()) return dishList
    const q = dishQuery.toLowerCase()
    return dishList.filter((d) => d.dish_name.toLowerCase().includes(q))
  }, [dishList, dishQuery])

  // ================= SAVE =================
  const handleSave = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (!dishName) return toast.error('Dish name required')

    setSavingDish(true)
    try {
      let dishId = editingDish?.dish_id

      if (!dishId) {
        const { data: dish, error } = await supabase.rpc('create_dish', {
          p_tenant_id: tenantId,
          p_name: dishName,
        })

        if (error) throw error
        dishId = dish?.[0]?.id
      } else {
        const { error } = await supabase
          .from('dishes')
          .update({ name: dishName })
          .eq('id', dishId)
          .eq('tenant_id', tenantId)

        if (error) throw error

        await supabase.from('recipes').delete().eq('dish_id', dishId)
      }

      if (!dishId) throw new Error('Failed to resolve dish id')

      for (const ing of ingredients) {
        if (!ing.product_id || !ing.qty) continue
        await supabase.rpc('upsert_recipe', {
          p_dish_id: dishId,
          p_product_id: ing.product_id,
          p_quantity_required: Number(ing.qty),
        })
      }

      for (const channel of ['zomato', 'swiggy', 'direct'] as ChannelKey[]) {
        const rawPrice = prices[channel].trim()
        const parsedPrice = rawPrice === '' ? null : Number(rawPrice)

        if (rawPrice !== '' && Number.isNaN(parsedPrice)) {
          throw new Error(`Invalid price for ${channel}`)
        }

        await supabase.rpc('upsert_price', {
          p_dish_id: dishId,
          p_channel: channel,
          p_selling_price: parsedPrice,
        })

        await supabase.rpc('set_dish_channel_active', {
          p_dish_id: dishId,
          p_channel: channel,
          p_is_active: channelActive[channel],
        })
      }

      toast.success(editingDish ? 'Dish updated' : 'Dish created successfully')
      await clearDishDraft()
      closeDishModal()
      fetchDishList()
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to save dish')
    } finally {
      setSavingDish(false)
    }
  }

  const channelMap = [
    { key: 'zomato', label: 'Zomato' },
    { key: 'swiggy', label: 'Swiggy' },
    { key: 'direct', label: 'Personal' },
  ] as { key: ChannelKey; label: string }[]

  return (
    <div className="w-full space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dishes</h1>
          <p className="text-muted-foreground">Manage recipes, pricing, and channel availability.</p>
        </div>
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
          <Input
            value={dishQuery}
            onChange={(e) => setDishQuery(e.target.value)}
            placeholder="Search dishes..."
            className="md:w-64"
          />
          <Button onClick={openCreateModal} className="gap-2">
            <Plus className="w-4 h-4" /> New Dish
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
        <Table className="w-full text-sm">
          <TableHeader className="border-b bg-slate-50 text-left">
            <TableRow>
              <TableHead className="px-4 py-3 text-slate-500">Dish</TableHead>
              <TableHead className="px-4 py-3 text-right text-slate-500">Cost</TableHead>
              <TableHead className="px-4 py-3 text-slate-500">Channels</TableHead>
              <TableHead className="px-4 py-3 text-right text-slate-500">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listLoading ? (
              [...Array(6)].map((_, idx) => (
                <TableRow key={idx} className="border-b">
                  <TableCell className="px-4 py-4"><div className="h-3 w-36 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell className="px-4 py-4"><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell className="px-4 py-4"><div className="h-3 w-48 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell className="px-4 py-4"><div className="ml-auto h-7 w-8 animate-pulse rounded bg-slate-200" /></TableCell>
                </TableRow>
              ))
            ) : filteredDishes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="px-4 py-8 text-center text-slate-500">
                  No dishes found.
                </TableCell>
              </TableRow>
            ) : (
              filteredDishes.map((dish) => (
                <TableRow key={dish.dish_id} className="border-b last:border-0">
                  <TableCell className="px-4 py-4 font-medium text-slate-900">
                    {dish.dish_name}
                  </TableCell>
                  <TableCell className="px-4 py-4 text-right font-mono text-slate-700">
                    ₹ {dish.cost.toFixed(2)}
                  </TableCell>
                  <TableCell className="px-4 py-4">
                    <div className="flex flex-wrap gap-2">
                      <Badge className={dish.zomato_active ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}>
                        Zomato
                      </Badge>
                      <Badge className={dish.swiggy_active ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}>
                        Swiggy
                      </Badge>
                      <Badge className={dish.direct_active ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}>
                        Personal
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-4 text-right">
                    <Button variant="ghost" size="icon" onClick={() => openEditModal(dish)}>
                      <PencilLine className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {dishModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={closeDishModal}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[90vh] flex flex-col animate-in fade-in zoom-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b bg-linear-to-r from-emerald-50 to-white shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
                    {editingDish ? 'Edit Dish' : 'Create New Dish'}
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {editingDish ? 'Update recipe and channel settings.' : 'Define recipe and pricing.'}
                  </p>
                </div>
                <button onClick={closeDishModal} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                  <XCircle className="w-5 h-5 text-gray-400" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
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
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            fetchAvailableDishes()
                            setShowComboModal(true)
                          }}
                          className="text-sky-600 border-sky-200 hover:bg-sky-50"
                        >
                          <Plus className="w-4 h-4 mr-1" /> Combo from Dishes
                        </Button>
                        <Button onClick={addIngredient} size="sm">
                          <Plus className="w-4 h-4" /> Add Item
                        </Button>
                      </div>
                    </CardHeader>

                    <CardContent className="overflow-hidden">
                      <div className="max-h-100 overflow-y-auto overflow-x-hidden">
                        <Table className="min-w-150">
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-[45%]">Product</TableHead>
                              <TableHead className="w-[20%]">Qty</TableHead>
                              <TableHead className="w-[20%]">Cost</TableHead>
                              <TableHead className="w-[15%]"></TableHead>
                            </TableRow>
                          </TableHeader>

                          <TableBody className={`relative transition-all duration-200 ${activeDropdown !== null ? 'pb-50' : 'pb-0'}`}>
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
                                        <div className="absolute z-100 w-full bg-popover border rounded-md shadow-lg mt-1 max-h-48 overflow-y-auto">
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
                                        <span className="text-sm text-muted-foreground whitespace-nowrap min-w-8">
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

                <div className="space-y-6">
                  <Card>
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
                          const isActive = channelActive[ch.key]
                          return (
                            <div key={ch.key} className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <Label>{ch.label}</Label>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={isActive}
                                    onClick={() =>
                                      setChannelActive((prev) => ({
                                        ...prev,
                                        [ch.key]: !prev[ch.key],
                                      }))
                                    }
                                    className={`relative inline-flex h-5 w-9 items-center rounded-full border transition ${
                                      isActive
                                        ? 'bg-emerald-500 border-emerald-500'
                                        : 'bg-slate-200 border-slate-200'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                                        isActive ? 'translate-x-4' : 'translate-x-1'
                                      }`}
                                    />
                                  </button>
                                  <span
                                    aria-hidden
                                    className={`inline-block h-3 w-7 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-red-500'}`}
                                  />
                                </div>
                              </div>

                              {prices[ch.key] && (
                                <span className={`text-xs font-medium ${profit >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                                  {profit >= 0 ? '+' : ''}₹ {profit.toFixed(2)} margin
                                </span>
                              )}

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
            </div>

            <div className="p-6 border-t bg-gray-50 flex justify-end gap-3 shrink-0">
              <Button variant="outline" onClick={closeDishModal} disabled={savingDish}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={savingDish} className="gap-2">
                {savingDish ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {editingDish ? 'Update Dish' : 'Save Dish'}
              </Button>
            </div>
          </div>
        </div>
      )}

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
            <div className="p-6 border-b bg-linear-to-r from-emerald-50 to-white shrink-0">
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
            <div className="p-6 border-t bg-gray-50 flex justify-end gap-3 shrink-0">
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

      {showComboModal && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowComboModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col animate-in fade-in zoom-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b bg-linear-to-r from-sky-50 to-white shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Build Combo From Dishes</h2>
                  <p className="text-sm text-gray-500 mt-1">
                    Select multiple dishes, set quantity for each, and we will sum matching ingredients automatically.
                  </p>
                </div>
                <button
                  onClick={() => setShowComboModal(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <XCircle className="w-5 h-5 text-gray-400" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              <div className="space-y-3">
                {comboSelections.map((row, idx) => (
                  <div key={`${idx}-${row.dish_id}`} className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_120px_auto]">
                    <div className="space-y-1">
                      <Label>Dish {idx + 1}</Label>
                      <select
                        value={row.dish_id}
                        onChange={(e) => {
                          const nextDishId = e.target.value
                          setComboSelections((prev) =>
                            prev.map((item, itemIdx) =>
                              itemIdx === idx ? { ...item, dish_id: nextDishId } : item
                            )
                          )
                        }}
                        className="w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500"
                      >
                        <option value="">Select a dish...</option>
                        {availableDishes.map((dish) => (
                          <option key={dish.dish_id} value={dish.dish_id}>
                            {dish.dish_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label>Qty</Label>
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={row.quantity}
                        onChange={(e) => {
                          const nextQty = e.target.value
                          setComboSelections((prev) =>
                            prev.map((item, itemIdx) =>
                              itemIdx === idx ? { ...item, quantity: nextQty } : item
                            )
                          )
                        }}
                        onKeyDown={(e) => {
                          if (e.key === '-' || e.key === 'e') e.preventDefault()
                        }}
                      />
                    </div>

                    <div className="flex items-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setComboSelections((prev) =>
                            prev.length === 1 ? prev : prev.filter((_, itemIdx) => itemIdx !== idx)
                          )
                        }}
                        disabled={comboSelections.length === 1}
                        className="border-rose-200 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setComboSelections((prev) => [...prev, { dish_id: '', quantity: '1' }])}
                  className="text-sky-600 border-sky-200 hover:bg-sky-50"
                >
                  <Plus className="w-4 h-4 mr-1" /> Add Dish
                </Button>
                <Button
                  size="sm"
                  onClick={loadComboPreview}
                  disabled={comboPreviewLoading}
                  className="bg-sky-600 hover:bg-sky-700"
                >
                  {comboPreviewLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Copy className="w-4 h-4 mr-2" />}
                  Build Preview
                </Button>
              </div>

              <div className="space-y-2 p-3 bg-gray-50 rounded-lg">
                <Label>Apply Mode</Label>
                <div className="flex gap-4 flex-wrap">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="comboCopyMode"
                      value="replace"
                      checked={copyMode === 'replace'}
                      onChange={() => setCopyMode('replace')}
                      className="text-sky-600 focus:ring-sky-500"
                    />
                    <span className="text-sm">Replace all current ingredients</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="comboCopyMode"
                      value="merge"
                      checked={copyMode === 'merge'}
                      onChange={() => setCopyMode('merge')}
                      className="text-sky-600 focus:ring-sky-500"
                    />
                    <span className="text-sm">Add and sum with existing ingredients</span>
                  </label>
                </div>
              </div>

              {comboPreviewIngredients.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-sky-50 rounded-lg border border-sky-100">
                    <span className="text-sm text-sky-800">
                      Preview total: <span className="font-bold">₹{comboPreviewIngredients.reduce((sum, item) => sum + item.ingredient_total, 0).toFixed(2)}</span>
                    </span>
                    <span className="text-xs text-sky-600">Duplicate products are summed</span>
                  </div>

                  <div className="border rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[40%]">Ingredient</TableHead>
                          <TableHead className="w-[20%]">Unit</TableHead>
                          <TableHead className="w-[20%]">Qty</TableHead>
                          <TableHead className="w-[20%] text-right">Total Cost</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {comboPreviewIngredients.map((ing) => (
                          <TableRow key={ing.product_id}>
                            <TableCell className="font-medium text-sm">{ing.product_name}</TableCell>
                            <TableCell className="text-sm text-gray-500">{ing.unit}</TableCell>
                            <TableCell className="text-sm font-mono">{ing.quantity_required}</TableCell>
                            <TableCell className="text-right font-mono text-sm text-gray-700">
                              ₹{ing.ingredient_total.toFixed(2)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t bg-gray-50 flex justify-end gap-3 shrink-0">
              <Button
                variant="outline"
                onClick={() => {
                  
                  setShowComboModal(false)
                  setComboSelections([{ dish_id: '', quantity: '1' }])
                  setComboPreviewIngredients([])
                }}
                disabled={comboIsApplying}
              >
                Cancel
              </Button>
              {comboPreviewIngredients.length > 0 && (
                <Button
                  onClick={applyComboPreviewedIngredients}
                  disabled={comboPreviewLoading || comboIsApplying}
                  className="bg-sky-600 hover:bg-sky-700"
                >
                  {comboIsApplying ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Copy className="w-4 h-4 mr-2" />}
                  Apply Combo Ingredients
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}