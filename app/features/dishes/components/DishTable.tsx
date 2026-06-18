'use client'

import { PencilLine } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import type { DishListRow } from '../types/dish.types'

type Props = {
  dishes: DishListRow[]
  loading: boolean
  onEdit: (dish: DishListRow) => void
}

export default function DishTable({
  dishes,
  loading,
  onEdit,
}: Props) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="border-b bg-slate-50">
          <tr>
            <th className="px-4 py-3 text-left text-slate-500">
              Dish
            </th>

            <th className="px-4 py-3 text-right text-slate-500">
              Cost
            </th>

            <th className="px-4 py-3 text-left text-slate-500">
              Channels
            </th>

            <th className="px-4 py-3 text-right text-slate-500">
              Actions
            </th>
          </tr>
        </thead>

        <tbody>
          {loading ? (
            [...Array(6)].map((_, idx) => (
              <tr
                key={idx}
                className="border-b"
              >
                <td className="px-4 py-4">
                  <div className="h-3 w-36 animate-pulse rounded bg-slate-200" />
                </td>

                <td className="px-4 py-4">
                  <div className="ml-auto h-3 w-16 animate-pulse rounded bg-slate-200" />
                </td>

                <td className="px-4 py-4">
                  <div className="h-3 w-48 animate-pulse rounded bg-slate-200" />
                </td>

                <td className="px-4 py-4">
                  <div className="ml-auto h-7 w-8 animate-pulse rounded bg-slate-200" />
                </td>
              </tr>
            ))
          ) : dishes.length === 0 ? (
            <tr>
              <td
                colSpan={4}
                className="px-4 py-8 text-center text-slate-500"
              >
                No dishes found.
              </td>
            </tr>
          ) : (
            dishes.map((dish) => (
              <tr
                key={dish.dish_id}
                className="border-b last:border-0"
              >
                <td className="px-4 py-4 font-medium text-slate-900">
                  {dish.dish_name}
                </td>

                <td className="px-4 py-4 text-right font-mono text-slate-700">
                  ₹{' '}
                  {dish.cost
                    ? Number(dish.cost).toFixed(
                        2
                      )
                    : '0.00'}
                </td>

                <td className="px-4 py-4">
                  <div className="flex flex-wrap gap-2">
                    <Badge
                      className={
                        dish.zomato_active
                          ? 'bg-emerald-500 text-white'
                          : 'bg-red-500 text-white'
                      }
                    >
                      Zomato
                    </Badge>

                    <Badge
                      className={
                        dish.swiggy_active
                          ? 'bg-emerald-500 text-white'
                          : 'bg-red-500 text-white'
                      }
                    >
                      Swiggy
                    </Badge>

                    <Badge
                      className={
                        dish.direct_active
                          ? 'bg-emerald-500 text-white'
                          : 'bg-red-500 text-white'
                      }
                    >
                      Personal
                    </Badge>
                  </div>
                </td>

                <td className="px-4 py-4 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      onEdit(dish)
                    }
                  >
                    <PencilLine className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}