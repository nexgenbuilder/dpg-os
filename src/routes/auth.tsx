import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "DPG OS — Team Sign In" },
      { name: "description", content: "Secure sign in for the DPG Outdoor Living operating system." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "DPG OS — Team Sign In" },
      { property: "og:description", content: "Secure sign in for the DPG Outdoor Living operating system." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const DEMO_ACCOUNTS = [
  { email: "dave@dpgos.com", role: "Owner / Admin" },
  { email: "ricardo@dpgos.com", role: "Sales Representative" },
  { email: "monica@dpgos.com", role: "Business Development" },
  { email: "carlos@dpgos.com", role: "Project Manager" },
  { email: "janet@dpgos.com", role: "Accounting / Office" },
  { email: "tyler@dpgos.com", role: "Field Employee" },
];

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("dave@dpgos.com");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/os", replace: true });
    });
  }, [navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: password.trim(),
    });
    setBusy(false);
    if (signInError) {
      setError("That email and password combination didn't work.");
      return;
    }
    navigate({ to: "/os", replace: true });
  }

  return (
    <div className="os-root flex min-h-screen items-center justify-center bg-background px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="h-8 w-1.5 rounded-sm bg-accent" />
          <div>
            <p className="display text-lg leading-none text-foreground">DPG OS</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Internal operating system
            </p>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-sm border border-[var(--os-border)] bg-[var(--os-card)] p-6"
        >
          <h1 className="display text-xl text-foreground">Sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">Team access only.</p>

          <label className="mt-6 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Email
          </label>
          <input
            type="email"
            autoCapitalize="none"
            autoCorrect="off"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-2 h-10 w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent"
          />

          <label className="mt-4 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Password
          </label>
          <input
            type="password"
            autoCapitalize="none"
            autoCorrect="off"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-2 h-10 w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent"
          />

          {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

          <button
            type="submit"
            disabled={busy}
            className="mt-6 h-10 w-full rounded-sm bg-accent text-xs font-bold uppercase tracking-[0.16em] text-accent-foreground disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="mt-6 rounded-sm border border-[var(--os-border)] bg-[var(--os-panel)] p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Demo accounts
          </p>
          <ul className="mt-3 space-y-1.5">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email} className="flex justify-between gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEmail(a.email);
                    setPassword("DPGdemo2026!");
                  }}
                  className="truncate text-foreground underline-offset-4 hover:underline"
                >
                  {a.email}
                </button>
                <span className="shrink-0 text-muted-foreground">{a.role}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Shared demo password: <span className="text-foreground">DPGdemo2026!</span>
          </p>
        </div>
      </div>
    </div>
  );
}
