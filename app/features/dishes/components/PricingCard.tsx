'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import type {
  ChannelActive,
  ChannelPrices,
  ChannelKey,
} from '../types/dish.types'

type PricingCardProps = {
  cost: number
  prices: ChannelPrices
  channelActive: ChannelActive
  setPrices: React.Dispatch<
    React.SetStateAction<ChannelPrices>
  >
  setChannelActive: React.Dispatch<
    React.SetStateAction<ChannelActive>
  >
}

const channelMap: {
  key: ChannelKey
  label: string
}[] = [
  {
    key: 'zomato',
    label: 'Zomato',
  },
  {
    key: 'swiggy',
    label: 'Swiggy',
  },
  {
    key: 'direct',
    label: 'Personal',
  },
]

export default function PricingCard({
  cost,
  prices,
  channelActive,
  setPrices,
  setChannelActive,
}: PricingCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Pricing
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="p-4 bg-muted rounded-lg flex justify-between items-center">
          <span className="font-medium">
            Total Cost
          </span>

          <span className="text-xl font-bold font-mono">
            ₹ {cost.toFixed(2)}
          </span>
        </div>

        <div className="space-y-4">
          {channelMap.map((ch) => {
            const profit =
              Number(
                prices[ch.key] || 0
              ) - cost

            const isActive =
              channelActive[ch.key]

            return (
              <div
                key={ch.key}
                className="space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <Label>
                    {ch.label}
                  </Label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={
                        isActive
                      }
                      onClick={() =>
                        setChannelActive(
                          (
                            prev
                          ) => ({
                            ...prev,
                            [ch.key]:
                              !prev[
                                ch.key
                              ],
                          })
                        )
                      }
                      className={`relative inline-flex h-5 w-9 items-center rounded-full border transition ${
                        isActive
                          ? 'bg-emerald-500 border-emerald-500'
                          : 'bg-slate-200 border-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                          isActive
                            ? 'translate-x-4'
                            : 'translate-x-1'
                        }`}
                      />
                    </button>

                    <span
                      aria-hidden
                      className={`inline-block h-3 w-7 rounded-full ${
                        isActive
                          ? 'bg-emerald-500'
                          : 'bg-red-500'
                      }`}
                    />
                  </div>
                </div>

                {prices[ch.key] && (
                  <span
                    className={`text-xs font-medium ${
                      profit >= 0
                        ? 'text-emerald-500'
                        : 'text-red-500'
                    }`}
                  >
                    {profit >= 0
                      ? '+'
                      : ''}
                    ₹{' '}
                    {profit.toFixed(
                      2
                    )}{' '}
                    margin
                  </span>
                )}

                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Selling price"
                  value={
                    prices[ch.key]
                  }
                  onKeyDown={(
                    e
                  ) => {
                    if (
                      e.key ===
                        '-' ||
                      e.key ===
                        'e'
                    ) {
                      e.preventDefault()
                    }
                  }}
                  onChange={(
                    e
                  ) => {
                    const val =
                      e.target
                        .value

                    if (
                      Number(
                        val
                      ) < 0
                    )
                      return

                    setPrices(
                      (
                        prev
                      ) => ({
                        ...prev,
                        [ch.key]:
                          val,
                      })
                    )
                  }}
                />
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}