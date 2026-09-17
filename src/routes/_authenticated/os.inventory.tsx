import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/os/inventory")({
  component: () => <Outlet />,
});
