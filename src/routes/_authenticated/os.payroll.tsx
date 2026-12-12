import { createFileRoute, redirect } from "@tanstack/react-router";

// Keep saved links and older assistant instructions working.
export const Route = createFileRoute("/_authenticated/os/payroll")({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: "/os/financials", search: { view: "workforce" }, replace: true });
  },
});
