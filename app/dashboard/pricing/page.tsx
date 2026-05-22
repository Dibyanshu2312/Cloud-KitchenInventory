'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { Info, XCircle, Package, Loader2 } from 'lucide-react'

type Dish = {
  dish_id: string
  dish_name: string
  cost: number
  zomato: number | null
  swiggy: number | null
  direct: number | null
}

type Channel = 'zomato' | 'swiggy' | 'direct'

type ValidationMap = Record<string, Partial<Record<Channel, string | null>>>

// 🔥 NEW: Breakdown types
type IngredientDetail = {
  product_name: string
  quantity_required: number
  unit: string
  unit_price: number
  total_cost: number
}

type DishBreakdown = {
  dish_id: string
  dish_name: string
  ingredients: IngredientDetail[]
  total_cost: number
}

const money = (value: number | null) =>
  value === null
    ? '-'
    : new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
      }).format(value)

const validate = (price: number | null, cost: number) => {
  if (price === null) return null
  if (Number.isNaN(price) || price < 0) return 'Enter a valid number'
  if (price < cost) return 'Below cost'
  return null
}

export default function PricingPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [data, setData] = useState<Dish[]>([])
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [originalRow, setOriginalRow] = useState<Dish | null>(null)
  const [loading, setLoading] = useState(false)
  const [rowSaving, setRowSaving] = useState<Record<string, boolean>>({})
  const [dirtyMap, setDirtyMap] = useState<Record<string, boolean>>({})
  const [validationMap, setValidationMap] = useState<ValidationMap>({})
  const [query, setQuery] = useState('')
  const [initialLoading, setInitialLoading] = useState(true)

  // 🔥 Breakdown state
  const [breakdown, setBreakdown] = useState<DishBreakdown | null>(null)
  const [isBreakdownLoading, setIsBreakdownLoading] = useState(false)

  const fetchData = async () => {
    setInitialLoading(true)
    const { data, error } = await supabase.rpc('get_dishes', {
      p_tenant_id: tenantId,
    })

    if (error) {
      toast.error(error.message)
      setInitialLoading(false)
      return
    }

    const normalized = (data || []).map((row: Dish) => ({
      ...row,
      cost: Number(row.cost) || 0,
      zomato: row.zomato === null ? null : Number(row.zomato) || 0,
      swiggy: row.swiggy === null ? null : Number(row.swiggy) || 0,
      direct: row.direct === null ? null : Number(row.direct) || 0,
    }))

    setData(normalized)
    setInitialLoading(false)
  }

  useEffect(() => {
    if (tenantId) fetchData()
  }, [tenantId])

  // 🔥 Close modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBreakdown(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const filtered = useMemo(() => {
    if (!query.trim()) return data
    const q = query.toLowerCase()
    return data.filter((d) => d.dish_name.toLowerCase().includes(q))
  }, [data, query])

  const updatePrice = (i: number, field: Channel, value: string) => {
    const updated = [...data]
    const nextValue = value === '' ? null : Number(value)

    updated[i][field] = nextValue
    setData(updated)

    const dishId = updated[i].dish_id
    setDirtyMap((prev) => ({ ...prev, [dishId]: true }))

    const message = validate(nextValue, updated[i].cost)
    setValidationMap((prev) => ({
      ...prev,
      [dishId]: { ...(prev[dishId] || {}), [field]: message },
    }))
  }

  const startEdit = (i: number) => {
    setEditingIndex(i)
    setOriginalRow({ ...data[i] })
  }

  const cancelEdit = () => {
    if (editingIndex !== null && originalRow) {
      const updated = [...data]
      const dishId = updated[editingIndex].dish_id
      updated[editingIndex] = originalRow
      setData(updated)
      setDirtyMap((prev) => {
        const next = { ...prev }
        delete next[dishId]
        return next
      })
      setValidationMap((prev) => {
        const next = { ...prev }
        delete next[dishId]
        return next
      })
    }
    setEditingIndex(null)
  }

  const saveRow = async (row: Dish) => {
    const hasErrors =
      validationMap[row.dish_id] &&
      Object.values(validationMap[row.dish_id] || {}).some((v) => v)

    if (hasErrors) {
      toast.error('Fix validation errors before saving')
      return
    }

    setLoading(true)
    setRowSaving((prev) => ({ ...prev, [row.dish_id]: true }))

    try {
      const mapping: Record<Channel, number | null> = {
        zomato: row.zomato,
        swiggy: row.swiggy,
        direct: row.direct,
      }

      for (const ch of Object.keys(mapping) as Channel[]) {
        const price = mapping[ch]
        if (price !== null && price !== undefined) {
          const { error } = await supabase.rpc('upsert_price', {
            p_dish_id: row.dish_id,
            p_channel: ch,
            p_selling_price: price,
          })
          if (error) throw error
        }
      }

      toast.success('Saved')
      setEditingIndex(null)
      setDirtyMap((prev) => {
        const next = { ...prev }
        delete next[row.dish_id]
        return next
      })
      setValidationMap((prev) => {
        const next = { ...prev }
        delete next[row.dish_id]
        return next
      })
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setLoading(false)
      setRowSaving((prev) => ({ ...prev, [row.dish_id]: false }))
    }
  }

  // 🔥 Fetch breakdown data
  const fetchBreakdown = async (dishId: string, dishName: string) => {
    setIsBreakdownLoading(true)
    try {
      const { data, error } = await supabase.rpc('get_dish_breakdown', {
        p_dish_id: dishId,
      })
      if (error) throw error

      setBreakdown({
        dish_id: dishId,
        dish_name: dishName,
        ingredients: data || [],
        total_cost: data?.reduce((sum: number, ing: IngredientDetail) => sum + ing.total_cost, 0) || 0,
      })
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load breakdown')
    } finally {
      setIsBreakdownLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl p-6 relative">
      {/* HEADER */}
      <div className="mb-6 rounded-2xl border border-amber-100 bg-amber-50/70 shadow-sm">
        <div className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-700">Pricing</p>
            <h1 className="text-2xl font-semibold text-slate-900">Channel Pricing</h1>
          </div>
          <div className="flex w-full gap-2 md:w-auto">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dish..."
              className="md:w-64"
            />
            <Button variant="outline">Sort</Button>
          </div>
        </div>
      </div>

      {/* TABLE */}
      <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 border-b bg-white/95 backdrop-blur">
            <tr className="text-left">
              <th className="p-3 text-slate-500">Dish</th>
              <th className="p-3 text-right text-slate-500">Cost</th>
              <th className="p-3 text-center text-slate-500">Zomato</th>
              <th className="p-3 text-center text-slate-500">Swiggy</th>
              <th className="p-3 text-center text-slate-500">Personal</th>
              <th className="p-3 text-center text-slate-500">Edit</th>
            </tr>
          </thead>

          <tbody>
            {initialLoading ? (
              [...Array(6)].map((_, idx) => (
                <tr key={idx} className="border-b">
                  <td className="p-3"><div className="h-3 w-32 animate-pulse rounded bg-slate-200" /></td>
                  <td className="p-3"><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></td>
                  <td className="p-3"><div className="mx-auto h-3 w-20 animate-pulse rounded bg-slate-200" /></td>
                  <td className="p-3"><div className="mx-auto h-3 w-20 animate-pulse rounded bg-slate-200" /></td>
                  <td className="p-3"><div className="mx-auto h-3 w-20 animate-pulse rounded bg-slate-200" /></td>
                  <td className="p-3"><div className="mx-auto h-7 w-20 animate-pulse rounded bg-slate-200" /></td>
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-slate-500">
                  No dishes match your search.
                </td>
              </tr>
            ) : (
              filtered.map((d, i) => {
                const isEditing = editingIndex === i
                const isDirty = !!dirtyMap[d.dish_id]
                const isSaving = !!rowSaving[d.dish_id]

                return (
                  <tr
                    key={d.dish_id}
                    className={`border-b transition ${isEditing ? 'bg-amber-50/60' : ''}`}
                  >
                    <td className="p-3 font-medium text-slate-900">
                      {d.dish_name}
                      {isDirty && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-700">
                          Edited
                        </span>
                      )}
                    </td>

                    {/* 🔥 MODIFIED: Cost cell with breakdown button */}
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="font-medium text-slate-700 tabular-nums">
                          {money(d.cost)}
                        </span>
                        <button
                          onClick={() => fetchBreakdown(d.dish_id, d.dish_name)}
                          className="p-1 hover:bg-slate-100 rounded-md transition-colors group"
                          title="View cost breakdown"
                        >
                          <Info className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
                        </button>
                      </div>
                    </td>

                    {(['zomato', 'swiggy', 'direct'] as Channel[]).map((ch) => {
                      const message = validationMap[d.dish_id]?.[ch] || null
                      return (
                        <td key={ch} className="p-3 text-center">
                          {isEditing ? (
                            <div className="flex flex-col items-center gap-1">
                              <Input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="0.01"
                                autoFocus={ch === 'zomato'}
                                value={d[ch] ?? ''}
                                onChange={(e) => updatePrice(i, ch, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') saveRow(d)
                                  if (e.key === 'Escape') cancelEdit()
                                }}
                                className={`w-28 text-right tabular-nums ${
                                  message ? 'border-amber-400 focus-visible:ring-amber-400' : ''
                                }`}
                              />
                              {message && (
                                <span className="text-[10px] text-amber-700">{message}</span>
                              )}
                            </div>
                          ) : (
                            <span className="tabular-nums text-slate-700">{money(d[ch])}</span>
                          )}
                        </td>
                      )
                    })}

                    <td className="p-3 text-center">
                      {isEditing ? (
                        <div className="flex items-center justify-center gap-2">
                          <Button size="sm" onClick={() => saveRow(d)} disabled={loading || isSaving}>
                            {isSaving ? 'Saving...' : 'Save'}
                          </Button>
                          <Button size="sm" variant="outline" onClick={cancelEdit}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button size="sm" onClick={() => startEdit(i)}>Edit</Button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 🔥 COST BREAKDOWN MODAL */}
      {breakdown && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setBreakdown(null)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[85vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-6 border-b bg-gradient-to-r from-slate-50 to-white flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">{breakdown.dish_name}</h2>
                <p className="text-sm text-slate-500 mt-1">Ingredient Cost Breakdown</p>
              </div>
              <button
                onClick={() => setBreakdown(null)}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                aria-label="Close modal"
              >
                <XCircle className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1">
              {isBreakdownLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                </div>
              ) : breakdown.ingredients.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p>No ingredients added to this dish yet.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {breakdown.ingredients.map((ing, idx) => {
                    const percentage = breakdown.total_cost > 0 
                      ? (ing.total_cost / breakdown.total_cost) * 100 
                      : 0

                    return (
                      <div 
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-100 hover:border-slate-200 transition-colors"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex-1">
                            <p className="font-medium text-slate-900">{ing.product_name}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {ing.quantity_required} {ing.unit} × {money(ing.unit_price)}/{ing.unit}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-slate-900 font-mono">{money(ing.total_cost)}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{percentage.toFixed(1)}% of cost</p>
                          </div>
                        </div>
                        
                        {/* Progress bar */}
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-emerald-500 rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            {breakdown.ingredients.length > 0 && (
              <div className="p-6 border-t bg-gradient-to-r from-slate-50 to-white">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Total Cost</span>
                  <span className="text-2xl font-bold text-slate-900 font-mono">
                    {money(breakdown.total_cost)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}