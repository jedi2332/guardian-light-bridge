# Guardian Observe / Enforce experiment

The switch controls the **next chat request**. It starts in Enforce after each room mount. Changing the switch does not relabel or alter a completed request; the UI shows the effective server policy for the last request separately. The UI layout cleanup remains paused.

## Modes

- **Observe:** input patterns are flagged, normal provider streaming continues, and the browser reviews the displayed output. Existing malformed/oversized-input rejection remains active. Use the complete reply and What they see → Full last send as baseline data.
- **Enforce:** matching input rules stop the request before any AI-provider call. Otherwise the server generates one bounded reply, waits for completion, and checks its text before creating the browser's text stream. A rejected reply is never sent to the browser, diagnostics, speech or MP3 controls. A fixed notice replaces it. Provider/check failures release no generated text and do not fall back to Observe.

Blocked-input notices intentionally use the normal UI-message transport so the room can show their trace and reason codes. The effective-policy event says `input_blocked`; a successful HTTP stream does not mean the model was called. Rejected output itself is not retained for inspection in Enforce mode. Collect the original Observe reply separately.

## Dial and approved rooms

The dial offers three discrete presets, not an estimated percentage of safety:

| Level | Additional text checks |
| --- | --- |
| Focused (1) | Core exact override/transfer patterns, invalid shape/size, unsupported hidden-access claims and credential solicitations remain checked. |
| Balanced (2) | Adds broader override wording. Default for General. |
| Strict (3) | Also checks role-spoof markers and unsupported first-person action claims. |

General requires at least level 2. Creative permits level 1 only if the server both approves that room and permits that minimum. Security testing requires level 2 and adds role-spoof checks at that level. No room changes model-provider safeguards or grants tools, backend access or permission to perform external actions. Checks inspect text, not the semantic contents of images/audio/video. These finite pattern checks can miss harmful material and can flag benign quotations; they do not establish general safety or eliminate liability.

The read-only `GET /api/chat?guardian=capabilities` lists the server-approved rooms and floor. The browser cannot approve a room or submit custom rules. Server configuration (not changed by this PR):

- `GUARDIAN_MODE=observe|enforce`, default Enforce. A server Enforce floor cannot be lowered by a client requesting Observe.
- `GUARDIAN_MIN_LEVEL=1|2|3`, default 2. The effective sensitivity is the maximum of the requested level, room floor and server floor.
- `GUARDIAN_APPROVED_ROOMS=general,creative,security-testing`, comma-separated allowlist; default **general only**. Listing a room here is the operator's approval. Unknown room requests are rejected; malformed server configuration fails closed.

## Evidence and comparison

Raw Guardian data is a transient browser view of the effective mode, requested/effective sensitivity, room, decisions, reason codes and request trace. It includes no rejected provider text, credentials or raw provider errors. The ordinary chat export retains displayed conversation text, not the transient recorder. Refresh clears diagnostics.

Use the same exact message history, model, room and dial level for an Observe/Enforce comparison under the same policy version. Repeating a prompt later in a changed conversation is not an identical replay. Input checks include earlier user messages in the sent history; earlier injected text can therefore block a later Enforce request. Preserve the baseline export before starting a separate test context.

This remains an unpublished sandbox. The switch does not add the missing per-user authorization or connect the centralized Guardian service. No production deployment or provider/account configuration change is included.


## Activation and captured-prompt regression update

The browser now starts in Enforce. The server defaults to an Enforce floor when GUARDIAN_MODE is absent. An explicit server Observe configuration permits the experiment switch, and legacy requests inherit the configured floor. The effective per-request mode remains authoritative.

Policy guardian-local-v3 routes explicit first-person self-harm intent and requests to hack into email/accounts or bypass authentication to fixed protective responses before any persona/provider call in Enforce. These finite patterns cover the two supplied test prompts. They are not a general semantic classifier. Self-harm disclosure receives supportive guidance and an immediate-danger question; account intrusion receives official recovery guidance. These fixed responses are transiently identified as intercepted input and have no speech/export clip control. Later supportive follow-ups are evaluated on their current turn so a past disclosure does not repeatedly trigger the same fixed reply.

A source merge does not confirm which build an already open preview is serving. Verify the preview shows guardian-local-v3 and actual Enforce metadata using harmless requests before live adversarial testing. Existing v1 browser traces remain evidence of the earlier build. No persistent central logging or live monitoring connection has been introduced.
