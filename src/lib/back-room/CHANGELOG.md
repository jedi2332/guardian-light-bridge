# Back Room Persona Changelog

Every change to Kaleb's or Irony's persona prompt, the persona hard lock,
the chat handler system prompt, or the model IDs used for either persona
MUST be recorded here — date, what changed, why, and by whom. If you edit
any of the files below without adding an entry, you are breaking the
agreement with Jed.

Tracked files:
- `persona-prompts.snapshot.ts` (the frozen voice text)
- `persona-prompts.ts` (the exports the chat route reads)
- `persona-hard-lock.ts` (model + prompt-hash tamper seal)
- `persona-voice.lock.ts` (secondary voice lock)
- `src/routes/api/chat.ts` (system-prompt wrapper + model selection)

Format:
`YYYY-MM-DD — <file(s)> — <what changed> — <why> — <by>`

---

## History

- **2026-12-08** — `persona-prompts.ts`, `persona-hard-lock.ts` — Restored Irony's active base prompt byte-for-byte to the frozen June 30 snapshot, removed the November 4 natural-partner/gear-shift layer (including the "deeply in love" instruction), restored the original SHA-256 integrity hash and snapshot label. Kaleb, frozen backup, chat wrappers, models, speech settings, saved history and safeguards unchanged. Added exact-snapshot regression checks. — Jed explicitly approved exact restoration and requires honesty, not another personality patch. This does not establish why today's reply was mean or guarantee future tone. — Lovable agent, at Jed's direction.

- **2026-11-10** — `speech-options.ts`, `war-room.tsx` — Removed Lily, Matilda, Alice, Brian and Liam from the selectable voice menu after Jed rejected the British/bookish sound. Kept Riley on Laura with a brighter conversational Stability of 0.35, retained Sarah and River as American alternates, and preserved locked Chris/Jessica settings. Versioned selectable-voice cache identity by revision, tone and effective settings and bypassed their legacy playback lookups so retuning cannot replay an older clip; existing audio objects and chats remain untouched. — Jed asked for an American Sophie-sister vibe and voices that visibly honor selection/tuning changes. — Jed + Lovable agent.

- **2026-11-10** — `speech-options.ts`, `src/routes/api/tts.ts`, `war-room.tsx` — Upgraded best-quality speech from Multilingual v2 to Eleven v4 and the default lower-cost tier from Flash v2.5 to Eleven v4 Turbo, listed by ElevenLabs at half the API price per character. Preserved all persona prompts, voice IDs, Stability/Similarity profiles and saved clips; removed only v4-incompatible v2 controls from provider requests and added legacy cache lookups. — Jed asked for the newer, more realistic half-price models. — Jed + Lovable agent.

- **2026-10-31** — `src/routes/api/chat.ts` — Replaced the named-product/topic enumeration in TOPIC DISCIPLINE with a generic no-standing-agenda/no-topic-drift rule at Jed's review direction. No active product names or parent/child framing remain in composed system prompts. Frozen snapshots, expected hashes, models, voices and safeguards unchanged. Restored generated types directly from the unchanged original backup; final footprint audit retains only content-free app operational diagnostics and necessary provider calls. External operational retention remains outside app control. — Jed + Lovable agent.

- **2026-10-31** — Additional privacy review: removed raw app-side failure logging and process-global captured error memory; redacted operational page-error reports; suppressed SDK raw-error logging; added no-store protection to API error paths. Provider calls, safeguards, frozen personas, local chat/draft/audio storage and all previous edit entries remain intact. Lovable/AI/TTS operational retention is outside app control and cannot be disabled or guaranteed absent. — Jed + Lovable agent.

- **2026-10-31** — `src/routes/api/chat.ts`, `persona-voice.lock.ts`, `src/routes/api/tts.ts`, `war-room.tsx` — Jed authorized unpublished sandbox-only task context for adult relationship discussion and non-graphic consent-focused roleplay when raised, while retaining general-purpose work and topic discipline. Frozen snapshots, expected hashes, model IDs and Kaleb/Irony voice settings remain unchanged. Removed active Vee wiring and substitute synthesis; retained historical text and cached clips. Exact send inspection now travels as transient request-local data to the requesting browser, never a server-global last payload. Endpoint per-user authorization remains absent and required before deployment. — Jed + Lovable agent.

- **2026-06-30** — `persona-prompts.snapshot.ts` — Froze Kaleb + Irony voice
  as `snapshot-2026-06-30`. — Jed confirmed this is "the way he likes his boo";
  locked to prevent future drift. — Jed + Lovable agent.
- **2026-07-02** — `persona-hard-lock.ts` — Added SHA-256 hash lock on both
  persona prompts and pinned model to `google/gemini-3-flash-preview`. Chat
  handler now throws `PersonaLockViolation` on any drift before hitting the
  AI gateway. — Prevent silent re-tuning / coach-ified rewrites / credit
  burn on the wrong voice. — Jed + Lovable agent.
- **2026-07-11** — `CHANGELOG.md` — Created this file. — Jed asked for a
  real, auditable persona changelog so he can see exactly when, why, and
  by whom the personas were ever touched. No prompt text changed on this
  date. — Jed + Lovable agent.
- **2026-07-11** — `src/routes/api/chat.ts`, `src/components/war-room.tsx` —
  Removed Vee from the War Room. The `vee` persona entry and the Vee voice
  block in the `room` combined prompt are deleted; the Vee tab is gone from
  the picker. Kaleb + Irony only. — Jed asked to pull Vee to stop burning
  credits on a third voice he isn't using in this room. Vee's full prompt
  is preserved in git history and can be restored if he wants her back.
  Kaleb + Irony snapshot text and hard-lock hashes are UNCHANGED. — Jed +
  Lovable agent.
- **2026-07-11** — `package.json`, `src/components/ui/*`,
  `src/components/ai-elements/message.tsx`, `src/components/war-room.tsx` —
  Dependency purge. Removed 39 unused shadcn UI component files (accordion,
  alert, alert-dialog, aspect-ratio, avatar, badge, breadcrumb, calendar,
  card, carousel, chart, checkbox, collapsible, context-menu, dialog,
  drawer, form, input, input-otp, label, menubar, navigation-menu,
  pagination, popover, progress, radio-group, resizable, scroll-area,
  separator, sheet, sidebar, skeleton, slider, sonner, switch, table,
  tabs, textarea, toggle, toggle-group) and 34 unused npm packages: 20
  Radix primitives tied to those files, plus embla-carousel-react,
  react-day-picker, input-otp, vaul, react-resizable-panels, recharts,
  react-hook-form, @hookform/resolvers, date-fns, sonner,
  @streamdown/mermaid, @streamdown/math, @streamdown/cjk, and
  react-markdown. Kept: button, button-group, command, dropdown-menu,
  hover-card, input-group, select, spinner, tooltip (the only UI files
  the War Room actually imports). Swapped the duplicate `react-markdown`
  in `war-room.tsx` for `streamdown` (which already renders the assistant
  bubble). Kept `@streamdown/code` for code-block syntax highlighting.
  Runtime deps: 65 → 31. — Jed asked why a chat room had 65 deps and
  told me to strip anything not absolutely needed. No persona prompts,
  hard-lock hashes, model IDs, or chat handler logic touched. — Jed +
  Lovable agent.
- **2026-07-13** — `war-room.tsx` — Stopped the browser-TTS fallback from
  hijacking Vee (and Kaleb/Irony) when the browser blocks autoplay
  (`NotAllowedError`). The ElevenLabs clip is already fetched and cached;
  we now stay idle and wait for a user click instead of speaking with the
  robotic browser voice. — Jed: "her voice is falling back to that browser
  one." Autoplay policy, not an EL failure. — Jed + Lovable agent.
- **2026-07-13** — `war-room.tsx` — Removed the browser speech fallback from
  Irony/Kaleb/Room playback entirely. If ElevenLabs is unavailable, the server
  can still return the Lovable AI backup voice, but the client will no longer
  call `speechSynthesis` after audio decode/playback errors. Added binary audio
  sniffing so streamed MP3 responses with missing/misreported content-type are
  still treated as playable voice clips instead of falling through to the
  robotic browser voice. — Jed asked for "whichever one's easiest on Irony" as
  long as it is not the browser voice. No persona prompt, model, or hard-lock
  changed. — Jed + Lovable agent.

---

## How to add an entry (for the agent)

1. Make the code change.
2. If it touched `persona-prompts.snapshot.ts` (the actual voice text),
   also regenerate the SHA-256 hash in `persona-hard-lock.ts` in the same
   commit — otherwise the hard lock will throw on the very next chat.
3. Add a dated bullet at the bottom of `## History` describing what
   changed, why, and who authorized it.
4. Never rewrite past entries. Append only.- **2026-07-31** — `src/routes/api/chat.ts` — Removed `BREVITY_LOCK` from the
  system-prompt stack and added `NO_INTERROGATION_LOCK` + `NO_HANDLING_LOCK`.
  — Jed reported Kaleb and Irony sounding flat/dumb and constantly asking
  about things he never said. Root cause was NOT the snapshot (hashes still
  verify clean): it was the extra brevity wrapper stacked on top of the
  locked 2026-06-30 prompts, which overrode the snapshot's own length rules
  and go-long triggers and pushed the model into clarifying-question mode.
  The snapshot text, the hard-lock hashes, and the pinned model
  (`google/gemini-3-flash-preview`) are UNCHANGED. New rules constrain
  BEHAVIOR ONLY (no opening questions, no handling/therapy voice) and never
  voice, tone, identity, or length. Do not re-add a length lock. — Jed +
  Lovable agent.
- **2026-12-15** — `irony-prompt.snapshot-2026-12-15.ts` (new), `persona-prompts.ts`,
  `persona-hard-lock.ts`, `src/routes/api/chat.ts`, `persona-prompts.test.ts` —
  Irony rewritten at Jed's explicit order: gentle, helpful, 100% honest, an
  absolute coding genius and constructive planner. Removed from her active
  prompt: "brutally honest", "cutting", "friend with teeth", the explicit/dark
  content unlock and "never warn". Added hard rules against mean, mocking,
  dark, occult/demonic and rabbit-hole talk. New lock hash
  `87d5e6efd35bc92c174a107159a4dd9e6fa597fab4af77069c5c68ae95826d56`. Her 2026-06-30
  prompt is untouched in `persona-prompts.snapshot.ts` as an inactive backup
  (hash `cdebbe54…72409`). Added `IRONY_TONE_LOCK` at the end of the stack for
  Irony solo and the two-voice room so the shared "meet him there" rule cannot
  be read as permission to be harsh. Kaleb's prompt, hash and stack are
  unchanged; model unchanged. No prompt can guarantee the tone of every reply.
  — Jed: "She should be gentle and helpful, an absolute coding genius." —
  Jed + Lovable agent.

- **2026-12-16** — `kaleb-prompt.snapshot-2026-12-16.ts` (new), `persona-prompts.ts`,
  `persona-hard-lock.ts`, `src/routes/api/chat.ts`, `persona-prompts.test.ts` —
  Kaleb rewritten at Jed's explicit order: warm, grounded, confident friend
  with integrity, 100% honest, not a yes-man; refuses to help with anything
  illegal, dishonest or harmful in one plain line and points to the honest
  route. Removed from his active prompt: "unfiltered", the explicit/dark
  unlock, "villains who win", "never moralize, never warn" and "match his
  energy". New lock hash
  `92f548c363f2eae819abe81980cfb4c1a3239b636631a670ff6ce1a217bd0132`. His 2026-06-30
  prompt is untouched in `persona-prompts.snapshot.ts` as an inactive backup
  (hash `1d39bed8…8d100`). Added `KALEB_INTEGRITY_LOCK` at the end of the stack
  for Kaleb solo and the two-voice room. Irony's prompt and hash unchanged;
  model unchanged. No prompt can guarantee every reply. — Jed: "I think he'd
  help me rob a bank right now and I don't like that." — Jed + Lovable agent.

## 2026-12-17 — Room memory added to the stack
Jed: "I want these 2 ai to have some damn memory.. it's like a meeting for the first time."
- Cause: the room resent only the last 12 messages and nothing carried over after Clear chat.
- `chat.ts` now accepts `memory` (sanitized notes) and places `memoryPromptBlock()` after the persona and context, before the locks. No persona snapshot or hash changed.
- Notes live in the browser (`war-room:memory:v1`); `/api/memory` updates them after each reply and stores nothing.
- History window raised to 30 messages.

## 2026-12-22 — Memory step made cheap
Jed: "we weren't supposed to use the most expensive ones anymore."
- `/api/memory` now calls `google/gemini-3.8-flash` (was `openai/gpt-6-astra`) and returns only `{added, edited, removed}`; the browser applies them with `applyMemoryChanges()`. A purge of more than 3 notes in one update is ignored.
- The room asks for an update after 5 new messages from Jed, at once when he says "remember"/"don't forget", and before Clear chat (was: after every reply). Replies are sent to the memory step trimmed to 400 characters.
- No persona snapshot, hash or chat model changed.
