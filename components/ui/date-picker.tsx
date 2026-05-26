"use client"

import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type DatePickerProps = {
  value?: string | null // ISO yyyy-MM-dd
  onChange: (iso: string | null) => void
  placeholder?: string
  id?: string
  className?: string
}

export function DatePicker({ value, onChange, placeholder = 'Pick a date', id, className }: DatePickerProps) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" id={id} className={cn("h-10 w-full justify-start text-left font-normal rounded-lg border-slate-200 bg-white hover:bg-slate-50 focus-visible:ring-0 focus-visible:outline-none", className)} />}>
        <CalendarIcon className="mr-2 h-4 w-4" />
        {value ? format(new Date(value), 'dd/MM/yy') : <span className="text-slate-400">{placeholder}</span>}
      </PopoverTrigger>

      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value ? new Date(value) : undefined}
          onSelect={(date) => {
            if (date) onChange(format(date, 'yyyy-MM-dd'))
            else onChange(null)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

type DateRangePickerProps = {
  fromIso?: string | null
  toIso?: string | null
  onChange: (fromIso: string | null, toIso: string | null) => void
  className?: string
}

export function DateRangePicker({ fromIso, toIso, onChange, className }: DateRangePickerProps) {
  const display = React.useMemo(() => {
    if (!fromIso) return 'Pick a date'
    if (!toIso) return format(new Date(fromIso), 'LLL dd, y')
    return `${format(new Date(fromIso), 'LLL dd, y')} - ${format(new Date(toIso), 'LLL dd, y')}`
  }, [fromIso, toIso])

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" className={cn("justify-start px-2.5 font-normal focus-visible:ring-0 focus-visible:outline-none", className)} />}>
        <CalendarIcon className="mr-2 h-4 w-4" />
        <span className={fromIso ? undefined : 'text-slate-400'}>{display}</span>
      </PopoverTrigger>

      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          defaultMonth={fromIso ? new Date(fromIso) : undefined}
          selected={fromIso || toIso ? { from: fromIso ? new Date(fromIso) : undefined, to: toIso ? new Date(toIso) : undefined } : undefined}
          onSelect={(range) => {
            const from = (range as any)?.from ? format((range as any).from, 'yyyy-MM-dd') : null
            const to = (range as any)?.to ? format((range as any).to, 'yyyy-MM-dd') : null
            onChange(from, to)
          }}
          numberOfMonths={2}
        />
      </PopoverContent>
    </Popover>
  )
}

export default DatePicker
