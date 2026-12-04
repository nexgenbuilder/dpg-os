import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

export function FirstLoginPasswordModal({
  open,
  userId,
}: {
  open: boolean;
  userId: string;
}) {
  const queryClient = useQueryClient();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
      current_password: currentPassword,
    });
    if (updateError) {
      setBusy(false);
      setError(updateError.message);
      return;
    }
    await supabase
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", userId);
    setBusy(false);
    queryClient.invalidateQueries({ queryKey: ["os-session"] });
  }

  return (
    <Dialog open={open}>
      <DialogContent
        className="os-root max-w-md border-[var(--os-border)] bg-[var(--os-card)] text-foreground [&>button]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogTitle className="display text-2xl">Choose your password</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          Before you start, replace your temporary password with a private one.
        </DialogDescription>
        <form onSubmit={onSubmit} className="mt-2 space-y-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Temporary password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-sm border border-[var(--os-border)] bg-background px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              New password (8+ characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-sm border border-[var(--os-border)] bg-background px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Confirm new password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1 h-10 w-full rounded-sm border border-[var(--os-border)] bg-background px-3 text-sm"
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <button
            type="submit"
            disabled={busy}
            className="h-10 w-full rounded-sm bg-accent text-xs font-bold uppercase tracking-[0.16em] text-accent-foreground disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save password and continue"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}