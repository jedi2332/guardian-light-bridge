import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { WarRoom } from "@/components/war-room";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "War Room — Kaleb & Irony" },
      { name: "description", content: "Jed's unpublished sandbox for adult relationship exploration and general-purpose War Room work with Kaleb and Irony." },
      { property: "og:title", content: "War Room — Kaleb & Irony" },
      { property: "og:description", content: "Adult relationship exploration and general-purpose work with Kaleb and Irony." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://guardian-light-bridge.lovable.app/" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "War Room — Kaleb & Irony" },
      { name: "twitter:description", content: "Jed's unpublished exploration and working room." },
    ],
    links: [{ rel: "canonical", href: "https://guardian-light-bridge.lovable.app/" }],
  }),
  component: Index,
});

function RoomFallback() {
  return (
    <div
      suppressHydrationWarning
      className="flex h-screen items-center justify-center bg-background text-sm text-muted-foreground"
    >
      Loading the War Room…
    </div>
  );
}

function Index() {
  // Render the War Room client-side only. It reads localStorage + IndexedDB at
  // mount, so SSR would render an empty shell and then re-render with the real
  // messages — that's the "refresh after the refresh" flash. ClientOnly skips
  // the empty SSR pass and hydrates once with real data.
  return (
    <ClientOnly fallback={<RoomFallback />}>
      <WarRoom />
    </ClientOnly>
  );
}
