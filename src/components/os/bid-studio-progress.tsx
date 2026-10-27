import { Check, ChevronRight } from "lucide-react";
import { STUDIO_STEPS, studioProgress, type StudioStage } from "@/lib/estimating/studio-progress";
import { OsButton } from "./os-form";
import { OsActionLink } from "./os-actions";
import { cn } from "@/lib/utils";

export function BidStudioProgress({ status, scopeCount, lineCount, sellingPrice, estimateId, versionId, onStep }: {
  status: string;
  scopeCount: number;
  lineCount: number;
  sellingPrice: number;
  estimateId: string;
  versionId: string;
  onStep?: (stage: StudioStage) => void;
}) {
  const progress = studioProgress({ status, scopeCount, lineCount, sellingPrice });
  return (
    <section aria-label="Bid Studio progress" className="no-print mb-5 border-y border-[var(--os-border)] py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Bid Studio <span className="ml-2 font-normal text-muted-foreground">{progress.stage}</span></p>
        <p className="text-xs text-muted-foreground">{progress.note}</p>
      </div>
      <ol className="grid grid-cols-5 gap-1 sm:gap-3">
        {STUDIO_STEPS.map((step, index) => (
          <li key={step} className="min-w-0">
            <OsButton variant="ghost" disabled={!onStep} onClick={() => onStep?.(step)} aria-current={index === progress.index ? "step" : undefined}
              className={cn("w-full min-w-0 flex-col gap-2 rounded-none border-0 border-t-2 px-0 py-3 text-[10px] sm:flex-row sm:justify-start sm:text-xs", index === progress.index ? "border-accent text-accent" : index < progress.index ? "border-foreground/40 text-foreground" : "border-[var(--os-border)] text-muted-foreground")}
            >
              <span className="flex size-5 shrink-0 items-center justify-center text-xs">{index < progress.index ? <Check aria-hidden="true" className="size-4" /> : index + 1}</span>
              <span>{step}</span>
              {index === progress.index ? <ChevronRight aria-hidden="true" className="hidden size-3 sm:block" /> : null}
            </OsButton>
          </li>
        ))}
      </ol>
      {!onStep ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <OsActionLink to="/os/estimating/$id" params={{ id: estimateId }}>Open bid workspace</OsActionLink>
          <OsActionLink to="/os/proposal/$versionId" params={{ versionId }}>Proposal details</OsActionLink>
        </div>
      ) : null}
    </section>
  );
}