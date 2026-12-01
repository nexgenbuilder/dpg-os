# DPG OS — Workflows, Documents, Expenses, Payroll & Reports

Built in phases so each one can be tried before the next starts. Ask DPG can do every new action, and nothing is saved or sent until a person approves it, same as today.

## Phase 1 — Document templates and the Library
- New **Library** page in the portal menu, open to every role.
- DPG-branded blank templates you can download as PDFs: Estimate, Proposal/Contract, Design Agreement, Work Order, Change Order, Material List, Invoice, Payroll Report, Expense Report.
- Every template has a version number, so when Dave uploads DPG's real documents later they replace the starter versions and older versions are kept.

## Phase 2 — Client workflow: estimate → approval → invoice
```text
Estimate built -> emailed to client -> client opens it (we record when)
   -> client approves  or  asks for changes -> new revision -> resend
   -> approved -> "Next steps / what to expect" email -> invoice email with payment instructions
```
- Each client email contains a private link to an online client view of the estimate. We record the date and time each time it is opened, and the record's timeline shows "Viewed by client".
- On that page the client can **Approve** (typed name and signature) or **Request changes** (with a comment). Requested changes create a new draft revision. Locked versions are never edited.
- After approval, the next-steps email goes out automatically. The invoice email includes line details and payment instructions.
- Needs a verified DPG sender email address. This is set up once in Phase 2.

## Phase 3 — Contracts and design agreements by AI
- Upload notes, a voice memo transcript or site notes. Ask DPG drafts a contract or design agreement from the Library template, the customer, the property and the approved estimate.
- Drafts open in an editor for review, then become a branded PDF the client signs on the same online view. Signed copies are stored and can't be changed.

## Phase 4 — Sold job: work order → material list → walkthrough → vendors
```text
Job sold -> work order created -> material list sent to sales rep / supervisor
   -> walkthrough: list checked and adjusted -> client signs material list
   -> sent to vendors, or assigned to someone to handle vendors
```
- Work orders and material lists are made from the awarded estimate's materials. The quantities are copies, so the estimate never changes.
- Each material list shows its stage (Draft, Ready for walkthrough, Client signed, Sent to vendor or Assigned) and who is responsible.
- Ask DPG can build estimates, proposals, work orders, change orders and material lists, each one approval-gated.

## Phase 5 — Expenses with receipt reading
- Upload or photograph receipts and paid invoices. AI reads the vendor, date, amount, tax and line items and suggests the project and category. A person confirms each one.
- Company expenses can be one-time or recurring (monthly, quarterly, yearly). Each one records what it is for, who requested it, and when Dave approved it. Expenses wait for Dave's approval before they count.

## Phase 6 — Timesheets for in-house crews
- Photograph paper timesheets. AI reads each worker's hours per day and per project into a review screen. Once confirmed, the entries become a permanent digital ledger: corrections are added as new entries and nothing is overwritten.
- Weekly payroll report for each worker and project, as a PDF or spreadsheet. This prepares payroll but doesn't pay anyone.

## Phase 7 — Accountability and project blockers
- Any record (task, estimate, work order, material list, expense, change order) can be assigned to anyone, with a due date.
- New **Blockers** board on each project and across the company: what's holding up progress, who is responsible, how long it's been waiting, and what it's waiting on.
- Overdue and blocked items show in each person's briefing.

## Phase 8 — Reports and exports
- Export any report as a PDF or spreadsheet: payroll, project summaries, financials, expenses, pipeline, materials.
- **Export everything** button: one download with all current reports.
- **End-of-week reports** generated automatically every Friday evening, saved in Reports and announced to Dave and Silvia.

## Technical details
- New tables: `document_templates`, `generated_documents`, `client_share_links` (random token, expiry), `document_views`, `document_signatures`, `work_orders`, `material_lists`, `material_list_items`, `expense_receipts`, `recurring_expenses`, `timesheet_uploads`, `timesheet_entries` (append-only), `blockers`, `report_runs`. Existing tables `expenses`, `invoices`, `change_orders` and `tasks` are extended with nullable columns only.
- Lovable's email service can't tell when an email is opened. "Viewed" is recorded when the client opens the link to the online view, through a public route that checks the token and shows only the customer-safe Proposal model.
- Reading receipts and timesheets uses the Lovable AI Gateway's default model on uploaded images or PDFs. The results are suggestions only.
- PDFs are made on the server with the existing proposal PDF engine. Sent and signed documents are stored once in private storage and never changed.
- The weekly reports run from one scheduled job each Friday (1 run per week).
- Totals come from the shared calculation engine and existing financial helpers. No second source of financial truth.
- Every phase includes tests for its approval, lock and total rules.

## Open items
- A DPG sender email address, needed for Phase 2 email sending.
- Payment instructions text (bank, check, card link) for invoices.
- DPG's real documents later, to replace the starter templates.
