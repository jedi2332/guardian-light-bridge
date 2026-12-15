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

- Keep voice-option replacements under their historical preference key with option-specific settings and cache revision; this preserves saved selections without replaying stale audio or retuning sibling voices.
- Add sister-style speech options as independent profiles in the existing voice selector, not chat personas; shared provider IDs still need separate settings and cache identities to preserve locked voices.

- Keep this project an unpublished Lovable-workspace sandbox; every chat, speech and prompt-inspection endpoint needs verified per-user authorization before any deployment, because the preview boundary is not endpoint owner authentication.
- Never edit a frozen persona snapshot in place; shared task context must not replace the established persona behavior, because hashes alone cannot detect wrapper-induced drift.
- Export each active base persona prompt directly from one frozen dated snapshot whose hash is in the hard lock; a persona change Jed orders becomes a new dated snapshot file with its own hash while the older snapshot stays as an inactive backup, because calibration suffixes silently change the persona despite a passing updated lock.
- Deliver exact send inspection as transient response data held only in requesting-browser React state, because process-global payloads leak one conversation to other requests.
- Preserve existing localStorage/IndexedDB names, historical labels and cached clips; reject new Vee speech requests and never synthesize a substitute branded voice, because old material must remain recoverable without new persona drift.
- Reconcile chat snapshots by message ID without dropping unique messages, retain fuller reply/file parts, and serialize IndexedDB writes; equal counts or final IDs do not establish equivalent history.
- MP3 saves mirror Vocal Pop: the save link is prepared BEFORE the tap (already-voiced on-screen clips are uploaded in the background and refreshed before expiry; never-voiced clips are made on the first tap, then a fresh Save MP3 tap hands over the link) and the tap itself never awaits network work, because phones drop downloads started after a wait. Only voiced clips are uploaded to the private room-clips bucket via /api/clip-link and handed to the phone as a short-lived signed attachment link (stale clips are purged on each save); fall back to src/lib/downloadFile.ts blob saves, and never claim downloads are confirmed, because embedded previews/phones cannot hand blob: URLs to the download manager and same-origin links sit behind the preview gate (Jed approved this 2026-11-01).
- Chat goes to the AI provider and speech text to the speech provider; local history is accessible to anyone using the browser profile. Do not claim end-to-end encryption or absolute confidentiality, because the sandbox has provider and device privacy limits.
- Treat roleplay as exploration, not proof of a partner's feelings; maintain provider safeguards, because simulated responses cannot establish real-world consent or reactions.
- Keep testing selectors and diagnostic panels out of the normal room; let chat requests use server policy defaults and retain transient release status for speech gating, because removing testing UI must not disable server protections.
- Do not create auth accounts, enable providers, change managed auth/configuration, edit generated Cloud types, call the Supabase CLI, alter tables, or touch the original backup under the accepted sandbox scope.
- App-owned diagnostics must use fixed content-free messages, never request/prompt/body text, raw provider errors, dynamic URLs or arbitrary error context; do not add analytics or retain errors in process-global memory, because failures can contain private content.
- Use no-store for every chat and speech response, including validation and error responses; keep caches only in the existing browser-profile audio vault, because shared HTTP caches must not retain sensitive responses.
- Lovable, AI and TTS operational retention cannot be disabled or guaranteed absent through these app edits; preserve required provider calls, safeguards and edit history, because app-side privacy controls do not control platform/provider records.
- Device speech is a separate, user-selected engine stored under its own preference key and never an error fallback for branded synthesis; a speech request without a mode resolves to the lower-cost tier, because paid synthesis must always be an explicit choice.
- Resolve the voice engine to paid speech only from an explicit saved pick or the approved dated return, never from a missing device voice, because a silent paid default spent credits unnoticed.
- Lovable AI speech is a third explicitly picked engine with its own endpoint, provider label and cache prefix, never a fallback or stand-in for the free or branded voices; its request is not tied to Stop so a started clip is saved and billed once. MP3 buttons synthesize a never-voiced clip only while ElevenLabs is the picked engine and otherwise save only clips already made, because a download must not spend a provider Jed did not pick.
- Focus the composer automatically only on mouse-and-keyboard devices and blur it on send for touch screens, because focusing opens the phone keyboard over the chat.
