import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { WarRoom } from "@/components/war-room";

export const Route = createFileRoute("/index")({
  head: () => ({
    meta: [
      { title: "War Room — Kaleb, Irony & Vee" },
      {
        name: "description",
        content: "Jed's War Room. The old /index room URL opens the same saved chat.",
      },
    ],
  }),
  component: IndexRoom,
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

function IndexRoom() {
  return (
    <ClientOnly fallback={<RoomFallback />}>
      <WarRoom />
    </ClientOnly>
  );
}