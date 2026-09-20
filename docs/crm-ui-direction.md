# CRM UI simplification

Recorded September 20, 2026 from Ricardo's request to make the CRM much simpler to understand and work with.

## Product direction

Design each screen around the team's next task. The first view should answer: Where am I? What needs my attention? What do I do next?

- Use familiar, consistent names: Home, Leads, Sales pipeline, Estimates, Projects, and Tasks.
- Keep frequent work visible. Group supporting records, cost catalogs, reporting, website tools, and administration behind expandable sections.
- Lead with actionable work. Show detailed reporting and secondary financial columns on request.
- Use readable sentence-case labels, comfortable controls, clear selection states, keyboard focus, and useful empty/loading/error states.
- Give each page one clear primary action. Keep advanced settings and uncommon actions close to the work they affect.
- Preserve existing routes, role visibility, stored records, estimate snapshots, locked history, and customer/internal financial boundaries. A hidden column is a presentation preference, not an access-control boundary.

## First implementation

| Area | Change |
| --- | --- |
| Navigation | Six daily destinations for owner/estimating roles; supporting modules grouped into four expandable sections. The section containing the current page opens automatically. Existing role restrictions remain. |
| Mobile | Home, Projects, Tasks, and a More drawer using the same permitted destinations as desktop. Field users no longer receive the old unconditional Leads shortcut. |
| Search | Searchable page shortcuts alongside record results, a short input debounce, and an accessible dialog. Visible results follow navigation permissions. |
| Owner home | Three headline metrics, four actionable issue categories, and a short active-project list. Business breakdowns, summaries, and activity move into an expandable overview. |
| Tasks | The home page's overdue-task link opens the overdue view directly, including in-progress tasks. |
| Estimator home | Estimates in progress and assigned tasks, replacing the generic sales workspace for this role. |
| Estimate list | Search by name, client, property, or number; a status filter; four default columns. Cost and margin are optional columns. Pricing and saved versions are unchanged. |
| Shared UI | Sentence-case labels, larger form controls, calmer headings/cards, visible keyboard focus, selected-state announcements, and dialogs with focus containment and Escape dismissal. |

The existing charcoal/orange identity remains in this pass. This is an initial implementation of the redesign direction; individual CRM record pages and the detailed estimating workspace still need the workflow review below.

## Next design passes

1. Review one complete journey with Dave: new lead → sales opportunity → estimate → approved proposal → project. Confirm the words and next actions match the team's work.
2. Simplify record pages around Overview, Work, and History where appropriate. Keep rarely used fields and audit detail out of the first view while preserving access.
3. Organize the detailed estimate workspace into scope/cost entry, price review, and proposal preparation. Keep cost responsibility, margin versus markup, lock status, and version differences explicit.
4. Review the project workspace with office and field roles. Show each role its current work and next action; maintain the financial access requirements separately.
5. Validate the layout with realistic long names, empty and populated data, small screens, keyboard navigation, and authorized role accounts.

## Review and release

This UI work shares the draft branch with the Sprint 15 repairs. The additive estimating migration remains a prerequisite for the updated estimating detail workflow. No production database change or deployment is included.

Verification for this pass:

- All 43 estimating tests pass, including the PostgreSQL integrity coverage.
- TypeScript and the production build pass. Updated client and server bundles contain the new UI.
- Focused UI lint reports zero errors and the four existing fast-refresh warnings for shared utility exports.
- A comparison against the original navigation confirms all 22 destinations remain, visibility is unchanged for all seven roles, and no route is duplicated.
- The live authenticated visual walkthrough is still open: the browser policy blocked the earlier local preview, so no screenshot or live UI behavior is represented as verified. Review the expandable navigation, dialogs, mobile drawer, owner priorities, estimator workspace, and estimate filters in the normal authenticated preview before release.

The Sprint 15 acceptance checkpoint and outstanding proposal/PDF work remain described in [sprint-15-checkpoint.md](sprint-15-checkpoint.md).

## Reference-based clarity refresh

The follow-up implementation adopts the supplied reference's organized cards and visible controls while preserving DPG's charcoal/orange identity. It adds explicit record actions, responsive record tables, editable catalogs, reversible archiving, scope controls, confirmation dialogs, and clearer proposal/version entry points. It also incorporates and reviews Ricardo's subsequent Lovable Sprint 16 changes.

See [crm-ui-clarity-checkpoint.md](crm-ui-clarity-checkpoint.md) for the current implementation, verified checks, and remaining live acceptance. This follow-up uses a new branch and PR because PR #1 has been merged.
