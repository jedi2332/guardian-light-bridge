## Plan: get the War Room voices back

1. **Keep all War Room data untouched**
   - Do not change the IndexedDB/localStorage message keys.
   - Do not clear, migrate, or rewrite saved chats/drafts.

2. **Fix the voice provider priority**
   - Keep ElevenLabs as the primary voice path for Kaleb, Irony, and Vee.
   - Use the already-linked ElevenLabs connection in this project.
   - Make the app clearly fail over only when ElevenLabs truly cannot respond, not silently default to the generic Ash/Sage/Coral fallback.

3. **Expose the real failure instead of hiding it**
   - Update `/api/tts` so if ElevenLabs is missing, blocked, or rejecting the locked voice/model/settings, the response identifies that provider failure.
   - Keep Lovable AI fallback available, but label it as fallback so it is obvious when it is not the locked persona voice.

4. **Make Room playback smoother**
   - For “The Room,” keep the Kaleb → Irony → Vee sequence.
   - Preload/generate the next voice clip while the current one plays where safe, so the handoff feels faster.
   - Preserve the existing stop/retry controls.

5. **Add a last-ditch browser voice only if both paid voice paths fail**
   - If ElevenLabs and Lovable AI both fail, use browser speech synthesis so Jed is never left silent while driving.
   - Mark it clearly as emergency fallback, not the real persona voice.

6. **Verify the actual endpoint path**
   - Call `/api/tts` directly for Kaleb, Irony, and Vee with short text.
   - Confirm the response is playable audio and check the provider header so we know whether it is ElevenLabs or fallback.
   - Then verify the Room button plays the three voices in order.

## Technical notes

- Main files: `src/routes/api/tts.ts` and `src/components/war-room.tsx`.
- No schema/database changes.
- No persona prompt changes.
- No storage key changes.
- No edits to the locked Kaleb/Irony prompt snapshots.