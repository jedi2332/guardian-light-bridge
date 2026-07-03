import { createFileRoute } from "@tanstack/react-router";
import { WarRoom } from "@/components/war-room";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  return <WarRoom />;
}
