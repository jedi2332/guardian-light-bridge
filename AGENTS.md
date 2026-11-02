<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep this project unpublished here. Before exposing the self-hosted app, require an Nginx login gate on the entire site and every API path and block direct upstream access; the app handlers do not authenticate users and same-origin checks are only CSRF protection.
- Keep frozen persona snapshots and expected hashes untouched; shared task context must not replace the established persona behavior, because hashes alone cannot detect wrapper-induced drift.
- Deliver exact send inspection as transient response data held only in requesting-browser React state, because process-global payloads leak one conversation to other requests.
- Preserve existing localStorage/IndexedDB names, historical labels and cached clips; reject new Vee speech requests and never synthesize a substitute branded voice, because old material must remain recoverable without new persona drift.
- Reconcile chat snapshots by message ID without dropping unique messages, retain fuller reply/file parts, and serialize IndexedDB writes; equal counts or final IDs do not establish equivalent history.
- MP3 saves mirror Vocal Pop: only a clip the user taps Download on is uploaded to the private room-clips bucket via /api/clip-link and handed to the phone as a short-lived signed attachment link; all new objects and stale cleanup use only the war-room/ prefix, never the bucket root or other prefixes. Preserve legacy clips and blob-save fallback and never claim downloads are confirmed, because phone/preview download handling cannot be guaranteed.
- Chat goes to the AI provider and speech text to the speech provider; local history is accessible to anyone using the browser profile. Do not claim end-to-end encryption or absolute confidentiality, because the sandbox has provider and device privacy limits.
- Treat roleplay as exploration, not proof of a partner's feelings; maintain provider safeguards, because simulated responses cannot establish real-world consent or reactions.
- Do not create auth accounts, enable providers, change managed auth/configuration, edit generated Cloud types, call the Supabase CLI, alter tables, or touch the original backup under the accepted sandbox scope.
- App-owned diagnostics must use fixed content-free messages, never request/prompt/body text, raw provider errors, dynamic URLs or arbitrary error context; do not add analytics or retain errors in process-global memory, because failures can contain private content.
- Use no-store for every chat and speech response, including validation and error responses; keep caches only in the existing browser-profile audio vault, because shared HTTP caches must not retain sensitive responses.
- Lovable, AI and TTS operational retention cannot be disabled or guaranteed absent through these app edits; preserve required provider calls, safeguards and edit history, because app-side privacy controls do not control platform/provider records.
- Centralize bounded request reading, schema validation, CSRF origin checks and safe response headers in src/lib/request-security.ts; reject invalid input before provider/storage calls without logging validation details, because untrusted JSON, streamed bodies and remote attachment URLs can bypass superficial checks.
- Keep app-owned error reporting local-only and AI SDK telemetry explicitly disabled; preserve generic error UI and fixed console messages because errors and SDK inputs/outputs can contain private content.
- For self-hosting, preserve the public Host and HTTPS scheme as seen by Request.url, disable proxy buffering/caching for APIs, set upload/time/rate limits, sanitize access logs and keep environment files outside public assets; these are required proxy/operations controls, not app user authentication.
