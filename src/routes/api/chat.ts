import { createFileRoute } from "@tanstack/react-router";

import { handleChat } from "@/lib/assistant/chat.server";

export const Route = createFileRoute("/api/chat")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => handleChat(request),
    },
  },
});
