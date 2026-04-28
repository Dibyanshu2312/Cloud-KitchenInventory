import { Card, CardContent, CardHeader } from '@/components/ui/card'

type DataTableSkeletonProps = {
  title: string
  subtitle: string
  columns?: number
  rows?: number
  sidePanel?: boolean
}

export function DataTableSkeleton({
  title,
  subtitle,
  columns = 5,
  rows = 5,
  sidePanel = false,
}: DataTableSkeletonProps) {
  return (
    <div className="space-y-6 animate-pulse">
      <div>
        <div className="h-9 w-64 rounded bg-zinc-200" />
        <div className="mt-2 h-4 w-96 rounded bg-zinc-100" />
      </div>

      <div className={sidePanel ? 'flex flex-col lg:flex-row gap-8' : 'space-y-6'}>
        <Card className={sidePanel ? 'flex-1' : ''}>
          <CardHeader>
            <div className="h-5 w-40 rounded bg-zinc-200" />
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-hidden">
              <div className="bg-zinc-50 border-b p-4">
                <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                  {Array.from({ length: columns }).map((_, i) => (
                    <div key={i} className="h-4 rounded bg-zinc-200" />
                  ))}
                </div>
              </div>
              <div className="p-4 space-y-4">
                {Array.from({ length: rows }).map((_, i) => (
                  <div key={i} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                    {Array.from({ length: columns }).map((__, j) => (
                      <div key={`${i}-${j}`} className="h-4 rounded bg-zinc-100" />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {sidePanel && (
          <div className="w-full lg:w-[380px] space-y-6">
            {[1, 2].map((i) => (
              <Card key={i}>
                <CardHeader>
                  <div className="h-4 w-32 rounded bg-zinc-200" />
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="h-10 rounded bg-zinc-100" />
                  <div className="h-10 rounded bg-zinc-100" />
                  <div className="h-10 rounded bg-zinc-100" />
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="sr-only">Loading {title}: {subtitle}</div>
    </div>
  )
}

export function InvoiceCardsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i}>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <div className="h-4 w-48 rounded bg-zinc-200" />
                <div className="h-3 w-56 rounded bg-zinc-100" />
              </div>
              <div className="h-8 w-28 rounded bg-zinc-200" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
