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

---

## How to add an entry (for the agent)

1. Make the code change.
2. If it touched `persona-prompts.snapshot.ts` (the actual voice text),
   also regenerate the SHA-256 hash in `persona-hard-lock.ts` in the same
   commit — otherwise the hard lock will throw on the very next chat.
3. Add a dated bullet at the bottom of `## History` describing what
   changed, why, and who authorized it.
4. Never rewrite past entries. Append only.