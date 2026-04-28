'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Plus, Trash2, Save, Calculator, Utensils } from 'lucide-react'
import { toast } from 'sonner'

// ================= TYPES =================
type Product = {
  id: string
  name: string
  unit: string
  purchase_price: number
}

type ChannelKey = 'zomato' | 'swiggy' | 'direct'

export default function DishesPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [products, setProducts] = useState<Product[]>([])
  const [dishName, setDishName] = useState('')
  const [ingredients, setIngredients] = useState<any[]>([])

  // 🔥 FIXED STATE (direct instead of personal)
  const [prices, setPrices] = useState<Record<ChannelKey, string>>({
    zomato: '',
    swiggy: '',
    direct: '',
  })

  // ================= FETCH PRODUCTS =================
  useEffect(() => {
    if (!tenantId) return

    const fetch = async () => {
      const { data } = await supabase
        .from('products')
        .select('id,name,unit,purchase_price')
        .eq('tenant_id', tenantId)

      setProducts(data || [])
    }

    fetch()
  }, [tenantId])

  // ================= INGREDIENTS =================
  const addIngredient = () => {
    setIngredients([
      ...ingredients,
      { product_id: '', qty: '', price: 0, unit: '' },
    ])
  }

  const selectProduct = (i: number, productId: string) => {
    const product = products.find((p) => p.id === productId)

    const updated = [...ingredients]
    updated[i].product_id = productId
    updated[i].price = product?.purchase_price || 0
    updated[i].unit = product?.unit || ''

    setIngredients(updated)
  }

  const updateIngredient = (i: number, field: string, value: any) => {
    const updated = [...ingredients]
    updated[i][field] = value
    setIngredients(updated)
  }

  const removeIngredient = (i: number) => {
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
      // 1. create dish
      const { data: dish, error } = await supabase.rpc('create_dish', {
        p_tenant_id: tenantId,
        p_name: dishName,
      })

      if (error) throw error

      const dishId = dish?.[0]?.id

      // 2. ingredients
      for (const ing of ingredients) {
        if (!ing.product_id || !ing.qty) continue

        await supabase.rpc('upsert_recipe', {
          p_dish_id: dishId,
          p_product_id: ing.product_id,
          p_quantity_required: Number(ing.qty),
        })
      }

      // 3. prices (🔥 FIXED CHANNELS)
      for (const channel of ['zomato', 'swiggy', 'direct'] as ChannelKey[]) {
        const price = prices[channel]

        if (price) {
          await supabase.rpc('upsert_price', {
            p_dish_id: dishId,
            p_channel: channel, // 🔥 correct enum
            p_selling_price: Number(price),
          })
        }
      }

      toast.success('Dish created successfully')

      // reset
      setDishName('')
      setIngredients([])
      setPrices({
        zomato: '',
        swiggy: '',
        direct: '',
      })
    } catch (error: any) {
      toast.error(error.message || 'Failed to save dish')
    }
  }

  // ================= UI CHANNEL MAP =================
  const channelMap = [
    { key: 'zomato', label: 'Zomato' },
    { key: 'swiggy', label: 'Swiggy' },
    { key: 'direct', label: 'Personal' }, // 🔥 UI only
  ] as { key: ChannelKey; label: string }[]

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-8 space-y-8">

      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Create New Dish</h1>
          <p className="text-muted-foreground">
            Define recipe and pricing
          </p>
        </div>

        <Button onClick={handleSave} className="gap-2">
          <Save className="w-4 h-4" /> Save Dish
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* LEFT */}
        <div className="lg:col-span-2 space-y-6">

          {/* NAME */}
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

          {/* INGREDIENTS */}
          <Card>
            <CardHeader className="flex justify-between">
              <CardTitle>Ingredients</CardTitle>
              <Button onClick={addIngredient} size="sm">
                <Plus className="w-4 h-4" />
              </Button>
            </CardHeader>

            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Qty</TableHead>
                    <TableHead>Cost</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {ingredients.map((ing, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <select
                          value={ing.product_id}
                          onChange={(e) =>
                            selectProduct(i, e.target.value)
                          }
                          className="w-full border p-2"
                        >
                          <option value="">Select</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </TableCell>

                      <TableCell>
                        <Input
                          value={ing.qty}
                          onChange={(e) =>
                            updateIngredient(i, 'qty', e.target.value)
                          }
                        />
                      </TableCell>

                      <TableCell>
                        ₹ {(Number(ing.qty) * Number(ing.price)).toFixed(2)}
                      </TableCell>

                      <TableCell>
                        <Button
                          variant="ghost"
                          onClick={() => removeIngredient(i)}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT */}
        <div className="space-y-6">

          <Card>
            <CardHeader>
              <CardTitle>Pricing</CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">

              <p className="font-bold">
                Cost: ₹ {cost.toFixed(2)}
              </p>

              {channelMap.map((ch) => {
                const profit =
                  Number(prices[ch.key] || 0) - cost

                return (
                  <div key={ch.key}>
                    <Label>{ch.label}</Label>

                    <Input
                      value={prices[ch.key]}
                      onChange={(e) =>
                        setPrices({
                          ...prices,
                          [ch.key]: e.target.value,
                        })
                      }
                    />

                    <p
                      className={
                        profit >= 0
                          ? 'text-green-500'
                          : 'text-red-500'
                      }
                    >
                      ₹ {profit.toFixed(2)}
                    </p>
                  </div>
                )
              })}

            </CardContent>
          </Card>

        </div>

      </div>
    </div>
  )
}