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
import { Info, Loader2, Package, Receipt, XCircle } from 'lucide-react'

type Order = {
  id: string
  channel: 'zomato' | 'swiggy' | 'direct' | 'website'
  gross_amount: number
  platform_fee: number
  additional_charges: number
  net_amount: number
  status: 'completed' | 'pending' | 'refunded'
  created_at: string
  order_date?: string | null
  customer_name?: string | null
  customer_phone?: string | null
  remarks?: string | null
}

type OrderItemApi = {
  order_item_id?: string
  id?: string
  dish_id: string
  dish_name: string
  quantity: number
  selling_price_snapshot: number
  purchase_cost_snapshot: number
}

type OrderItem = {
  order_item_id: string
  dish_id: string
  dish_name: string
  quantity: number
  selling_price_snapshot: number
  purchase_cost_snapshot: number
}

type IngredientSnapshot = {
  product_id: string
  product_name: string
  unit: string
  quantity_required: number
  unit_price_snapshot: number
  total_cost_snapshot: number
}

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0)

export default function OrdersPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [orders, setOrders] = useState<Order[]>([])
  const [query, setQuery] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [items, setItems] = useState<OrderItem[]>([])
  const [ingredientMap, setIngredientMap] = useState<Record<string, IngredientSnapshot[]>>({})
  const [detailLoading, setDetailLoading] = useState(false)

  const fetchOrders = async () => {
    if (!tenantId) return
    setIsLoading(true)
    const { data, error } = await supabase.rpc('get_orders', {
      p_tenant_id: tenantId,
    })

    if (error) {
      toast.error(error.message)
      setOrders([])
      setIsLoading(false)
      return
    }

    const parsed =
      data?.map((o: Order) => ({
        ...o,
        gross_amount: Number(o.gross_amount) || 0,
        platform_fee: Number(o.platform_fee) || 0,
        additional_charges: Number(o.additional_charges) || 0,
        net_amount: Number(o.net_amount) || 0,
      })) || []

    setOrders(parsed)
    setIsLoading(false)
  }

  useEffect(() => {
    fetchOrders()
  }, [tenantId])

  const filteredOrders = useMemo(() => {
    if (!query.trim()) return orders
    const q = query.toLowerCase()
    return orders.filter((o) =>
      [
        o.channel,
        o.status,
        o.id,
        o.customer_name ?? '',
        o.customer_phone ?? '',
      ].some((value) => value.toLowerCase().includes(q))
    )
  }, [orders, query])

  const openOrder = async (order: Order) => {
    setSelectedOrder(order)
    setItems([])
    setIngredientMap({})
    setDetailLoading(true)

    try {
      const { data, error } = await supabase.rpc('get_order_items', {
        p_order_id: order.id,
      })
      if (error) throw error

      const parsedItems =
        data?.map((item: OrderItemApi) => {
          const orderItemId = item.order_item_id || item.id || ''
          return {
            order_item_id: orderItemId,
            dish_id: item.dish_id,
            dish_name: item.dish_name,
            quantity: Number(item.quantity) || 0,
            selling_price_snapshot: Number(item.selling_price_snapshot) || 0,
            purchase_cost_snapshot: Number(item.purchase_cost_snapshot) || 0,
          }
        }).filter((item: OrderItem) => item.order_item_id) || []

      setItems(parsedItems)

      const nextMap: Record<string, IngredientSnapshot[]> = {}
      await Promise.all(
        parsedItems.map(async (item: OrderItem) => {
          const { data: ingredients, error: ingError } = await supabase.rpc(
            'get_order_item_ingredients',
            { p_order_item_id: item.order_item_id }
          )

          if (ingError) {
            toast.error(ingError.message)
            return
          }

          nextMap[item.order_item_id] =
            ingredients?.map((ing: IngredientSnapshot) => ({
              ...ing,
              quantity_required: Number(ing.quantity_required) || 0,
              unit_price_snapshot: Number(ing.unit_price_snapshot) || 0,
              total_cost_snapshot: Number(ing.total_cost_snapshot) || 0,
            })) || []
        })
      )

      setIngredientMap(nextMap)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load order')
      setItems([])
      setIngredientMap({})
    } finally {
      setDetailLoading(false)
    }
  }

  const closeOrder = () => {
    setSelectedOrder(null)
    setItems([])
    setIngredientMap({})
  }

  return (
    <div className="mx-auto max-w-7xl p-6">
      <div className="mb-6 rounded-2xl border border-amber-100 bg-amber-50/70 shadow-sm">
        <div className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-700">Orders</p>
            <h1 className="text-2xl font-semibold text-slate-900">Order History</h1>
          </div>
          <div className="flex w-full gap-2 md:w-auto">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by channel, status, or ID"
              className="md:w-72"
            />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-white/95 backdrop-blur">
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Channel</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead className="text-right">Gross</TableHead>
              <TableHead className="text-right">Discount / Charges</TableHead>
              <TableHead className="text-right">Net</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(6)].map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell><div className="h-3 w-24 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell><div className="h-3 w-20 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell><div className="h-3 w-28 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell><div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell><div className="h-3 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                  <TableCell><div className="ml-auto h-7 w-16 animate-pulse rounded bg-slate-200" /></TableCell>
                </TableRow>
              ))
            ) : filteredOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="p-10 text-center text-slate-500">
                  No orders found.
                </TableCell>
              </TableRow>
            ) : (
              filteredOrders.map((order) => (
                <TableRow key={order.id} className="border-b hover:bg-slate-50/50 transition-colors">
                  <TableCell className="text-slate-600">
                    {new Date(order.created_at).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </TableCell>
                  <TableCell className="capitalize">{order.channel}</TableCell>
                  <TableCell>
                    <div className="min-w-0">
                      <p className="truncate text-slate-700">
                        {order.customer_name || 'Walk-in'}
                      </p>
                      {order.customer_phone && (
                        <p className="text-xs text-slate-500">{order.customer_phone}</p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money(order.gross_amount)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(order.platform_fee + order.additional_charges)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium text-emerald-700">
                    {money(order.net_amount)}
                  </TableCell>
                  <TableCell>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                      {order.status}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => openOrder(order)} title="View details">
                      <Info size={16} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={closeOrder}
        >
          <Card
            className="w-full max-w-4xl max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <CardHeader className="border-b bg-linear-to-r from-slate-50 to-white">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl flex items-center gap-2">
                    <Receipt className="h-5 w-5" /> Order Details
                  </CardTitle>
                  <p className="text-sm text-slate-500 mt-1">
                    {selectedOrder.id} • {selectedOrder.channel}
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={closeOrder}>
                  <XCircle className="w-5 h-5 text-slate-500" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="flex-1 overflow-auto p-0">
              <div className="grid gap-3 border-b p-6 text-sm md:grid-cols-4">
                <div>
                  <p className="text-slate-500">Gross</p>
                  <p className="font-semibold text-slate-900">{money(selectedOrder.gross_amount)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Discount</p>
                  <p className="font-semibold text-slate-900">{money(selectedOrder.platform_fee)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Additional Charges</p>
                  <p className="font-semibold text-slate-900">{money(selectedOrder.additional_charges)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Net</p>
                  <p className="font-semibold text-emerald-700">{money(selectedOrder.net_amount)}</p>
                </div>
              </div>

              <div className="grid gap-3 border-b p-6 text-sm md:grid-cols-3">
                <div>
                  <p className="text-slate-500">Customer</p>
                  <p className="font-semibold text-slate-900">
                    {selectedOrder.customer_name || 'Walk-in'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Phone</p>
                  <p className="font-semibold text-slate-900">
                    {selectedOrder.customer_phone || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Remarks</p>
                  <p className="font-semibold text-slate-900">
                    {selectedOrder.remarks || '—'}
                  </p>
                </div>
              </div>

              {detailLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <Package className="w-10 h-10 mb-3 opacity-30" />
                  <p className="font-medium">No items found</p>
                </div>
              ) : (
                <div className="divide-y">
                  {items.map((item) => {
                    const ingredients = ingredientMap[item.order_item_id] || []
                    const lineTotal = item.selling_price_snapshot * item.quantity
                    return (
                      <div key={item.order_item_id} className="p-6">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                          <div>
                            <p className="text-base font-semibold text-slate-900">{item.dish_name}</p>
                            <p className="text-sm text-slate-500">Qty {item.quantity}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-slate-500">
                              {money(item.selling_price_snapshot)} x {item.quantity}
                            </p>
                            <p className="text-lg font-semibold text-slate-900">{money(lineTotal)}</p>
                          </div>
                        </div>

                        <div className="mt-4 overflow-x-auto rounded-xl border bg-white">
                          <Table className="text-xs">
                            <TableHeader className="bg-slate-50 text-slate-500">
                              <TableRow>
                                <TableHead className="px-3 py-2 text-left font-medium">Ingredient</TableHead>
                                <TableHead className="px-3 py-2 text-right font-medium">Qty</TableHead>
                                <TableHead className="px-3 py-2 text-right font-medium">Unit Price</TableHead>
                                <TableHead className="px-3 py-2 text-right font-medium">Total</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {ingredients.length === 0 ? (
                                <TableRow>
                                  <TableCell colSpan={4} className="px-3 py-4 text-center text-slate-400">
                                    No ingredient snapshots
                                  </TableCell>
                                </TableRow>
                              ) : (
                                ingredients.map((ing: IngredientSnapshot) => (
                                  <TableRow key={ing.product_id} className="border-t">
                                    <TableCell className="px-3 py-2 text-slate-700">{ing.product_name}</TableCell>
                                    <TableCell className="px-3 py-2 text-right tabular-nums">
                                      {ing.quantity_required} {ing.unit}
                                    </TableCell>
                                    <TableCell className="px-3 py-2 text-right tabular-nums">
                                      {money(ing.unit_price_snapshot)}
                                    </TableCell>
                                    <TableCell className="px-3 py-2 text-right tabular-nums font-medium text-emerald-700">
                                      {money(ing.total_cost_snapshot)}
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}