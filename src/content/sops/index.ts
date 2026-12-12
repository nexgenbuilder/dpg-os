export type SopStep = {
  title: string;
  detail: string;
  tip?: string;
};

export type SopGuide = {
  slug: string;
  title: string;
  category: "Getting Started" | "Sales & Bidding" | "Projects & Field" | "Money & People" | "Admin";
  route: string;
  audience: string;
  purpose: string;
  screenshot: string;
  steps: SopStep[];
  rules: string[];
  faqs: { q: string; a: string }[];
};

export const SOP_GUIDES: SopGuide[] = [
  {
    slug: "home",
    title: "Home & Daily Briefing",
    category: "Getting Started",
    route: "/os",
    audience: "All team members",
    purpose:
      "Start each day with one clear view of what changed since your last visit, your tasks, quick actions, and role-specific priorities.",
    screenshot: "/sop-screenshots/home.png",
    steps: [
      {
        title: "Review your greeting banner and Daily Briefing",
        detail:
          "Check the top banner and 'Since your last visit' summary for new messages, assigned tasks, and items needing attention.",
      },
      {
        title: "Use Quick Actions",
        detail:
          "Jump straight to Proposal Studio, Tasks, Media Studio, or Ask DPG without digging through menus.",
      },
      {
        title: "Check your role workspace",
        detail:
          "Scroll down for metrics and lists tailored to your role—sales pipeline for reps, active jobs for supervisors, or receivables for accounting.",
      },
    ],
    rules: [
      "Every team member sees the same home layout, but financial totals and sensitive records stay restricted by role.",
      "The Home screen is read-only; click any item to open its record and make updates.",
    ],
    faqs: [
      {
        q: "Why don't I see company-wide financial totals?",
        a: "Financial summaries are limited to Owner, Admin, Accounting, and Project Managers.",
      },
    ],
  },
  {
    slug: "ask-dpg",
    title: "Ask DPG: Chat, Voice, Hands-Free & Split Screen",
    category: "Getting Started",
    route: "/os/ask",
    audience: "All team members",
    purpose:
      "Ask questions about DPG records, draft bids or tasks, open records side-by-side in split screen, or talk hands-free while on site.",
    screenshot: "/sop-screenshots/ask-dpg.png",
    steps: [
      {
        title: "Open Ask DPG from any screen",
        detail:
          "Click the Ask DPG button in the navigation bar or pop-out launcher to start or resume a saved conversation.",
      },
      {
        title: "Open the Split-Screen Workspace",
        detail:
          "Click 'Open workspace' or ask 'open [estimate/invoice/work order]' to view and edit records right beside the chat. On phones, switch between Chat and Workspace tabs.",
      },
      {
        title: "Use Voice or Hands-Free mode",
        detail:
          "Start a live voice call to speak naturally. Opt in to Hands-Free mode per call to approve proposed actions by voice; pricing changes require two spoken confirmations.",
      },
      {
        title: "Review before approving",
        detail:
          "Whenever Ask DPG proposes creating or changing a record, review the approval card and tap Approve or Decline.",
      },
    ],
    rules: [
      "Ask DPG never silently changes records—every write requires explicit approval and expires after 15 minutes.",
      "Hands-Free mode automatically turns off when a voice call ends.",
    ],
    faqs: [
      {
        q: "Can teammates read my Ask DPG chats?",
        a: "No. Your Ask DPG conversations are private to your account.",
      },
    ],
  },
  {
    slug: "proposal-studio",
    title: "Proposal Studio: Estimates, Proposals & Awarded Jobs",
    category: "Sales & Bidding",
    route: "/os/proposals",
    audience: "All roles can view; Owner, Admin, Estimators, Sales, and Project Managers can edit",
    purpose:
      "Manage the full lifecycle from draft estimate to customer-safe branded proposal PDF and awarded project.",
    screenshot: "/sop-screenshots/proposal-studio.png",
    steps: [
      {
        title: "Move through the four tabs",
        detail:
          "Use Estimates, Proposals, Accepted/Awarded, and All to track every bid from first draft to signed job.",
      },
      {
        title: "Build scopes and cost lines",
        detail:
          "Open an estimate to add Base, Optional, Alternate, or Excluded scopes, set Self Perform/Subcontract/Hybrid, and attach customer-safe photos.",
      },
      {
        title: "Approve and generate a branded PDF",
        detail:
          "Once pricing is verified, move the version to Approved for Proposal to lock it and generate a customer-safe PDF.",
      },
      {
        title: "Create a revision if changes are needed",
        detail:
          "Never edit a locked version—click Create Revision to clone it into a new editable Draft.",
      },
    ],
    rules: [
      "Approved, Sent, Accepted, Superseded, and Rejected estimate versions are locked and keep their exact pricing and photos.",
      "Internal costs, labor rates, vendor quotes, and margins never appear on customer proposals.",
    ],
    faqs: [
      {
        q: "Why didn't a photo show up on the proposal?",
        a: "Only Client-shareable or Website photos are included on customer documents; Internal photos are automatically excluded.",
      },
    ],
  },
  {
    slug: "approvals",
    title: "Approvals & Sign-Offs",
    category: "Sales & Bidding",
    route: "/os/approvals",
    audience: "All team members (final sign-offs by Owner/Admin)",
    purpose:
      "Review pending estimate approvals, expense sign-offs, and AI-proposed actions in one queue.",
    screenshot: "/sop-screenshots/approvals.png",
    steps: [
      {
        title: "Check pending items",
        detail:
          "Open Approvals from Daily Work to see estimates awaiting review, company expenses waiting on Dave, and open action cards.",
      },
      {
        title: "Inspect details before signing off",
        detail: "Open the linked record to verify totals, scopes, or receipts before approving.",
      },
      {
        title: "Approve or request changes",
        detail: "Every approval records who signed off and the exact timestamp.",
      },
    ],
    rules: [
      "Company expenses require Dave's approval for full traceability.",
      "Approval cards from Ask DPG are single-use and cannot be replayed.",
    ],
    faqs: [
      {
        q: "What happens if I decline an approval?",
        a: "No record is changed, and the declined decision is logged in the activity history.",
      },
    ],
  },
  {
    slug: "client-review",
    title: "Client Review Links & View Tracking",
    category: "Sales & Bidding",
    route: "/os/proposals",
    audience: "Owner, Admin, Sales, Estimators",
    purpose:
      "Share a tracked review link with clients so you can see when they open a proposal and capture their approval or change requests.",
    screenshot: "/sop-screenshots/proposal-studio.png",
    steps: [
      {
        title: "Generate a client review link",
        detail: "From a proposal, create a share link to send to the homeowner.",
      },
      {
        title: "Monitor view tracking",
        detail: "When the client opens the link, the portal logs the view count and timestamp.",
      },
      {
        title: "Capture approval or feedback",
        detail:
          "Clients can sign to approve or submit requested adjustments directly on the review page.",
      },
    ],
    rules: [
      "Client review pages only display customer-safe proposal details and never expose internal estimating costs.",
      "Client actions never alter a locked estimate snapshot.",
    ],
    faqs: [
      {
        q: "Can we email proposals directly from the portal?",
        a: "Direct email sending activates once DPG's sender domain is connected; until then, copy and send the tracked review link.",
      },
    ],
  },
  {
    slug: "customers-sales",
    title: "Leads, Sales Pipeline & Contacts",
    category: "Sales & Bidding",
    route: "/os/leads",
    audience: "All roles except Field",
    purpose:
      "Track incoming leads, qualify opportunities, and keep homeowner contacts, companies, and properties organized.",
    screenshot: "/sop-screenshots/leads.png",
    steps: [
      {
        title: "Log or open a lead",
        detail:
          "Enter homeowner contact info, city, and lead source, then set a next action and due date.",
      },
      {
        title: "Advance through the Sales Pipeline",
        detail:
          "Move qualified leads into Opportunities (Qualified → Site Visit → Design Scope → Estimate → Proposal → Negotiation).",
      },
      {
        title: "Start a bid directly from an opportunity",
        detail:
          "Click Start Bid on any opportunity to carry the customer and property straight into Proposal Studio.",
      },
    ],
    rules: [
      "Check for existing contacts before creating duplicates.",
      "Every active lead should have an owner and a next follow-up date.",
    ],
    faqs: [
      {
        q: "Can I link multiple properties to one contact?",
        a: "Yes—use the Properties section under Contacts & Properties.",
      },
    ],
  },
  {
    slug: "projects-timeline",
    title: "Projects & Unified Timeline",
    category: "Projects & Field",
    route: "/os/projects",
    audience: "All team members",
    purpose:
      "Run awarded jobs with live progress, budget vs. change orders, photos, materials, and a complete read-only timeline.",
    screenshot: "/sop-screenshots/projects.png",
    steps: [
      {
        title: "Open a project",
        detail:
          "View status, completion percentage, assigned supervisor, and target completion date.",
      },
      {
        title: "Switch between project tabs",
        detail:
          "Use Overview, Timeline, Photos (including Before/After comparisons), Materials, Budget, and Change Orders.",
      },
      {
        title: "Review the Unified Timeline",
        detail:
          "See every communication, task, estimate, proposal, change order, media upload, and flagged team decision in chronological order.",
      },
    ],
    rules: [
      "The Unified Timeline is read-only and pulls live from underlying records—no duplicate history is created.",
      "Flagged team decisions on the timeline are internal notes, not contractual client approvals.",
    ],
    faqs: [
      {
        q: "How do I start a team chat about a specific job?",
        a: "Click the Team Chat button at the top of the project page to open its dedicated thread.",
      },
    ],
  },
  {
    slug: "work-orders",
    title: "Work Orders & Material Lists",
    category: "Projects & Field",
    route: "/os/work-orders",
    audience: "All team members",
    purpose:
      "Turn sold jobs into field-ready work orders and track material lists from walkthrough to vendor handoff.",
    screenshot: "/sop-screenshots/work-orders.png",
    steps: [
      {
        title: "Create a work order for a sold job",
        detail:
          "Select the project, assign the sales rep or supervisor, and enter scope instructions.",
      },
      {
        title: "Build and advance the material list",
        detail:
          "Track the material list through Draft → Walkthrough Ready → Client Signed → Sent to Vendors.",
      },
      {
        title: "Keep field crews aligned",
        detail: "Supervisors and field staff can view assigned work orders from their phone.",
      },
    ],
    rules: [
      "Confirm client walkthrough sign-off before releasing final material orders to vendors.",
    ],
    faqs: [
      {
        q: "Where can I download a blank Work Order or Material List?",
        a: "Open Document Library to download DPG-branded blank PDFs anytime.",
      },
    ],
  },
  {
    slug: "media-studio",
    title: "Media Studio & Before/After Comparisons",
    category: "Projects & Field",
    route: "/os/media",
    audience: "All team members",
    purpose:
      "Upload job-site photos and videos, control visibility, search in plain language, and build draggable before/after comparisons.",
    screenshot: "/sop-screenshots/media-studio.png",
    steps: [
      {
        title: "Upload photos or videos",
        detail:
          "Click Upload, assign the project, choose visibility (Internal, Client-shareable, or Website), and add tags. Duplicate files are detected automatically.",
      },
      {
        title: "Review AI suggestions",
        detail:
          "AI tagging creates reviewable suggestions—approve or edit them before they are applied.",
      },
      {
        title: "Create a Before/After comparison",
        detail:
          "Scroll to Before & After Comparisons, pick a project, select the Before and After photos, add an optional caption, and click Pair.",
      },
      {
        title: "Attach photos to estimates or invoices",
        detail:
          "Open any estimate version or invoice and use the Attached Photos panel to pick from Media Studio or upload directly.",
      },
    ],
    rules: [
      "Three visibility levels: Internal (team only), Client-shareable (proposals/invoices), and Website (public).",
      "Before/after pairs must use two distinct photos from the same project and inherit the stricter visibility.",
      "Archiving media is non-destructive so website and frozen proposal assets never break.",
    ],
    faqs: [
      {
        q: "Why did my phone batch upload fail earlier?",
        a: "Media Studio now snapshots files immediately and retries up to 3 times; for large video batches, upload in smaller groups.",
      },
    ],
  },
  {
    slug: "team-messages",
    title: "Team Messages & Decision Flags",
    category: "Projects & Field",
    route: "/os/messages",
    audience: "All team members",
    purpose:
      "Keep internal DMs, group chats, and project threads separate from customer communications.",
    screenshot: "/sop-screenshots/messages.png",
    steps: [
      {
        title: "Start a DM, group, or record thread",
        detail:
          "Pick a teammate or open a project/opportunity thread to keep job discussions in one place.",
      },
      {
        title: "Use @mentions, attachments, and voice dictation",
        detail:
          "Tag teammates to notify them, attach private files, or dictate a message and review it before sending.",
      },
      {
        title: "Turn a message into a task or decision",
        detail:
          "Click 'Make a task' on any message to create a tracked follow-up, or flag an internal decision so it appears on the project timeline.",
      },
    ],
    rules: [
      "Team Messages are strictly internal and never sent to clients.",
      "Flagging a message as a Decision is for internal tracking only—it does not replace a signed proposal or change order.",
    ],
    faqs: [
      {
        q: "Can Ask DPG send a team message for me?",
        a: "Yes—Ask DPG can draft a DM or thread reply and send it after you approve the card.",
      },
    ],
  },
  {
    slug: "tasks-blockers",
    title: "Tasks & Project Blockers",
    category: "Projects & Field",
    route: "/os/tasks",
    audience: "All team members",
    purpose:
      "Track daily follow-ups, assign owners, and surface project blockers with clear accountability.",
    screenshot: "/sop-screenshots/tasks.png",
    steps: [
      {
        title: "Manage your tasks",
        detail:
          "Filter by Open, In Progress, or Completed, update due dates, and check off finished items.",
      },
      {
        title: "Log and resolve Project Blockers",
        detail:
          "Open Blockers from Daily Work to record what is stuck, who owns it, and who we are waiting on.",
      },
      {
        title: "Use Ask DPG for handoffs",
        detail:
          "Ask DPG can suggest the best teammate based on role and workload and draft an approval-gated task assignment.",
      },
    ],
    rules: [
      "Every blocker should name an internal owner and the person or vendor we are waiting on.",
    ],
    faqs: [
      {
        q: "How do I see how long a blocker has been open?",
        a: "The Blockers list automatically calculates the age in days for every open blocker.",
      },
    ],
  },
  {
    slug: "financials-expenses",
    title: "Financials, Invoices & Receipt OCR",
    category: "Money & People",
    route: "/os/financials",
    audience: "Owner, Admin, Accounting, Project Managers",
    purpose:
      "Track invoices, payments, project margins, and one-time or recurring company expenses with receipt scanning and Dave's approval.",
    screenshot: "/sop-screenshots/financials.png",
    steps: [
      {
        title: "Review Overview, Invoices, Payments, and Margins",
        detail:
          "Switch tabs to monitor outstanding balances, overdue invoices, and project profitability.",
      },
      {
        title: "Attach photos to an invoice",
        detail: "Open any invoice to attach customer-safe site or completion photos.",
      },
      {
        title: "Scan a receipt or paid invoice",
        detail:
          "In the Expenses tab, upload a receipt photo to pre-fill vendor, amount, date, and category, then mark it One-Time or Recurring.",
      },
      {
        title: "Track Dave's approval",
        detail: "Expenses record who requested them and stamp Dave's approval once signed off.",
      },
    ],
    rules: [
      "Financials is operational money tracking—not a general ledger.",
      "Always review OCR-extracted amounts and dates before saving an expense.",
    ],
    faqs: [
      {
        q: "Can we track recurring software or yard expenses?",
        a: "Yes—set the frequency to Recurring when logging the expense.",
      },
    ],
  },
  {
    slug: "payroll-timesheets",
    title: "Payroll & workforce",
    category: "Money & People",
    route: "/os/payroll",
    audience: "Team members with finance management permission",
    purpose: "Use Financials → Payroll & workforce to schedule crews and review hours.",
    screenshot: "",
    steps: [
      {
        title: "Check rates",
        detail:
          "Enter the hourly wage. Include only verified employer costs in the optional percentage. Employee withholding is separate.",
      },
      {
        title: "Confirm hours",
        detail:
          "Choose the date, project and crew. Compare the schedule with hours actually worked before confirming.",
      },
      {
        title: "Review the pay period",
        detail: "Resolve missing hours and check project allocations before exporting the period.",
      },
    ],
    rules: [
      "The hourly project estimate includes employer costs. The wage estimate uses straight time. Neither issues payments.",
    ],
    faqs: [
      {
        q: "Where are older timesheets?",
        a: "Open Earlier timesheets in Payroll & workforce. Historical entries are separate from current payroll totals.",
      },
    ],
  },
  {
    slug: "document-library",
    title: "Document Library & AI Agreement Drafting",
    category: "Money & People",
    route: "/os/library",
    audience: "All team members (Dave & Silvia can upload official template replacements)",
    purpose:
      "Download DPG-branded blank PDFs anytime and draft client contracts or design agreements from project notes in seconds.",
    screenshot: "/sop-screenshots/library.png",
    steps: [
      {
        title: "Download blank DPG templates",
        detail:
          "Access branded blanks for Contracts, Design Agreements, Work Orders, Change Orders, Material Lists, Estimates, Invoices, and Payroll Reports.",
      },
      {
        title: "Draft a contract or design agreement with AI",
        detail:
          "Paste or upload project notes in the Agreement Drafter to generate a structured draft for review.",
      },
      {
        title: "Upload official DPG replacements (Dave & Silvia)",
        detail: "Upload a new version of any template without deleting previous versions.",
      },
    ],
    rules: [
      "Always review AI-drafted contracts and design agreements before sending to a client.",
      "Template version history is preserved automatically.",
    ],
    faqs: [
      {
        q: "Who can replace the blank templates?",
        a: "Only Dave (Owner) and Silvia (Admin) can upload new official template versions.",
      },
    ],
  },
  {
    slug: "reports-exports",
    title: "Reports & End-of-Week Exports",
    category: "Money & People",
    route: "/os/reports",
    audience: "All roles except Field",
    purpose:
      "Export live operational data at any time and generate saved End-of-Week snapshots across payroll, projects, financials, and estimates.",
    screenshot: "/sop-screenshots/reports.png",
    steps: [
      {
        title: "Export any report on demand",
        detail:
          "Use the export buttons to download CSVs for payroll, projects, financials, expenses, estimates, or work orders.",
      },
      {
        title: "Generate an End-of-Week Report",
        detail:
          "Click 'Generate End-of-Week Report' to save a timestamped weekly snapshot and download the summary.",
      },
    ],
    rules: ["Exports respect your role permissions and reflect live saved records."],
    faqs: [
      {
        q: "Where are past weekly reports stored?",
        a: "Saved End-of-Week runs are listed right in the Weekly Reports bar on the Reports page.",
      },
    ],
  },
  {
    slug: "team-permissions",
    title: "Team & Permissions (Dave & Silvia)",
    category: "Admin",
    route: "/os/admin",
    audience: "Owner (Dave) and Admin (Silvia) only",
    purpose:
      "Manage team accounts, assign roles, and control who can view or edit each area of the portal.",
    screenshot: "/sop-screenshots/admin.png",
    steps: [
      {
        title: "Open Team & Permissions",
        detail: "Navigate to Website & Settings → Team & Permissions.",
      },
      {
        title: "Update a team member's roles",
        detail:
          "Toggle roles (Owner, Admin, Sales, Estimator, Project Manager, Accounting, Field) and save.",
      },
      {
        title: "Replay the Portal Tour",
        detail:
          "Any team member can replay the guided tour from the navigation menu whenever they need a refresher.",
      },
    ],
    rules: [
      "Only Dave (Owner) and Silvia (Admin) can change user roles and permissions.",
      "New team members are prompted to set their own password on first sign-in.",
    ],
    faqs: [
      {
        q: "Can one person hold multiple roles?",
        a: "Yes—for example, someone can hold both Project Manager and Estimator roles.",
      },
    ],
  },
];

export function findSopBySlug(slug: string): SopGuide | undefined {
  return SOP_GUIDES.find((g) => g.slug === slug);
}
