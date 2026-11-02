import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { readBoundedBody, requireContentType, requireSameOrigin, requestFailure } from "@/lib/request-security";

// Vocal Pop-style save link. Phones and the embedded preview cannot hand a
// blob: URL to the system download manager, and same-origin links sit behind
// the preview gate. So the saved MP3 goes to a PRIVATE bucket and the phone
// receives a short-lived signed link that answers "attachment; filename=...".
const BUCKET = "room-clips";
const PREFIX = "war-room/";
const LINK_TTL_S = 300;
const STALE_MS = 15 * 60 * 1000;
const MAX_BYTES = 20 * 1024 * 1024;
const noStore = { "Cache-Control": "no-store" };

export function cleanClipName(raw: string | null): string | null {
  if (!raw) return null;
  const base = raw.replace(/\.mp3$/i, "").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-").slice(0, 80);
  return base ? `${base}.mp3` : null;
}

export function looksLikeMp3(bytes: Uint8Array): boolean {
  if (bytes.length < 100) return false;
  const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const frame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  return id3 || frame;
}

export const Route = createFileRoute("/api/clip-link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let bytes: Uint8Array;
        let name: string | null;
        try {
          requireSameOrigin(request);
          requireContentType(request, "audio/mpeg");
          const rawName = z.string().min(1).max(255).safeParse(new URL(request.url).searchParams.get("name"));
          name = rawName.success ? cleanClipName(rawName.data) : null;
        if (!name) return new Response("Missing file name", { status: 400, headers: noStore });
          bytes = await readBoundedBody(request, MAX_BYTES);
        } catch (error) {
          return requestFailure(error, "Clip could not be read");
        }
        if (bytes.length > MAX_BYTES || !looksLikeMp3(bytes)) {
          return new Response("Not a complete MP3", { status: 400, headers: noStore });
        }
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const store = supabaseAdmin.storage.from(BUCKET);
          // Never enumerate/remove bucket-root or other-app clips. Ignore folder
          // entries and anything outside our generated filename shape.
          const { data: old } = await store.list(PREFIX, { limit: 100, sortBy: { column: "created_at", order: "asc" } });
          const stale = (old ?? []).filter((f) => f.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp3$/i.test(f.name) && f.created_at && Date.now() - new Date(f.created_at).getTime() > STALE_MS).map((f) => `${PREFIX}${f.name}`);
          if (stale.length) await store.remove(stale);

          const path = `${PREFIX}${crypto.randomUUID()}.mp3`;
          const up = await store.upload(path, bytes, { contentType: "audio/mpeg", upsert: false });
          if (up.error) throw new Error("upload");
          const signed = await store.createSignedUrl(path, LINK_TTL_S, { download: name });
          if (signed.error || !signed.data?.signedUrl) throw new Error("sign");
          return Response.json({ url: signed.data.signedUrl, filename: name, size: bytes.length }, { headers: noStore });
        } catch {
          console.warn("[clip-link] Save link failed; content omitted.");
          return new Response("Save link unavailable", { status: 503, headers: noStore });
        }
      },
    },
  },
});
