import {parseOAuthSearch} from "@/lib/agent-core/oauth-browser-navigation";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch:parseOAuthSearch,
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

function AuthPage() {
  const navigate = useNavigate();
  const {oauth_request}=Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if(data.user){if(oauth_request)void navigate({to:"/os/agents",search:{oauth_request},replace:true});else void navigate({to:"/os",replace:true});}
    });
  }, [navigate,oauth_request]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (signInError) {
      setError("That email and password combination didn't work.");
      return;
    }
    setPassword("");
    if(oauth_request)void navigate({to:"/os/agents",search:{oauth_request},replace:true});else void navigate({to:"/os",replace:true});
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
          <p className="mt-1 text-sm text-muted-foreground">{oauth_request?"Sign in to review an external assistant authorization request.":"Team access only."}</p>

          <label htmlFor="sign-in-email" className="mt-6 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Email
          </label>
          <input
            id="sign-in-email"
            autoComplete="username"
            type="email"
            autoCapitalize="none"
            autoCorrect="off"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-2 h-10 w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent"
          />

          <label htmlFor="sign-in-password" className="mt-4 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Password
          </label>
          <input
            id="sign-in-password"
            autoComplete="current-password"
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

      </div>
    </div>
  );
}
