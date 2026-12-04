import { createFileRoute, redirect } from "@tanstack/react-router";

// Keep old bookmarks useful; all material progress now belongs to a project.
export const Route = createFileRoute("/_authenticated/os/inventory/calculator")({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: "/os/projects" });
  },
});
