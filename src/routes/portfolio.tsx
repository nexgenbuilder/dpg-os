import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/portfolio")({
  staticData: { sitemap: false },
  component: () => <Outlet />,
});
