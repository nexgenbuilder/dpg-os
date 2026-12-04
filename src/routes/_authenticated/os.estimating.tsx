import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/os/estimating")({
  staticData: { sitemap: false },
  component: () => <Outlet />,
});
