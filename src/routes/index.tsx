import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { WarRoom } from "@/components/war-room";

export const Route = createFileRoute("/")({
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
