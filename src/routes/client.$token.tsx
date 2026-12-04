import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { CheckCircle2, FileSignature, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import {
  getClientShareView,
  submitClientDecision,
  type CustomerSafeShareView,
} from "@/lib/client-links/share.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/client/$token")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Client Review — DPG Outdoor Living" },
      { name: "description", content: "Private client review and approval page for DPG Outdoor Living." },
      { property: "og:title", content: "Client Review — DPG Outdoor Living" },
      { property: "og:description", content: "Review and approve your DPG Outdoor Living document." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ClientSharePage,
});

function ClientSharePage() {
  const { token } = Route.useParams();
  const loadView = useServerFn(getClientShareView);
  const submitDecision = useServerFn(submitClientDecision);

  const [doc, setDoc] = useState<CustomerSafeShareView | null | undefined>(undefined);
  const [signerName, setSignerName] = useState("");
  const [signatureText, setSignatureText] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void loadView({ data: { token } }).then((res) => {
      setDoc(res);
      if (res?.recipientName) setSignerName(res.recipientName);
    });
  }, [token, loadView]);

  async function handleDecision(action: "approved" | "changes_requested") {
    if (!signerName.trim()) {
      toast.error("Please enter your full name.");
      return;
    }
    if (action === "approved" && !signatureText.trim()) {
      toast.error("Please type your signature to approve.");
      return;
    }
    if (action === "changes_requested" && !comment.trim()) {
      toast.error("Please describe the changes you would like.");
      return;
    }
    setSubmitting(true);
    try {
      await submitDecision({
        data: {
          token,
          action,
          signerName: signerName.trim(),
          signatureText: signatureText.trim() || undefined,
          comment: comment.trim() || undefined,
        },
      });
      toast.success(action === "approved" ? "Approved — thank you!" : "Your change request has been sent to DPG.");
      const refreshed = await loadView({ data: { token } });
      setDoc(refreshed);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit your response.");
    } finally {
      setSubmitting(false);
    }
  }

  if (doc === undefined) {
    return <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-muted-foreground">Loading your document…</div>;
  }

  if (doc === null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Card>
          <CardHeader>
            <CardTitle>Link not found</CardTitle>
            <CardDescription>This client link is invalid or has been removed. Please contact DPG Outdoor Living.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const canRespond = !doc.expired && (doc.status === "sent" || doc.status === "viewed");

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">DPG Outdoor Living</p>
            <h1 className="text-2xl font-semibold text-foreground">{doc.title}</h1>
            <p className="text-sm text-muted-foreground">{doc.subtitle}</p>
          </div>
          <Badge variant={doc.status === "approved" ? "default" : "secondary"}>
            {doc.status.replace("_", " ")}
          </Badge>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Included items</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {doc.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">See the attached DPG document for full details.</p>
            ) : (
              doc.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-4 border-b pb-2 last:border-0">
                  <div>
                    <p className="font-medium text-foreground">{item.name}</p>
                    {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
                  </div>
                  <div className="text-right">
                    {item.badge && <Badge variant="outline">{item.badge}</Badge>}
                    {item.amount !== null && (
                      <p className="font-medium text-foreground">${item.amount.toLocaleString()}</p>
                    )}
                  </div>
                </div>
              ))
            )}
            {doc.totalAmount !== null && (
              <div className="flex items-center justify-between border-t pt-3 text-base font-semibold">
                <span>Total</span>
                <span>${doc.totalAmount.toLocaleString()}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {doc.paymentInstructions && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payment instructions</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm text-foreground">{doc.paymentInstructions}</p>
            </CardContent>
          </Card>
        )}

        {doc.decision ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                {doc.decision.action === "approved" ? "Approved" : "Changes requested"}
              </CardTitle>
              <CardDescription>
                Recorded by {doc.decision.signerName} on {new Date(doc.decision.signedAt).toLocaleString()}
              </CardDescription>
            </CardHeader>
            {doc.decision.comment && (
              <CardContent>
                <p className="text-sm text-foreground">{doc.decision.comment}</p>
              </CardContent>
            )}
          </Card>
        ) : canRespond ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Your response</CardTitle>
              <CardDescription>Approve with your typed signature, or let DPG know what you would like adjusted.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  placeholder="Your full name"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                />
                <Input
                  placeholder="Type your signature (to approve)"
                  value={signatureText}
                  onChange={(e) => setSignatureText(e.target.value)}
                />
              </div>
              <Textarea
                placeholder="Optional comments, or required notes if requesting changes…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
              />
              <div className="flex flex-wrap gap-2">
                <Button disabled={submitting} onClick={() => void handleDecision("approved")}>
                  <FileSignature className="mr-1.5 h-4 w-4" />
                  Approve & Sign
                </Button>
                <Button variant="outline" disabled={submitting} onClick={() => void handleDecision("changes_requested")}>
                  <MessageSquare className="mr-1.5 h-4 w-4" />
                  Request changes
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">This link has expired. Contact DPG Outdoor Living for a fresh copy.</p>
        )}
      </div>
    </div>
  );
}