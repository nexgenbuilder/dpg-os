import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import beforeImage from "@/assets/transformation-before.jpg";
import afterImage from "@/assets/transformation-after.jpg";
import { ManagedImage } from "@/components/managed-image";

export function BeforeAfter() {
  const [position, setPosition] = useState(50);
  return (
    <div className="before-after relative aspect-[16/10] overflow-hidden border border-border bg-card lg:aspect-[16/8]" data-motion>
      <ManagedImage placementKey="before-after.before" fallback={beforeImage} fallbackAlt="Backyard before the DPG transformation" className="absolute inset-0 h-full w-full object-cover" width={1408} height={912} loading="lazy" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        <ManagedImage placementKey="before-after.after" fallback={afterImage} fallbackAlt="Completed backyard transformation with pool and outdoor kitchen" className="absolute inset-0 h-full w-full object-cover" width={1408} height={912} loading="lazy" />
      </div>
      <div className="absolute inset-y-0 w-px bg-foreground" style={{ left: `${position}%` }}>
        <div className="before-after-handle absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 grid-cols-2 place-items-center rounded-full border border-foreground/60 bg-background text-foreground shadow-2xl">
          <ChevronLeft className="size-4" />
          <ChevronRight className="size-4" />
        </div>
      </div>
      <span className="absolute bottom-4 left-4 bg-background/90 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em]">After</span>
      <span className="absolute bottom-4 right-4 bg-background/90 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em]">Before</span>
      <input
        aria-label="Compare before and after project images"
        type="range"
        min="0"
        max="100"
        value={position}
        onChange={(event) => setPosition(Number(event.target.value))}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
