<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep pending migration query contracts in `src/lib/release-schema.ts`, adapting the existing session-scoped client without creating clients or enabling gates; generated types describe the live database and must not be forged to imply pending SQL has run.

- Keep role workspace insights read-only over existing records and shared calculation helpers, because dashboards must never create a second source of operational or financial truth.
- Keep shared media archival non-destructive and reference-aware, because website, journal, and frozen proposal assets may reuse one stored file.

- Live voice runs through `src/lib/live-relay.server.ts` (dispatched in `src/server.ts`, dev via `live-vite-plugin.ts`) and authenticates the caller's session token from `app.start` before opening a paid session; voice write tools only propose approval cards; they run after an on-screen tap or, in opt-in per-call hands-free mode, a clear spoken approval validated server-side (two for pricing-sensitive tools) through the same one-time 15-minute claim, because speech alone must never silently change records.
- Final proposal PDFs are rendered server-side from the customer-safe Proposal model and stored append-only in private storage, because sent documents must stay immutable and never leak internal costs.
- Bid Studio progress is derived read-only from the selected version's saved status, scopes and cost lines; it must never approve a version or substitute for financial validation.
- Saved bid sessions link each person's existing assistant conversation to one estimate version through an atomic invoker RPC; metadata is team-readable but transcript ownership and existing estimate permissions stay unchanged.
- Media visibility uses three levels (private=Internal, client=Client-shareable, public=Website); only public assets get a public address, others use signed links, and AI tagging only creates reviewable suggestions, because client job-site media must never leak and AI must never silently change records.
- Ask DPG messages are stored append-only; an updated message (e.g. an answered approval) is appended again with the same id and readers keep the latest copy, because transcripts must never be edited in place.
- AI scope changes record before/after, reason and basis in ai_actions payload, which drives the bid page's change markers, because AI edits must stay visible and traceable without a second history store.
- The unified project timeline is a read-only adapter (`src/lib/events`) that projects existing records (communications, tasks, audit, AI actions, estimates, proposals, media, change orders, materials, milestones) into one event shape; never write timeline rows or duplicate history into a second store, because permissions and truth stay on the underlying tables.
- The internal estimate PDF is generated on demand from the shared engine for estimating writers only and never stored or attached to proposals, because internal costs must stay out of customer documents.

- Internal team chat (`team_*` tables, `/os/messages`) is separate from customer `communications`; record threads are created once via `get_record_thread`, and a 'decision' is a flagged message surfaced read-only on the timeline, never a customer or contractual approval, because approvals must go through the proposal and change-order workflows.