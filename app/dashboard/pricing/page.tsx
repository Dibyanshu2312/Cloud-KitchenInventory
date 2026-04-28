'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useTenantStore } from '@/store/tenant'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

// ================= TYPES =================
type Dish = {
  dish_id: string
  dish_name: string
  cost: number
  zomato: number | null
  swiggy: number | null
  direct: number | null
}

type Channel = 'zomato' | 'swiggy' | 'direct'

export default function PricingPage() {
  const tenantId = useTenantStore((s) => s.tenantId)

  const [data, setData] = useState<Dish[]>([])
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [originalRow, setOriginalRow] = useState<Dish | null>(null)
  const [loading, setLoading] = useState(false)

  // ================= FETCH =================
  const fetchData = async () => {
    const { data, error } = await supabase.rpc('get_dishes', {
      p_tenant_id: tenantId,
    })

    if (error) {
      toast.error(error.message)
      return
    }

    setData(data || [])
  }

  useEffect(() => {
    if (tenantId) fetchData()
  }, [tenantId])

  // ================= UPDATE =================
  const updatePrice = (i: number, field: Channel, value: string) => {
    const updated = [...data]
    updated[i][field] = value === '' ? null : Number(value)
    setData(updated)
  }

  // ================= EDIT =================
  const startEdit = (i: number) => {
    setEditingIndex(i)
    setOriginalRow({ ...data[i] })
  }

  const cancelEdit = () => {
    if (editingIndex !== null && originalRow) {
      const updated = [...data]
      updated[editingIndex] = originalRow
      setData(updated)
    }
    setEditingIndex(null)
  }

  // ================= SAVE =================
  const saveRow = async (row: Dish) => {
    setLoading(true)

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

    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-6">

      <h1 className="text-2xl font-bold mb-4">Pricing</h1>

      <table className="w-full border text-sm">

        <thead className="bg-gray-100">
          <tr>
            <th className="p-3 text-left">Dish</th>
            <th>Cost</th>
            <th>Zomato</th>
            <th>Swiggy</th>
            <th>Personal</th>
            <th>Edit</th>

          </tr>
        </thead>

        <tbody>
          {data.map((d, i) => {
            const isEditing = editingIndex === i

            return (
              <tr key={d.dish_id} className="border-t">
                {/* cost */}
                <td>₹{d.cost.toFixed(2)}</td>
                {/* DISH */}
                <td className="p-3 font-medium">{d.dish_name}</td>

                {/* ZOMATO */}
                <td className="text-center">
                  {isEditing ? (
                    <Input
                      value={d.zomato ?? ''}
                      onChange={(e) =>
                        updatePrice(i, 'zomato', e.target.value)
                      }
                    />
                  ) : (
                    d.zomato ?? '-'
                  )}
                </td>

                {/* SWIGGY */}
                <td className="text-center">
                  {isEditing ? (
                    <Input
                      value={d.swiggy ?? ''}
                      onChange={(e) =>
                        updatePrice(i, 'swiggy', e.target.value)
                      }
                    />
                  ) : (
                    d.swiggy ?? '-'
                  )}
                </td>

                {/* PERSONAL (DIRECT) */}
                <td className="text-center">
                  {isEditing ? (
                    <Input
                      value={d.direct ?? ''}
                      onChange={(e) =>
                        updatePrice(i, 'direct', e.target.value)
                      }
                    />
                  ) : (
                    d.direct ?? '-'
                  )}
                </td>

                {/* EDIT */}
                <td className="text-center">
                  {isEditing ? (
                    <div className="flex gap-2 justify-center">
                      <Button size="sm" onClick={() => saveRow(d)} disabled={loading}>
                        Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={cancelEdit}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button size="sm" onClick={() => startEdit(i)}>
                      Edit
                    </Button>
                  )}
                </td>

              </tr>
            )
          })}
        </tbody>

      </table>

    </div>
  )
}