'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toast } from 'sonner'
import {
  Info,
  Loader2,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  XCircle,
} from 'lucide-react'

type OrderChannel = 'zomato' | 'swiggy' | 'direct' | 'website'

type MenuDish = {
  dish_id: string
  dish_name: string
  selling_price: number | null
  cost: number
}

type CartItem = {
  dish_id: string
  dish_name: string
  selling_price_snapshot: number
  cost_snapshot?: number
  quantity: number
}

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

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0)

const isValidPhoneNumber = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return false
  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15
}

const digitsOnly = (value: string) => value.replace(/\D/g, '')

export default function PosPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [channel, setChannel] = useState<OrderChannel>('direct')
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState<MenuDish[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [cart, setCart] = useState<CartItem[]>([])
  const [discount, setDiscount] = useState('')
  const [additionalCharges, setAdditionalCharges] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [remarks, setRemarks] = useState('')
  const [touched, setTouched] = useState({
    customerPhone: false,
    orderDate: false,
  })

  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const [breakdownLoading, setBreakdownLoading] = useState(false)
  const [breakdown, setBreakdown] = useState<DishBreakdown | null>(null)

  // Draft persistence: localStorage keyed by tenant + channel. Mirrors to Supabase when table exists.
  useEffect(() => {
    if (!tenantId) return
    const key = `pos-draft:${tenantId}:${channel}`
    try {
      const raw = sessionStorage.getItem(key)
      if (raw) {
        const parsed = JSON.parse(raw)
        setCart(parsed.cart || [])
        setDiscount(parsed.discount || '')
        setAdditionalCharges(parsed.additionalCharges || '')
        setOrderDate(parsed.orderDate || new Date().toISOString().slice(0, 10))
        setCustomerName(parsed.customerName || '')
        setCustomerPhone(parsed.customerPhone || '')
        setRemarks(parsed.remarks || '')
      }
    } catch (e) {
      // ignore
    }

    // Attempt to hydrate from server draft (optional). Ignore errors.
    ;(async () => {
      try {
        const { data, error } = await supabase
          .from('pos_drafts')
          .select('payload')
          .eq('tenant_id', tenantId)
          .eq('channel', channel)
          .limit(1)
        if (!error && data && data.length > 0) {
          const payload = data[0].payload
          if (payload) {
            setCart(payload.cart || [])
            setDiscount(payload.discount || '')
            setAdditionalCharges(payload.additionalCharges || '')
            setOrderDate(payload.orderDate || new Date().toISOString().slice(0, 10))
            setCustomerName(payload.customerName || '')
            setCustomerPhone(payload.customerPhone || '')
            setRemarks(payload.remarks || '')
          }
        }
      } catch (e) {
        // noop
      }
    })()
  }, [tenantId, channel])

  useEffect(() => {
    if (!tenantId) return
    const key = `pos-draft:${tenantId}:${channel}`
    const payload = {
      cart,
      discount,
      additionalCharges,
      orderDate,
      customerName,
      customerPhone,
      remarks,
    }
    try {
      sessionStorage.setItem(key, JSON.stringify(payload))
    } catch (e) {
      // ignore
    }

    // Mirror to server if table exists. Fail silently.
    ;(async () => {
      try {
        await supabase.from('pos_drafts').upsert({
          tenant_id: tenantId,
          channel,
          payload,
        })
      } catch (e) {
        // ignore
      }
    })()
  }, [tenantId, channel, cart, discount, additionalCharges, orderDate, customerName, customerPhone, remarks])

  const fetchMenu = async () => {
    if (!tenantId) return
    setIsLoading(true)
    const { data, error } = await supabase.rpc('get_pos_menu', {
      p_tenant_id: tenantId,
      p_channel: channel,
    })

    if (error) {
      toast.error(error.message)
      setMenu([])
      setIsLoading(false)
      return
    }

    const parsed =
      data?.map((d: MenuDish) => ({
        ...d,
        selling_price: d.selling_price === null ? null : Number(d.selling_price) || 0,
        cost: Number(d.cost) || 0,
      })) || []

    setMenu(parsed)
    setIsLoading(false)
  }

  useEffect(() => {
    fetchMenu()
  }, [tenantId, channel])

  useEffect(() => {
    setCart([])
    setDiscount('')
    setAdditionalCharges('')
  }, [channel])

  const filteredMenu = useMemo(() => {
    if (!query.trim()) return menu
    const q = query.toLowerCase()
    return menu.filter((d) => d.dish_name.toLowerCase().includes(q))
  }, [menu, query])

  const addToCart = (dish: MenuDish) => {
    if (dish.selling_price === null) {
      toast.error('Price not set for this channel')
      return
    }

    const price = dish.selling_price

    setCart((prev) => {
      const existing = prev.find((i) => i.dish_id === dish.dish_id)
      if (existing) {
        return prev.map((i) =>
          i.dish_id === dish.dish_id
            ? { ...i, quantity: i.quantity + 1 }
            : i
        )
      }
      return [
        ...prev,
        {
          dish_id: dish.dish_id,
          dish_name: dish.dish_name,
          selling_price_snapshot: price,
          cost_snapshot: dish.cost,
          quantity: 1,
        },
      ]
    })
  }

  const updateQty = (dishId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.dish_id !== dishId))
      return
    }
    setCart((prev) =>
      prev.map((i) => (i.dish_id === dishId ? { ...i, quantity: nextQty } : i))
    )
  }

  const removeFromCart = (dishId: string) => {
    setCart((prev) => prev.filter((i) => i.dish_id !== dishId))
  }

  const grossAmount = useMemo(
    () => cart.reduce((sum, i) => sum + i.selling_price_snapshot * i.quantity, 0),
    [cart]
  )

  const menuCostByDishId = useMemo(
    () => new Map(menu.map((dish) => [dish.dish_id, dish.cost])),
    [menu]
  )

  const totalOrderCost = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + (item.cost_snapshot ?? menuCostByDishId.get(item.dish_id) ?? 0) * item.quantity,
        0
      ),
    [cart, menuCostByDishId]
  )

  const discountValue = Number(discount) || 0
  const additionalChargesValue = Number(additionalCharges) || 0
  const netAmount = grossAmount - discountValue + additionalChargesValue

  const openBreakdown = async (dish: MenuDish) => {
    setBreakdownOpen(true)
    setBreakdownLoading(true)
    setBreakdown(null)

    try {
      const { data, error } = await supabase.rpc('get_dish_breakdown', {
        p_dish_id: dish.dish_id,
      })
      if (error) throw error

      const ingredients =
        data?.map((item: IngredientDetail) => ({
          ...item,
          quantity_required: Number(item.quantity_required) || 0,
          unit_price: Number(item.unit_price) || 0,
          total_cost: Number(item.total_cost) || 0,
        })) || []

      const totalCost = ingredients.reduce((sum: number, item: IngredientDetail) => sum + item.total_cost, 0)

      setBreakdown({
        dish_id: dish.dish_id,
        dish_name: dish.dish_name,
        ingredients,
        total_cost: totalCost,
      })
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load breakdown')
      setBreakdown(null)
    } finally {
      setBreakdownLoading(false)
    }
  }

  const handleSaveOrder = async () => {
    if (!tenantId) return toast.error('Select kitchen first')
    if (cart.length === 0) return toast.error('Add at least one dish')
    setTouched({ customerPhone: true, orderDate: true })
    if (!orderDate) return toast.error('Select a date')
    if (customerPhone.trim() && !isValidPhoneNumber(customerPhone)) {
      return toast.error('Enter a valid customer phone number')
    }

    setIsSaving(true)
    try {
      const { error } = await supabase.rpc('create_order', {
        p_tenant_id: tenantId,
        p_channel: channel,
        p_items: cart.map((i) => ({
          dish_id: i.dish_id,
          quantity: i.quantity,
          selling_price_snapshot: i.selling_price_snapshot,
        })),
        p_platform_fee: discountValue,
        p_additional_charges: additionalChargesValue,
        p_order_date: orderDate,
        p_customer_name: customerName.trim() || null,
        p_customer_phone: customerPhone.trim() || null,
        p_remarks: remarks.trim() || null,
      })

      if (error) throw error

      toast.success('Order saved')
      setCart([])
      setDiscount('')
      setAdditionalCharges('')
      setCheckoutOpen(false)
      setOrderDate(new Date().toISOString().slice(0, 10))
      setCustomerName('')
      setCustomerPhone('')
      setRemarks('')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save order')
    } finally {
      setIsSaving(false)
    }
  }

  const openCheckout = () => {
    if (cart.length === 0) {
      toast.error('Add at least one dish')
      return
    }
    setCheckoutOpen(true)
  }

  return (
    <div className="w-full p-6">
      <div className="mb-6 rounded-2xl border border-amber-100 bg-amber-50/70 shadow-sm">
        <div className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-700">POS</p>
            <h1 className="text-2xl font-semibold text-slate-900">Point of Sale</h1>
          </div>
          <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
            <select
              className="w-full rounded-md border px-3 py-2 text-sm bg-white md:w-48"
              value={channel}
              onChange={(e) => setChannel(e.target.value as OrderChannel)}
            >
              <option value="zomato">Zomato</option>
              <option value="swiggy">Swiggy</option>
              <option value="direct">Direct</option>
              <option value="website">Website</option>
            </select>
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dish..."
              className="md:w-64"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-white/95 backdrop-blur">
                <TableRow>
                  <TableHead>Dish</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  [...Array(6)].map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell><div className="h-3 w-32 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                      <TableCell><div className="ml-auto h-7 w-20 animate-pulse rounded bg-slate-200" /></TableCell>
                    </TableRow>
                  ))
                ) : filteredMenu.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="p-10 text-center text-slate-500">
                      No dishes found for this channel.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredMenu.map((dish) => (
                    <TableRow key={dish.dish_id} className="border-b hover:bg-slate-50/50 transition-colors">
                      <TableCell className="font-medium text-slate-900">{dish.dish_name}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-600">{money(dish.cost)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {dish.selling_price === null ? (
                          <span className="text-xs text-slate-400">Not set</span>
                        ) : (
                          money(dish.selling_price)
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" onClick={() => openBreakdown(dish)} title="View ingredients">
                            <Info size={16} />
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => addToCart(dish)}
                            disabled={dish.selling_price === null}
                          >
                            Add
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5" /> Cart
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setCart([])} disabled={cart.length === 0}>
                Clear
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {cart.length === 0 ? (
                <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">
                  Add dishes to start an order.
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.map((item) => (
                    <div key={item.dish_id} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{item.dish_name}</p>
                        <p className="text-xs text-slate-500">{money(item.selling_price_snapshot)} each</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                        >
                          <Minus size={14} />
                        </Button>
                        <Input
                          className="w-14 text-center"
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => updateQty(item.dish_id, Number(e.target.value) || 1)}
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                        >
                          <Plus size={14} />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => removeFromCart(item.dish_id)}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3 border-t pt-4">
                 <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>Total Cost</span>
                  <span className="font-medium text-slate-900">{money(totalOrderCost)}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>Total Amount</span>
                  <span className="font-medium text-slate-900">{money(grossAmount)}</span>
                </div>
               
                <div className="space-y-2">
                  <label className="text-xs text-slate-500">Discount (optional)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-500">Additional charges (optional)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={additionalCharges}
                    onChange={(e) => setAdditionalCharges(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="flex items-center justify-between text-base">
                  <span className="font-semibold text-slate-900">Net</span>
                  <span className="font-semibold text-emerald-600">{money(netAmount)}</span>
                </div>
              </div>

              <Button
                className="w-full"
                onClick={openCheckout}
                disabled={cart.length === 0}
              >
                New Sale / Bill
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {checkoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => setCheckoutOpen(false)}
        >
          <Card
            className="w-full max-w-3xl flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <CardHeader className="border-b bg-linear-to-r from-slate-50 to-white">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl">New Sale / Bill</CardTitle>
                  <p className="text-sm text-slate-500 mt-1">Capture customer details and remarks.</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setCheckoutOpen(false)}>
                  <XCircle className="w-5 h-5 text-slate-500" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-5">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <label className="text-xs text-slate-500">Customer name (optional)</label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Akash Sharma"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-500">Phone number (optional)</label>
                  <Input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(digitsOnly(e.target.value))}
                    onBlur={() => setTouched((prev) => ({ ...prev, customerPhone: true }))}
                    placeholder="e.g. 9876543210"
                    type="tel"
                    inputMode="tel"
                    pattern="[0-9]*"
                    className={`${touched.customerPhone && customerPhone.trim() && !isValidPhoneNumber(customerPhone) ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                  />
                  {touched.customerPhone && customerPhone.trim() && isValidPhoneNumber(customerPhone) && (
                    <p className="text-xs text-emerald-600">Valid phone number</p>
                  )}
                  {touched.customerPhone && customerPhone.trim() && !isValidPhoneNumber(customerPhone) && (
                    <p className="text-xs text-destructive">Enter a valid phone number</p>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-500">Date</label>
                  <Input
                    value={orderDate}
                    onChange={(e) => {
                      setOrderDate(e.target.value)
                      setTouched((prev) => ({ ...prev, orderDate: true }))
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, orderDate: true }))}
                    type="date"
                    className={`${touched.orderDate && !orderDate ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                  />
                  {touched.orderDate && !orderDate && (
                    <p className="text-xs text-destructive">Date is required</p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-slate-500">Remarks</label>
                <textarea
                  className="min-h-22.5 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                  placeholder="Add any notes for this bill"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
            </CardContent>

            <div className="flex items-center justify-between border-t px-6 py-4">
              <div>
                <p className="text-xs text-slate-500">Total</p>
                <p className="text-lg font-semibold text-slate-900">{money(netAmount)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => setCheckoutOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSaveOrder} disabled={isSaving || !orderDate}>
                  {isSaving ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Saving
                    </span>
                  ) : (
                    'Record Sale'
                  )}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {breakdownOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => setBreakdownOpen(false)}
        >
          <Card
            className="w-full max-w-3xl max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <CardHeader className="border-b bg-linear-to-r from-slate-50 to-white">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl">Ingredient Breakdown</CardTitle>
                  <p className="text-sm text-slate-500 mt-1">{breakdown?.dish_name || 'Loading...'}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setBreakdownOpen(false)}>
                  <XCircle className="w-5 h-5 text-slate-500" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-auto p-0">
              {breakdownLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                </div>
              ) : !breakdown || breakdown.ingredients.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <p className="font-medium">No ingredient data found</p>
                </div>
              ) : (
                <div>
                  <Table>
                    <TableHeader className="sticky top-0 bg-white/95 backdrop-blur z-10">
                      <TableRow>
                        <TableHead>Ingredient</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Unit Price</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {breakdown.ingredients.map((item) => (
                        <TableRow key={item.product_name} className="hover:bg-slate-50/50">
                          <TableCell className="font-medium text-slate-900">{item.product_name}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.quantity_required} {item.unit}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-slate-600">
                            {money(item.unit_price)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-semibold text-emerald-700">
                            {money(item.total_cost)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <div className="flex items-center justify-end border-t px-6 py-4 text-sm">
                    <span className="text-slate-500 mr-3">Total Cost</span>
                    <span className="font-semibold text-slate-900">{money(breakdown.total_cost)}</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}