"use client";

import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { money } from "@/lib/format";
import type { Copy } from "@/lib/i18n";
import type { AppState } from "@/lib/server";

/** Whose record is open, with the others one tap away. */
export function ContractorMenu({ state, copy: c, disabled, onOpen, onAdd }: { state: AppState; copy: Copy; disabled: boolean; onOpen: (jobId: string) => void; onAdd: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" disabled={disabled} className="-ml-3 h-auto min-h-11 max-w-full justify-start gap-2 px-3 text-left text-lg font-normal whitespace-normal text-muted-foreground">
          <span className="min-w-0 [overflow-wrap:anywhere]">{state.job.contractorName}{state.job.site ? `, ${state.job.site}` : ""}</span><ChevronDown className="size-5 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[70dvh] max-w-[calc(100vw-2.5rem)] min-w-64 overflow-y-auto">
        {state.jobs.length > 0 && (
          <>
            <DropdownMenuLabel className="text-base">{c.contractors}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={state.jobId} onValueChange={onOpen}>
              {state.jobs.map((j) => (
                <DropdownMenuRadioItem key={j.id} value={j.id} className="min-h-12 text-lg">
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{j.name}</span>
                  <span className="pl-4 font-semibold tabular-nums">{j.duePaise < 0 ? "− " : ""}{money(Math.abs(j.duePaise))}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem className="min-h-12 gap-3 text-lg" onSelect={onAdd}><Plus className="size-5" />{c.addContractor}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
