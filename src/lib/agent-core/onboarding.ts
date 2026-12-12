import { choiceInstructions } from "../material-choices";
import { materialInstructions } from "../field-materials";
import { canSee, navGroups, ROLE_LABELS, type AppRole } from "../os-nav";
import { TOUR_COPY } from "./workspace-tour";

type Tool = { name: string; module: string; risk: string };
const practice: Record<AppRole, [string, string]> = {
  owner_admin: [
    "/os/reports",
    "Pick one priority and trace it back to a project, an invoice or a task.",
  ],
  admin: ["/os/admin", "Check a role and explain how to request a permission correction."],
  business_development: [
    "/os/relationships",
    "Identify a referral relationship and plan a follow-up.",
  ],
  sales_rep: ["/os/opportunities", "Find an opportunity, its stage and the next follow-up."],
  project_manager: ["/os/projects", "Check one job for a blocker, a material need and an owner."],
  estimator: [
    "/os/materials",
    "Compare a unit cost with the required quantity. Identify unverified assumptions.",
  ],
  accounting: [
    "/os/financials",
    "Distinguish a draft invoice from a balance owed and a collected payment.",
  ],
  field: ["/os/tasks", "Find an assignment, its due date and where to report a blocker."],
};
export function onboarding(roles: readonly string[], tools: readonly Tool[]) {
  const actual = [...new Set(roles.filter((r): r is AppRole => Object.hasOwn(practice, r)))];
  const pages = actual.length
    ? navGroups.flatMap((g) =>
        g.items
          .filter((i) => canSee(i, actual))
          .map((i) => ({
            area: g.title,
            title: i.label,
            path: i.to,
            ...TOUR_COPY[i.to],
          })),
      )
    : [];
  const granted = actual.length ? tools : [];
  const reads = granted.filter((t) => t.risk === "internal" || t.risk === "sensitive");
  return {
    roles: actual.map((r) => ROLE_LABELS[r]),
    exercises: actual.map((r) => ({ path: practice[r][0], task: practice[r][1] })),
    pages,
    ...(pages.some((page) => page.path === "/os/work-orders")
      ? {
          material_draft: {
            option_handoff:
              choiceInstructions +
              " Use Add options on the saved draft line, then Import an agent draft. Only a person can record the client choice during walkthrough.",
            instructions: materialInstructions,
            handoff:
              "Give the employee the array to paste into Add materials > Agent draft on the correct project list. This does not save or submit anything.",
          },
        }
      : {}),
    reads: reads.map((t) => t.name),
    drafts: granted.filter((t) => t.risk === "draft").map((t) => t.name),
    first_read:
      [
        "my_work_summary",
        "read_operational_priorities",
        "business_snapshot",
        "sales_pipeline",
        "search_workspace",
      ].find((name) => reads.some((t) => t.name === name)) ?? null,
    coaching: [
      "When the employee asks for onboarding, confirm the signed-in role and ask what they work on. Offer a quick start or the full tour. Speak in their language.",
      "Guide one page at a time. Use its path and explain what the person does there, what you can do together, and what to verify. Pause for their response before moving on.",
      "Only demonstrate currently advertised tools. A visible page grants no agent permission. If a tool is missing, guide the person manually. Never request credentials.",
      "Choose a role exercise. Ask before any demonstration. Use only a permitted read of synthetic records. Explain the source, what is unknown and who owns the next step. Do not write business records during training.",
      "Have the employee explain how to verify the result, request a correction and review or revoke access in Agent Center. Recap the routine and remaining pages. A draft is not authorization to send, approve or pay.",
    ],
  };
}
