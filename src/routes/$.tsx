import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { WarRoom } from "@/components/war-room";

export const Route = createFileRoute("/$")({
  head: () => ({
    meta: [
      { title: "War Room — Kaleb, Irony & Vee" },
      {
        name: "description",
        content:
          "Jed's War Room. Any stale room URL snaps back into the same saved chat.",
      },
    ],
  }),
  component: RoomCatchAll,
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

function RoomCatchAll() {
  return (
    <ClientOnly fallback={<RoomFallback />}>
      <WarRoom />
    </ClientOnly>
  );
}