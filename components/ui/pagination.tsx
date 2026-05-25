"use client"

import React, { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"

export function usePagination<T>(items: T[], initialPageSize = 10) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)

  const totalCount = items.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [items, page, pageSize])

  const fromRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const toRow = Math.min(page * pageSize, totalCount)

  // keep page within bounds when items/pageSize change
  React.useEffect(() => {
    if (page > totalPages) setPage(totalPages)
    if (page < 1) setPage(1)
  }, [page, totalPages])

  return {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalCount,
    totalPages,
    paged,
    fromRow,
    toRow,
  }
}

export function PaginationControls({
  page,
  setPage,
  totalPages,
  fromRow,
  toRow,
  totalCount,
}: {
  page: number
  setPage: (n: number) => void
  totalPages: number
  fromRow: number
  toRow: number
  totalCount: number
}) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3">
      <div className="text-sm text-muted-foreground">
        Showing <span className="font-medium text-slate-900">{fromRow}</span> to{' '}
        <span className="font-medium text-slate-900">{toRow}</span> of{' '}
        <span className="font-medium text-slate-900">{totalCount}</span>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(Math.max(1, page - 1))}>
          Prev
        </Button>
        <span className="text-sm text-slate-600">Page {page} of {totalPages}</span>
        <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(Math.min(totalPages, page + 1))}>
          Next
        </Button>
      </div>
    </div>
  )
}

export default PaginationControls
