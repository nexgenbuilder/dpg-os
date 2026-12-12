export const TOUR_COPY: Record<string, { summary: string; tip: string }> = {
  "/os/agents": {
    summary: "Connect your personal assistant and review the permissions for your work.",
    tip: "Start the guided walkthrough. Never paste an operator key into messages.",
  },
  "/os/work-orders": {
    summary: "Review work assigned to a job and its expected outcome.",
    tip: "Filter by project. Open a work order to start a linked list. Check quantities and units before saving agent drafts.",
  },
  "/os/blockers": {
    summary: "Find issues preventing the next step on a job.",
    tip: "Identify who can resolve the issue and what evidence they need.",
  },
  "/os/payroll": {
    summary: "Review scheduled time and actual hours for each project.",
    tip: "Compare planned and confirmed hours. Never assume a scheduled shift was worked.",
  },
  "/os/library": {
    summary: "Find reference material for your work.",
    tip: "Check the source and revision before relying on a document.",
  },
  "/os/sops": {
    summary: "Look up the team procedure for a task.",
    tip: "Compare your proposed next step with the applicable procedure.",
  },
  "/os": {
    summary:
      "Your daily briefing shows what changed since your last visit, tasks due today, and quick actions for your role.",
    tip: "Start here each morning to see overdue tasks, unread messages and items waiting on you.",
  },
  "/os/leads": {
    summary:
      "Every website inquiry and referral lands here. Qualify leads, log calls, and convert them into opportunities.",
    tip: "Open a lead to convert it into a customer, property and sales opportunity in one step.",
  },
  "/os/opportunities": {
    summary: "Track active deals from site visit through design, estimating, proposal and won.",
    tip: "Move an opportunity into Estimating to start a bid directly from the deal.",
  },
  "/os/proposals": {
    summary:
      "Build bids, compare estimate versions, run what-if scenarios, and generate branded customer-safe PDF proposals.",
    tip: "Compare the customer preview with the internal breakdown. Do not send staging proposals.",
  },
  "/os/approvals": {
    summary: "Review and approve pending bid changes, change orders and Ask DPG action requests.",
    tip: "Check draft details and follow the approval flow for the specific record.",
  },
  "/os/projects": {
    summary:
      "Manage active jobs, milestones, change orders, job-site materials, and the full project timeline.",
    tip: "Open Work orders inside the project for linked material lists. Use Materials for inventory and allocation. Review drafts before saving.",
  },
  "/os/tasks": {
    summary: "Create, assign and complete to-dos tied to leads, opportunities or projects.",
    tip: "Filter by your own tasks or overdue items to stay ahead of deadlines.",
  },
  "/os/messages": {
    summary:
      "Private internal team chat with direct messages, group threads and record-linked chats.",
    tip: "Use @mentions to notify a teammate, flag key decisions, or turn any message into a task.",
  },
  "/os/media": {
    summary:
      "Upload job-site photos and videos, link them to projects or proposals, and control who can see them.",
    tip: "Keep internal site photos set to Internal; mark finished work Client-shareable or Website.",
  },
  "/os/contacts": {
    summary:
      "Your directory of homeowners, architects, builders and partners with full contact history.",
    tip: "Link contacts to companies and properties so everyone sees the full relationship.",
  },
  "/os/companies": {
    summary: "Track general contractors, builders, designers, suppliers and partner firms.",
    tip: "Open any company to see its people, properties and active projects.",
  },
  "/os/relationships": {
    summary: "Manage referral partners and strategic trade relationships by tier.",
    tip: "Log check-ins to keep top referral partners warm.",
  },
  "/os/properties": {
    summary: "Every job site address, lot details and linked projects live here.",
    tip: "Properties keep site notes and history attached even across repeat projects.",
  },
  "/os/materials": {
    summary: "Maintain vendor price lists, material classes and unit pricing for estimating.",
    tip: "Compare supplier, date and unit before selecting a rate. Use synthetic documents in staging.",
  },
  "/os/labor": {
    summary: "Store crew labor classes, hourly rates and subcontractor pricing.",
    tip: "Rate updates keep historical bids intact while new bids use current rates.",
  },
  "/os/financials": {
    summary: "Track invoices, customer payments, project expenses and past-due balances.",
    tip: "Review overdue invoices here or from your Home briefing.",
  },
  "/os/reports": {
    summary: "Read-only pipeline, estimating and project performance summaries.",
    tip: "All numbers come directly from live CRM, bid and project records.",
  },
  "/os/ask": {
    summary:
      "Send a private question to the personal agent you choose when the inbox is available.",
    tip: "A queued question needs an agent to check its inbox. A reply is not an approval.",
  },
  "/os/communications": {
    summary:
      "Log customer calls, emails and site notes linked to leads, opportunities and projects.",
    tip: "Tag teammates with @mentions when someone needs to follow up.",
  },
  "/os/notifications": {
    summary: "All @mentions, task assignments and team alerts appear here.",
    tip: "Click any notification to jump straight to the record.",
  },
  "/os/blog": {
    summary: "Write, review and publish articles for the DPG Journal on the public website.",
    tip: "Add photos and videos from Media Studio directly into posts.",
  },
  "/os/automations": {
    summary: "View automation templates and integration status.",
    tip: "External email and SMS sending stay off until your sending domain is connected.",
  },
  "/os/admin": {
    summary:
      "Add team members, assign or change permissions, deactivate accounts and review the audit log.",
    tip: "Check access with the owner before changing anyone’s role.",
  },
};
