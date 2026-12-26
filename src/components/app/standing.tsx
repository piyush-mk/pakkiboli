import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import type { Copy } from "@/lib/i18n";
import type { Standing as S } from "@/lib/types";

const LOOK = { agreed: [CircleCheck, "text-primary"], disputed: [CircleX, "text-brick"], waiting: [CircleDashed, "text-muted-foreground"] } as const;

export function Standing({ status, copy: c, className = "" }: { status: S; copy: Copy; className?: string }) {
  const [Icon, tone] = LOOK[status];
  return <span className={`inline-flex items-center gap-1.5 font-semibold ${tone} ${className}`}><Icon aria-hidden className="size-5 shrink-0" />{{ agreed: c.sAgreed, disputed: c.sDisputed, waiting: c.sWaiting }[status]}</span>;
}
