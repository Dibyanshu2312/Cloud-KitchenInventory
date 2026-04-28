'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ShoppingBag, TrendingUp, Users } from 'lucide-react'

// --- 1. The Skeleton Loader ---
export function DashboardSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <Card key={i} className="animate-pulse border-zinc-200 dark:border-zinc-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="h-4 w-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
            <div className="h-4 w-4 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div>
          </CardHeader>
          <CardContent>
            <div className="h-8 w-16 bg-zinc-200 dark:bg-zinc-800 rounded mb-2 mt-1"></div>
            <div className="h-3 w-32 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// --- 2. The Main Dashboard Component ---
export default function DashboardHome() {
  // Simulating a network request for demonstration
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Remove this timeout in production when you have real data fetching
    const timer = setTimeout(() => setIsLoading(false), 1500)
    return () => clearTimeout(timer)
  }, [])

  // Mapping data makes your JSX much cleaner
  const stats = [
    {
      title: "Total Orders",
      value: "120",
      icon: ShoppingBag,
      description: "+12% from last month",
    },
    {
      title: "Total Revenue",
      value: "₹25,000",
      icon: TrendingUp,
      description: "+18% from last month",
    },
    {
      title: "Active Customers",
      value: "45",
      icon: Users,
      description: "+4 since last week",
    }
  ]

  // Show the skeleton while data is loading
  if (isLoading) {
    return (
      <div className="space-y-4">
        <h2 className="text-3xl font-bold tracking-tight">Dashboard Overview</h2>
        <DashboardSkeleton />
      </div>
    )
  }

  // Show the actual dashboard
  return (
    <div className="space-y-4">
      <h2 className="text-3xl font-bold tracking-tight">Dashboard Overview</h2>
      
      <div className="grid gap-4 md:grid-cols-3">
        {stats.map((stat, index) => {
          const Icon = stat.icon
          return (
            <Card key={index} className="transition-all hover:shadow-md border-zinc-200 dark:border-zinc-800">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.title}
                </CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
                <p className="text-xs text-muted-foreground mt-1">
                  {stat.description}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}