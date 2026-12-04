import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/os/properties")({
  staticData: { sitemap: false },
  component: () => <Outlet />,
});
