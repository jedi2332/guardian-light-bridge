## Plan: let the War Room accept videos without refresh loops or credit waste

1. **Keep chat data untouched**
   - Do not clear, migrate, or rewrite Jed’s saved messages/drafts.
   - Keep the current IndexedDB + localStorage persistence intact.

2. **Fix video upload behavior in the composer**
   - Update the attachment pipeline so video/audio files are accepted as local attachments, previewable in the room, and removable before send.
   - Prevent large video files from being converted into huge base64 payloads that can freeze the browser or trigger refreshes.
   - Keep videos out of the AI chat request body so uploading a clip does not burn chat/voice credits or overload `/api/chat`.

3. **Make uploaded videos survive the current session safely**
   - Store local video attachment object URLs for immediate playback in the room.
   - Persist only safe metadata in chat history, not the full video bytes, so refreshes stay fast and storage doesn’t blow up.
   - Show a clear in-room attachment line when a video was attached but cannot be rehydrated after a browser refresh.

4. **Add guardrails for stressful-night reliability**
   - Add file-size/type validation with a calm error message instead of a crash/refresh.
   - Preserve the draft text before upload/send/unload.
   - Keep the existing mute/voice toggle behavior untouched.

5. **Verify without using AI/voice credits**
   - Use a local browser test with a dummy video file attached through the file input.
   - Confirm the room stays on screen, the draft remains, the video shows in the composer, and no `/api/chat` or `/api/tts` request fires until Jed intentionally sends a message.
   - Confirm `/index` and `/` both still load the War Room.