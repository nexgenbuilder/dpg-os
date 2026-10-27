import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { OsButton } from "@/components/os/os-form";
import { internalEstimatePdf } from "@/lib/estimating/internal-pdf.functions";

/** Downloads the internal (cost + margin) estimate. Kept separate from customer proposal PDFs. */
export function InternalPdfButton({ versionId }: { versionId: string }) {
  const run = useServerFn(internalEstimatePdf);
  const m = useMutation({
    mutationFn: () => run({ data: { versionId } }),
    onSuccess: ({ base64, filename }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
  });
  return (
    <>
      <OsButton variant="ghost" disabled={m.isPending} onClick={() => m.mutate()} title="Costs, margins and basis. Internal only.">
        {m.isPending ? "Preparing…" : "Internal estimate PDF"}
      </OsButton>
      {m.error ? <span role="alert" className="text-sm text-destructive">{(m.error as Error).message}</span> : null}
    </>
  );
}
