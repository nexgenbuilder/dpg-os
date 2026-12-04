import { createFileRoute, Outlet } from "@tanstack/react-router";
import { OsShell } from "@/components/os/os-shell";

export const Route = createFileRoute("/_authenticated/os")({
  staticData: { sitemap: false },
  component: () => (
    <OsShell>
      <Outlet />
    </OsShell>
  ),
});
