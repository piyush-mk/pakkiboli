"use client"

import { Bell } from "lucide-react"

import { Button } from "@/components/ui/button"
import { reminderIcs } from "@/lib/reminder"
import type { Copy } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export function ReminderButton({
  copy,
  today,
  className,
}: {
  copy: Copy
  today: string
  className?: string
}) {
  function download() {
    const ics = reminderIcs(copy.remindTitle, location.origin, today)
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" })
    const href = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = href
    link.download = "pakkiboli.ics"
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(href), 0)
  }

  return (
    <Button
      variant="outline"
      onClick={download}
      className={cn(
        "h-auto min-h-14 justify-start gap-3 bg-card px-4 py-2 text-left text-lg font-semibold whitespace-normal",
        className
      )}
    >
      <Bell className="size-5 shrink-0" />
      <span className="flex flex-col items-start gap-0.5">
        <span>{copy.remindMe}</span>
        <span className="text-sm font-normal text-muted-foreground">
          {copy.remindWhat}
        </span>
      </span>
    </Button>
  )
}
