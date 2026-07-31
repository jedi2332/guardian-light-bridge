import { createFileRoute, redirect } from "@tanstack/react-router";

// There is ONE room. The old /index URL was rendering a second copy of the
// War Room, which is why two versions showed up. It now just bounces to "/".
export const Route = createFileRoute("/index")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});
