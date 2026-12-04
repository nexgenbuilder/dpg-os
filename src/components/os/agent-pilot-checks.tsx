import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { OsCard, OsSectionTitle } from "./os-ui";

const control = "rounded-lg border border-[var(--os-border)] px-3 py-2 text-sm disabled:opacity-40";

export function PilotMfa({ onVerified }: { onVerified: () => void }) {
  const [factor, setFactor] = useState("");
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function prepare() {
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      const existing = data.totp[0];
      if (existing) {
        setFactor(existing.id);
        return;
      }
      const enrolled = await supabase.auth.mfa.enroll({ factorType: "totp" });
      if (enrolled.error) throw enrolled.error;
      setQr(enrolled.data.totp.qr_code);
      setFactor(enrolled.data.id);
    } catch {
      setMessage(
        "Could not open authenticator setup. Check that TOTP is enabled for this project and sign in again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get("code"));
    form.reset();
    setBusy(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor, code });
      if (error) throw error;
      setQr("");
      setFactor("");
      setMessage("Authenticator verified.");
      onVerified();
    } catch {
      setMessage("Verification failed. Enter the current six-digit code or sign in again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <OsCard>
      <OsSectionTitle>Verify your authenticator</OsSectionTitle>
      <p className="my-3 text-sm">
        Sign in within the last 15 minutes. Use your existing authenticator, or enroll one to manage
        pilot connections.
      </p>
      {factor ? (
        <form onSubmit={verify} className="space-y-3">
          {qr && (
            <>
              <p>Scan this private QR code with your authenticator.</p>
              <img src={qr} width={160} height={160} alt="Private authenticator enrollment code" />
            </>
          )}
          <label className="block">
            Authenticator code{" "}
            <input
              className={control}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
              maxLength={6}
            />
          </label>
          <button className={control} disabled={busy}>
            Verify code
          </button>
        </form>
      ) : (
        <button className={control} onClick={prepare} disabled={busy}>
          Set up or verify authenticator
        </button>
      )}
      <p role="status">{message}</p>
    </OsCard>
  );
}

export function ConnectionDiscoveryTest() {
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  async function test(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const credential = String(new FormData(form).get("credential")).trim();
    form.reset();
    setBusy(true);
    setResult("");
    try {
      const response = await fetch("/api/agent/v1/tools", {
        headers: { authorization: "Bearer " + credential },
        cache: "no-store",
        redirect: "error",
        credentials: "omit",
      });
      if (!response.ok) {
        setResult(
          response.status === 401
            ? "Discovery denied. Check the credential, expiry and session authorization."
            : "Discovery unavailable. Check pilot configuration and try again.",
        );
        return;
      }
      const { tools } = (await response.json()) as { tools: { name: string }[] };
      setResult(
        tools.length
          ? "Discovered tools: " + tools.map((tool) => tool.name).join(", ")
          : "Connected. No reviewed tools match this connection’s permissions.",
      );
    } catch {
      setResult("Could not reach tool discovery.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <OsCard>
      <OsSectionTitle>Test a connection</OsSectionTitle>
      <p className="my-3 text-sm">
        After authorizing the session, test which tools the credential can discover. This check
        reads no CRM records.
      </p>
      <form onSubmit={test} className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Connection credential
          <input
            className={control + " block w-full"}
            name="credential"
            type="password"
            autoComplete="off"
            required
          />
        </label>
        <button className={control} disabled={busy}>
          Test discovery
        </button>
      </form>
      <p role="status" className="break-words text-sm">
        {result}
      </p>
    </OsCard>
  );
}
