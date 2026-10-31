import { createFileRoute, redirect } from "@tanstack/react-router";

// There is ONE room. The old /index URL was rendering a second copy of the
// War Room, which is why two versions showed up. It now just bounces to "/".
export const Route = createFileRoute("/index")({
  head: () => ({
    meta: [
      { title: "Return to the War Room — Kaleb & Irony" },
      { name: "description", content: "The previous room address returns to Jed's single War Room." },
      { property: "og:title", content: "Return to the War Room — Kaleb & Irony" },
      { property: "og:description", content: "Return to Jed's single working and exploration room." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://guardian-light-bridge.lovable.app/index" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Return to the War Room — Kaleb & Irony" },
      { name: "twitter:description", content: "The previous address returns to the single War Room." },
    ],
    links: [{ rel: "canonical", href: "https://guardian-light-bridge.lovable.app/index" }],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});
