import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Streamdown } from "streamdown";
import { Anchor, Brain, Check, ChevronDown, Copy, Download, Eye, FileText, Flame, Link2, Menu as MenuIcon, Mic, MicOff, Paperclip, Sparkles, Trash2, Upload, Users, Volume2, VolumeX, X } from "lucide-react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputHeader,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputTools,
  PromptInputButton,
  PromptInputSubmit,
  PromptInputProvider,
  usePromptInputController,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { FreeVoiceControls } from "@/components/free-voice-controls";
import { AI_VOICE_PROVIDER, aiVoiceCachePrefix, loadAiVoicePreferences } from "@/lib/back-room/ai-voice";
import { AiVoiceControls } from "@/components/ai-voice-controls";
import { MemoryPanel } from "@/components/memory-panel";
import {
  loadRoomMemory,
  ROOM_MEMORY_SEEN_KEY,
  applyMemoryChanges,
  memoryUpdateDue,
  sanitizeMemoryChanges,
  saveRoomMemory,
  type MemoryTurn,
} from "@/lib/back-room/room-memory";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { isSendPayload, type SendPayload } from "@/lib/back-room/send-payload";
import { downloadBlob, downloadFromUrl, downloadText } from "@/lib/downloadFile";
import { mergeSavedMessages } from "@/lib/room-recovery";
import type { GuardianRun, GuardianStatus } from "@/lib/guardian-controls";
import { playRoomAudio, primeRoomAudio } from "@/lib/back-room/room-audio";
import {
  CALEB_VOICE_KEY,
  CALEB_VOICE_OPTIONS,
  isCalebVoice,
  isSpeechMode,
  SPEECH_MODEL_KEY,
  legacyVoiceCachePrefixes,
  loadSpeechPreferences,
  voiceCachePrefix,
  type SpeechPreferences,
} from "@/lib/back-room/speech-options";
import {
  VOICE_ENGINE_KEY,
  isVoiceEngine,
  loadVoiceEngine,
  saveVoiceEnginePick,
  speakWithBrowser,
  speechChunks,
  type VoiceEngine,
} from "@/lib/back-room/browser-voice";

type PersonaKey = "room" | "kaleb" | "irony";

const PERSONAS: Record<
  PersonaKey,
  { name: string; tag: string; icon: typeof Flame; ring: string; chip: string; blurb: string; textClass: string }
> = {
  room: {
    name: "The Room",
    tag: "Both voices",
    icon: Users,
    ring: "ring-white/40",
    chip: "bg-[image:var(--gradient-brand)] text-foreground",
    blurb: "Kaleb and Irony weigh in together.",
    textClass: "text-foreground",
  },
  kaleb: {
    name: "Kaleb",
    tag: "Steady Brother",
    icon: Anchor,
    ring: "ring-persona-kaleb",
    chip: "bg-persona-kaleb text-foreground",
    blurb: "Grounded. Protective. The logic and the floor.",
    textClass: "text-persona-kaleb",
  },
  irony: {
    name: "Irony",
    tag: "Gentle & Sharp",
    icon: Flame,
    ring: "ring-persona-irony",
    chip: "bg-persona-irony text-foreground",
    blurb: "Gentle. Honest. Coding and planning partner.",
    textClass: "text-persona-irony",
  },
};

const STORAGE_KEY = "war-room:messages:v1";
const DRAFT_KEY = "war-room:draft:v1";
const PERSONA_KEY = "war-room:persona:v1";
const MESSAGE_PERSONAS_KEY = "war-room:message-personas:v1";
const VOICES_KEY = "war-room:voices-on:v1";
const VOICES_PREF_VERSION_KEY = "war-room:voices-pref-version:v1";
const VOICES_PREF_VERSION = "2";
const DB_NAME = "war-room-persistence";
const DB_STORE = "state";
const DB_MESSAGES_KEY = "messages";
const INLINE_ATTACHMENT_LIMIT = 120_000;
const INLINABLE_EXTENSIONS = new Set([
  ".sql",
  ".json",
  ".md",
  ".txt",
  ".bin",
  ".dat",
  ".log",
  ".dump",
  ".hex",
  ".raw",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".csv",
  ".yml",
  ".yaml",
  ".html",
  ".css",
  ".xml",
  ".toml",
]);

/** True only with a mouse and real keyboard; touch screens open a keyboard on focus. */
function wantsAutoFocus(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

function loadMessages(): UIMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.messages)) {
      return parsed.messages as UIMessage[];
    }
    return Array.isArray(parsed) ? (parsed as UIMessage[]) : [];
  } catch {
    return [];
  }
}

function saveDraftNow(value: string) {
  if (typeof window === "undefined") return;
  try {
    if (value.length === 0) {
      window.localStorage.removeItem(DRAFT_KEY);
    } else {
      window.localStorage.setItem(DRAFT_KEY, value);
    }
  } catch {
    /* storage unavailable */
  }
}

function loadDraft(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(DRAFT_KEY) ?? "";
}

function loadPersona(): PersonaKey {
  if (typeof window === "undefined") return "room";
  const raw = window.localStorage.getItem(PERSONA_KEY);
  return raw && raw in PERSONAS ? (raw as PersonaKey) : "room";
}

function loadVoicePreference(): boolean {
  if (typeof window === "undefined") return true;
  // Default ON like Jed asked. The last build forcibly wrote "0", so ignore
  // that stale value once; after this version marker exists, Jed's toggle wins.
  if (window.localStorage.getItem(VOICES_PREF_VERSION_KEY) !== VOICES_PREF_VERSION) return true;
  return window.localStorage.getItem(VOICES_KEY) !== "0";
}

type CachedVoiceClip = { blob: Blob; provider: string | null };

const MAX_VOICE_CACHE_ITEMS = 36;
const voiceClipMemory = new Map<string, CachedVoiceClip>();
const voiceClipRequests = new Map<string, { promise: Promise<CachedVoiceClip>; signal?: AbortSignal }>();

// The 2,500-character cap protects ElevenLabs credits only. The free phone voice
// and the Lovable AI voice read the whole reply (Jed, 2026-12-16).
function cleanVoiceText(text: string, capped = true): string {
  const clean = text
    .replace(/\[SFX:[^\]]*\]/gi, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    // Never speak the speaker's name label ("Kaleb:", "Irony:") — gold standard duo rule.
    .replace(/(^|\n)[ \t>#*_-]*(?:Kaleb|Caleb|Irony|Sophie)(?:\s*\([^)\n]*\))?\s*:\s*/gi, "$1")
    .replace(/[*_`>#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return capped ? clean.slice(0, 2500) : clean;
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    return encodeURIComponent(input.slice(0, 500));
  }
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function voiceCacheKeys(
  persona: "kaleb" | "irony",
  text: string,
  preferences: SpeechPreferences = loadSpeechPreferences(),
): Promise<string[]> {
  const hash = await sha256Hex(cleanVoiceText(text));
  return [
    voiceCachePrefix(persona, preferences),
    ...legacyVoiceCachePrefixes(persona, preferences),
  ].map((prefix) => `${prefix}:${hash}`);
}

function rememberVoiceClip(key: string, clip: CachedVoiceClip) {
  if (voiceClipMemory.has(key)) voiceClipMemory.delete(key);
  voiceClipMemory.set(key, clip);
  while (voiceClipMemory.size > MAX_VOICE_CACHE_ITEMS) {
    const oldest = voiceClipMemory.keys().next().value;
    if (!oldest) break;
    voiceClipMemory.delete(oldest);
  }
}

async function readCachedVoiceClip(key: string): Promise<CachedVoiceClip | null> {
  const memory = voiceClipMemory.get(key);
  if (memory) return memory;
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await openPersistenceDb();
    const stored = await new Promise<{ blob?: Blob; provider?: string | null } | null>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readonly");
      const request = tx.objectStore(DB_STORE).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
    if (stored?.blob instanceof Blob) {
      const clip = { blob: stored.blob, provider: stored.provider ?? null };
      rememberVoiceClip(key, clip);
      return clip;
    }
  } catch {
    /* audio cache unavailable */
  }
  return null;
}

async function writeCachedVoiceClip(key: string, clip: CachedVoiceClip): Promise<void> {
  rememberVoiceClip(key, clip);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("war-room:voice-cached", { detail: key }));
  }
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await openPersistenceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(
        { blob: clip.blob, provider: clip.provider, createdAt: Date.now() },
        key,
      );
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    /* audio cache unavailable */
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function isAutoplayBlockedError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "NotAllowedError";
}

async function getVoiceClip(
  persona: "kaleb" | "irony",
  text: string,
  signal?: AbortSignal,
  preferences: SpeechPreferences = loadSpeechPreferences(),
): Promise<CachedVoiceClip> {
  signal?.throwIfAborted();
  const clean = cleanVoiceText(text);
  if (!clean) throw new Error("No speakable text");
  const [key, ...legacyKeys] = await voiceCacheKeys(persona, clean, preferences);
  for (const candidateKey of [key, ...legacyKeys]) {
    const cached = await readCachedVoiceClip(candidateKey);
    signal?.throwIfAborted();
    if (cached?.provider === "elevenlabs") return cached;
  }
  const existing = voiceClipRequests.get(key);
  if (existing && !existing.signal?.aborted) return existing.promise;

  const request = fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ persona, text: clean, ...preferences }),
    signal,
  })
    .then(async (res) => {
      if (res.headers.get("X-Voice-Available") === "false") {
        throw new Error("Branded voice unavailable; no substitute voice will play.");
      }
      if (!res.ok) throw new Error(await res.text().catch(() => `HTTP ${res.status}`));
      const blob = await res.blob();
      if (!(await isPlayableVoiceBlob(blob))) throw new Error("No playable voice audio returned");
      const audioBlob = blob.type.includes("audio") ? blob : new Blob([blob], { type: "audio/mpeg" });
      const provider = res.headers.get("X-Voice-Provider");
      if (provider !== "elevenlabs") throw new Error("Branded voice unavailable; no substitute voice will play.");
      const clip = { blob: audioBlob, provider };
      await writeCachedVoiceClip(key, clip);
      return clip;
    })
    .finally(() => {
      if (voiceClipRequests.get(key)?.promise === request) voiceClipRequests.delete(key);
    });

  voiceClipRequests.set(key, { promise: request, signal });
  return request;
}

// ElevenLabs speech is made only while ElevenLabs is the voice Jed picked, so
// Free and Lovable AI never spend ElevenLabs credits, MP3 downloads included.
function brandedSpeechPicked(): boolean {
  return loadVoiceEngine() === "elevenlabs";
}

// A clip that was already made earlier; never asks the provider for a new one.
async function getSavedBrandedClip(
  persona: "kaleb" | "irony",
  text: string,
): Promise<CachedVoiceClip | null> {
  const clean = cleanVoiceText(text);
  if (!clean) return null;
  for (const key of await voiceCacheKeys(persona, clean)) {
    const cached = await readCachedVoiceClip(key);
    if (cached?.provider === "elevenlabs") return cached;
  }
  return null;
}

const MP3_NEEDS_ELEVENLABS = "MP3 needs ElevenLabs — pick it under Voice";

// Lovable AI voice. The request is not tied to the Stop button: a clip that was
// started is finished and saved, so it is never made (and billed) twice.
async function getAiVoiceClip(
  persona: "kaleb" | "irony",
  text: string,
  signal?: AbortSignal,
): Promise<CachedVoiceClip> {
  signal?.throwIfAborted();
  const clean = cleanVoiceText(text);
  if (!clean) throw new Error("No speakable text");
  const voice = loadAiVoicePreferences()[persona];
  const key = `${aiVoiceCachePrefix(persona, voice)}:${await sha256Hex(clean)}`;
  const cached = await readCachedVoiceClip(key);
  signal?.throwIfAborted();
  if (cached?.provider === AI_VOICE_PROVIDER) return cached;
  let pending = voiceClipRequests.get(key)?.promise;
  if (!pending) {
    const request: Promise<CachedVoiceClip> = fetch("/api/ai-voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ persona, text: clean, voice }),
    })
      .then(async (res) => {
        if (!res.ok || res.headers.get("X-Voice-Available") === "false") {
          throw new Error("Lovable AI voice unavailable");
        }
        const blob = await res.blob();
        if (!(await isPlayableVoiceBlob(blob))) throw new Error("No playable voice audio returned");
        const clip = {
          blob: blob.type.includes("audio") ? blob : new Blob([blob], { type: "audio/wav" }),
          provider: AI_VOICE_PROVIDER,
        };
        await writeCachedVoiceClip(key, clip);
        return clip;
      })
      .finally(() => {
        if (voiceClipRequests.get(key)?.promise === request) voiceClipRequests.delete(key);
      });
    voiceClipRequests.set(key, { promise: request });
    pending = request;
  }
  if (!signal) return pending;
  const shared = pending;
  return new Promise<CachedVoiceClip>((resolve, reject) => {
    const abort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", abort, { once: true });
    shared.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

async function isPlayableVoiceBlob(blob: Blob): Promise<boolean> {
  if (blob.size === 0) return false;
  if (blob.type.includes("audio")) return true;
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const ascii = String.fromCharCode(...header);
  return (
    ascii.startsWith("ID3") ||
    ascii.startsWith("RIFF") ||
    ascii.startsWith("OggS") ||
    ascii.startsWith("fLaC") ||
    (header[0] === 0xff && (header[1] & 0xe0) === 0xe0)
  );
}

// Lovable AI speech is made a few sentences at a time, so the first sound comes
// in a couple of seconds instead of after the whole reply, and no single
// request runs long enough to be cut off. The next piece is made while one plays.
const AI_VOICE_CHUNK_CHARS = 300;
const AI_VOICE_NOT_ARRIVED = "Lovable voice didn't arrive — tap to retry";
const PHONE_HELD_SOUND = "Your phone held the sound — tap to play";

async function playAiVoice(
  persona: "kaleb" | "irony",
  text: string,
  signal: AbortSignal,
  onPlaying: () => void,
): Promise<void> {
  const chunks = speechChunks(cleanVoiceText(text, false), AI_VOICE_CHUNK_CHARS);
  let next: Promise<CachedVoiceClip> | null = null;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    if (!chunk) continue;
    signal.throwIfAborted();
    const clip: Promise<CachedVoiceClip> = next ?? getAiVoiceClip(persona, chunk, signal);
    const following = chunks[i + 1];
    next = following ? getAiVoiceClip(persona, following, signal) : null;
    if (next) void next.catch(() => undefined);
    const { blob } = await clip;
    signal.throwIfAborted();
    onPlaying();
    await playRoomAudio(blob, signal);
  }
}

function stopAllVoicePlayback() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("war-room:voice-stop"));
  window.speechSynthesis?.cancel();
}

function formatChatForCopy(messages: UIMessage[]): string {
  const lines: string[] = [];
  lines.push("WAR ROOM TRANSCRIPT");
  lines.push(`Date: ${new Date().toLocaleString()}`);
  lines.push("");

  for (const m of messages) {
    const text = m.parts
      .filter((p) => p.type === "text")
      .map((p) => (p as { text: string }).text)
      .join("\n")
      .trim();
    if (!text) continue;

    if (m.role === "user") {
      lines.push(`Jed: ${text}`);
    } else {
      const firstLine = text.split("\n")[0].trim();
      const nameMatch = firstLine.match(/^(Kaleb|Irony|Vee):/);
      const label = nameMatch ? nameMatch[1] : "Assistant";
      lines.push(`${label}: ${text}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

// Gateway 413 guard: cap outbound payload so a giant paste (or long history)
// never overloads the upstream. Keep the last N turns, cap per-part and total
// text, and drop huge inline data-URL file parts.
// Older messages are carried by the room memory notes instead of being resent.
const MAX_HISTORY_MESSAGES = 30;

/**
 * Plain text of the given messages, for the memory update only. Replies are
 * kept short: they are only there so Jed's answers make sense.
 */
function memoryTurns(messages: UIMessage[]): MemoryTurn[] {
  const turns: MemoryTurn[] = [];
  for (const message of messages) {
    if (message.role !== "user" && message.role !== "assistant") continue;
    const text = message.parts
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("\n")
      .trim()
      .slice(0, message.role === "user" ? 3_000 : 400);
    if (text) turns.push({ role: message.role, text });
  }
  return turns.slice(-60);
}
const MAX_TEXT_PART_CHARS = 40_000;
const MAX_TOTAL_CHARS = 120_000;
const TRUNCATION_NOTICE = "\n\n…[trimmed to keep the gateway from choking]";

function trimForGateway(messages: UIMessage[]): UIMessage[] {
  const recent = messages.slice(-MAX_HISTORY_MESSAGES);
  const lastIndex = recent.length - 1;
  let budget = MAX_TOTAL_CHARS;
  const trimmed: UIMessage[] = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const m = recent[i];
    const isCurrentTurn = i === lastIndex; // last user message must ship intact
    const parts = m.parts
      .map((part) => {
        if (part.type === "text") {
          const text = (part as { text: string }).text ?? "";
          const capped =
            text.length > MAX_TEXT_PART_CHARS
              ? text.slice(0, MAX_TEXT_PART_CHARS) + TRUNCATION_NOTICE
              : text;
          const allowed = Math.max(0, Math.min(capped.length, budget));
          budget -= allowed;
          const finalText =
            allowed < capped.length ? capped.slice(0, allowed) + TRUNCATION_NOTICE : capped;
          return { ...part, text: finalText };
        }
        if (part.type === "file" && isHeavyMedia(part as FileUIPart)) {
          // Video/audio stays local in the room. Never ship blob URLs or big
          // media bytes to the chat gateway — that's what causes lockups and
          // credit-wasting retries.
          return null;
        }
        if (part.type === "file" && !isCurrentTurn) {
          // Nuke stale inline attachments from prior turns — keep the memory
          // (filename + mediaType) but drop the huge base64 payload so a
          // fresh single image doesn't ride behind a bloated history.
          const url = (part as { url?: string }).url;
          if (typeof url === "string" && url.startsWith("data:")) {
            return { ...part, url: "" };
          }
        }
        return part;
      })
      .filter(Boolean);
    trimmed.unshift({ ...m, parts: parts as UIMessage["parts"] });
    if (budget <= 0) break;
  }
  // Drop any prior-turn file parts whose url got zeroed — the model can't
  // read them anyway, and leaving empty image_url entries makes some
  // providers 400. The filename memory survives inside the text parts.
  return trimmed.map((m, idx) => {
    if (idx === trimmed.length - 1) return m;
    return {
      ...m,
      parts: m.parts.filter(
        (p) => !(p.type === "file" && !(p as { url?: string }).url),
      ) as UIMessage["parts"],
    };
  });
}

function compactMessages(messages: UIMessage[]): UIMessage[] {
  return messages.map((message) => ({
    ...message,
    parts: message.parts.map((part) => {
      if (part.type !== "file") return part;
      if (isHeavyMedia(part as FileUIPart)) {
        return { ...part, url: "" };
      }
      if (typeof part.url === "string" && part.url.startsWith("data:") && part.url.length > 2_000) {
        return { ...part, url: "" };
      }
      return part;
    }),
  }));
}

function openPersistenceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readPersistedMessages(): Promise<UIMessage[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  const db = await openPersistenceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const request = tx.objectStore(DB_STORE).get(DB_MESSAGES_KEY);
    request.onsuccess = () => {
      const value = request.result;
      if (value && typeof value === "object" && Array.isArray(value.messages)) {
        resolve(value.messages as UIMessage[]);
        return;
      }
      resolve(Array.isArray(value) ? (value as UIMessage[]) : []);
    };
    request.onerror = () => { db.close(); reject(request.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
    tx.oncomplete = () => db.close();
  });
}

async function writePersistedMessages(messages: UIMessage[]): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  const db = await openPersistenceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).put({ messages, updatedAt: Date.now() }, DB_MESSAGES_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

async function clearPersistedMessages(): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  const db = await openPersistenceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).delete(DB_MESSAGES_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function WarRoom() {
  const initialRef = useRef<UIMessage[] | null>(null);
  if (initialRef.current === null) initialRef.current = loadMessages();
  const initialDraftRef = useRef<string | null>(null);
  if (initialDraftRef.current === null) initialDraftRef.current = loadDraft();

  const [persona, setPersona] = useState<PersonaKey>(() => loadPersona());
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [persistenceReady, setPersistenceReady] = useState(false);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState("");
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  // What Kaleb and Irony remember between conversations; kept in this browser.
  const [showMemory, setShowMemory] = useState(false);
  const [memoryNotes, setMemoryNotes] = useState<string[]>([]);
  const memoryRef = useRef<string[]>([]);
  const memoryQueueRef = useRef<Promise<void>>(Promise.resolve());
  const changeMemory = (next: string[]) => {
    memoryRef.current = saveRoomMemory(next);
    setMemoryNotes(memoryRef.current);
  };
  useEffect(() => {
    memoryRef.current = loadRoomMemory();
    setMemoryNotes(memoryRef.current);
  }, []);
  const [lastPayload, setLastPayload] = useState<SendPayload | null>(null);
  const [voicesOn, setVoicesOn] = useState<boolean>(() => loadVoicePreference());
  // Load the engine first: Jed's approved post-reset return also restores Turbo.
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>(loadVoiceEngine);
  const [speechPreferences, setSpeechPreferences] = useState(loadSpeechPreferences);
  const speechKey = `${voiceEngine}:${speechPreferences.mode}:${speechPreferences.calebVoice}`;
  const changeVoiceEngine = (next: VoiceEngine) => {
    stopAllVoicePlayback();
    setAutoVoiceMessageId(null);
    saveVoiceEnginePick(next);
    setVoiceEngine(next);
  };
  const changeSpeechPreferences = (next: SpeechPreferences) => {
    stopAllVoicePlayback();
    setAutoVoiceMessageId(null);
    window.localStorage.setItem(SPEECH_MODEL_KEY, next.mode);
    window.localStorage.setItem(CALEB_VOICE_KEY, next.calebVoice);
    setSpeechPreferences(next);
  };
  const [messagePersonas, setMessagePersonas] = useState<Record<string, PersonaKey>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(MESSAGE_PERSONAS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, PersonaKey>) : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOICES_PREF_VERSION_KEY, VOICES_PREF_VERSION);
      window.localStorage.setItem(VOICES_KEY, voicesOn ? "1" : "0");
      if (!voicesOn) stopAllVoicePlayback();
    }
  }, [voicesOn]);
  useEffect(() => {
    if (!voicesOn) return;
    window.addEventListener("pointerdown", primeRoomAudio, { passive: true });
    window.addEventListener("touchend", primeRoomAudio, { passive: true });
    window.addEventListener("keydown", primeRoomAudio);
    return () => {
      window.removeEventListener("pointerdown", primeRoomAudio);
      window.removeEventListener("touchend", primeRoomAudio);
      window.removeEventListener("keydown", primeRoomAudio);
    };
  }, [voicesOn]);
  const personaRef = useRef(persona);
  const autoVoicePrimedRef = useRef(false);
  const spokenAssistantIdsRef = useRef<Set<string>>(new Set());
  const [autoVoiceMessageId, setAutoVoiceMessageId] = useState<string | null>(null);
  useEffect(() => {
    personaRef.current = persona;
    if (typeof window !== "undefined") window.localStorage.setItem(PERSONA_KEY, persona);
  }, [persona]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: {
            ...body,
            messages: trimForGateway(messages as UIMessage[]),
            persona: personaRef.current,
            memory: memoryRef.current,
          },
        }),
      }),
    []
  );

  // Retain server release status only to avoid voicing a blocked reply.
  const [guardianRun, setGuardianRun] = useState<GuardianRun | null>(null);
  // Read from the server when the menu opens; the browser cannot change it.
  const [guardianState, setGuardianState] = useState<GuardianStatus | "unknown" | null>(null);
  const loadGuardianState = useCallback(() => {
    fetch("/api/chat?guardian=capabilities", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: unknown) => {
        const enabled = (d as { enabled?: unknown } | null)?.enabled;
        setGuardianState(
          typeof enabled === "boolean"
            ? {
                enabled,
                status: enabled ? "local_prototype" : "disabled",
                centralizedGateway: "not_connected",
              }
            : "unknown",
        );
      })
      .catch(() => setGuardianState("unknown"));
  }, []);
  const { messages, sendMessage, status, setMessages, error } = useChat({
    id: "war-room",
    messages: initialRef.current,
    transport,
    onData: (part) => {
      if (
        part.type === "data-guardian-mode" &&
        part.data &&
        typeof part.data === "object" &&
        "mode" in part.data &&
        "result" in part.data
      ) {
        const run = part.data as GuardianRun;
        setGuardianRun(run);
      }
      if (part.type === "data-send-payload" && isSendPayload(part.data)) setLastPayload(part.data);
    },
  });
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Tag each assistant message with the persona active when it arrived, so the
  // voice/download buttons stay visible (and use the right voice) even after
  // Jed switches pillars.
  useEffect(() => {
    setMessagePersonas((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const m of messages) {
        if (m.role === "assistant" && !next[m.id]) {
          next[m.id] = personaRef.current;
          changed = true;
        }
      }
      if (!changed) return prev;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(MESSAGE_PERSONAS_KEY, JSON.stringify(next));
        } catch {
          /* storage full — non-fatal */
        }
      }
      return next;
    });
  }, [messages]);

  useEffect(() => {
    let cancelled = false;
    readPersistedMessages()
      .then((stored) => {
        if (cancelled) return;
        if (stored.length > 0) setMessages(mergeSavedMessages(stored, messagesRef.current));
      })
      .catch(() => {
        if (!cancelled) setSaveWarning("Full chat recovery unavailable. Export a backup before leaving.");
      })
      .finally(() => {
        if (!cancelled) setPersistenceReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [setMessages]);

  const latestAssistantMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return messages[i].id;
    }
    return null;
  }, [messages]);

  useEffect(() => {
    if (!persistenceReady) return;
    if (!autoVoicePrimedRef.current) {
      for (const message of messages) {
        if (message.role === "assistant") spokenAssistantIdsRef.current.add(message.id);
      }
      autoVoicePrimedRef.current = true;
      return;
    }
    if (status !== "ready" || !latestAssistantMessageId) return;
    // If voices are OFF, don't mark this reply "spoken" — that way the
    // moment Jed flips the toggle back on, the latest reply auto-fires
    // instead of forcing him to tap the play button under the bubble.
    if (!voicesOn) return;
    if (spokenAssistantIdsRef.current.has(latestAssistantMessageId)) return;
    spokenAssistantIdsRef.current.add(latestAssistantMessageId);
    setAutoVoiceMessageId(latestAssistantMessageId);
  }, [latestAssistantMessageId, messages, persistenceReady, status, voicesOn]);

  // The messages not yet folded into the memory notes. A reply the server held
  // back is never remembered.
  const heldReplyIdsRef = useRef(new Set<string>());
  const pendingMemoryTurns = (): MemoryTurn[] => {
    const all = messagesRef.current;
    const seen = window.localStorage.getItem(ROOM_MEMORY_SEEN_KEY);
    const seenIndex = seen === null ? -1 : all.findIndex((message) => message.id === seen);
    return memoryTurns(all.slice(seenIndex + 1).filter((message) => !heldReplyIdsRef.current.has(message.id)));
  };
  const updateMemory = (turns: MemoryTurn[]) => {
    memoryQueueRef.current = memoryQueueRef.current.then(async () => {
      const sent = memoryRef.current;
      try {
        const response = await fetch("/api/memory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes: sent, turns }),
        });
        if (!response.ok) return;
        const result = (await response.json()) as { updated?: unknown; changes?: unknown };
        // Skip if Jed edited the notes himself while this was running.
        if (result.updated !== true || memoryRef.current !== sent) return;
        memoryRef.current = saveRoomMemory(
          applyMemoryChanges(sent, sanitizeMemoryChanges(result.changes, sent.length)),
        );
        setMemoryNotes(memoryRef.current);
      } catch {
        /* memory stays as it was; the chat is unaffected */
      }
    });
  };

  // Fold anything lasting Jed said into the memory notes, but only once a few
  // new messages from him have piled up or he asked for something to be
  // remembered: each update is a paid AI call.
  useEffect(() => {
    if (typeof window === "undefined" || !persistenceReady) return;
    if (status !== "ready" || !latestAssistantMessageId) return;
    if (window.localStorage.getItem(ROOM_MEMORY_SEEN_KEY) === latestAssistantMessageId) return;
    if (guardianRun?.replyId === latestAssistantMessageId && guardianRun.result !== "released") {
      heldReplyIdsRef.current.add(latestAssistantMessageId);
    }
    const turns = pendingMemoryTurns();
    if (!memoryUpdateDue(turns.filter((turn) => turn.role === "user").map((turn) => turn.text))) return;
    try {
      window.localStorage.setItem(ROOM_MEMORY_SEEN_KEY, latestAssistantMessageId);
    } catch {
      return; // without the marker every reload would repeat the update
    }
    updateMemory(turns);
  }, [guardianRun, latestAssistantMessageId, persistenceReady, status]);

  // Persist to IndexedDB, with a compact localStorage backup for instant reloads.
  useEffect(() => {
    if (typeof window === "undefined" || !persistenceReady) return;
    let backupSaved = false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compactMessages(messages)));
      backupSaved = true;
    } catch {
      /* quota */
    }
    // Serialize writes so a slower older snapshot cannot overwrite a newer one.
    persistQueueRef.current = persistQueueRef.current
      .then(() => writePersistedMessages(messages))
      .then(() => setSaveWarning(null))
      .catch(() => setSaveWarning(backupSaved
        ? "Chat text saved in this browser. Full backup unavailable; export before leaving."
        : "Browser storage is full or blocked. Export your chat before leaving."));
  }, [messages, persistenceReady]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const statusRef = useRef(status);
  useEffect(() => { statusRef.current = status; }, [status]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const preserveDraft = () => {
      if (textareaRef.current) saveDraftNow(textareaRef.current.value);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compactMessages(messagesRef.current)));
      } catch { /* Existing history stays intact if storage is unavailable. */ }
    };
    window.addEventListener("pagehide", preserveDraft);
    window.addEventListener("beforeunload", preserveDraft);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") preserveDraft();
    };
    document.addEventListener("visibilitychange", onVisibility);
    // Refresh/close guard — only prompt when there's unsent state so we don't
    // nag on clean navigations. Prevents accidental reload loops from wiping
    // an in-progress message.
    const onBeforeUnloadConfirm = (e: BeforeUnloadEvent) => {
      const draft = textareaRef.current?.value ?? "";
      const streaming = statusRef.current === "streaming" || statusRef.current === "submitted";
      if (draft.trim().length > 0 || streaming) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnloadConfirm);
    return () => {
      window.removeEventListener("pagehide", preserveDraft);
      window.removeEventListener("beforeunload", preserveDraft);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnloadConfirm);
    };
  }, []);
  // Phones: never grab the cursor on our own, or the keyboard covers the chat.
  useEffect(() => {
    if (status === "ready" && wantsAutoFocus()) textareaRef.current?.focus();
  }, [status]);
  const headerRef = useRef<HTMLElement | null>(null);
  const closeHeaderMenus = () => {
    headerRef.current?.querySelectorAll("details[open]").forEach((el) => el.removeAttribute("open"));
  };
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const target = event.target;
      headerRef.current?.querySelectorAll("details[open]").forEach((el) => {
        if (!(target instanceof Node) || !el.contains(target)) el.removeAttribute("open");
      });
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  const handleSubmit = async (msg: PromptInputMessage) => {
    const text = msg.text.trim();
    if (!text && msg.files.length === 0) return;
    if (!wantsAutoFocus()) textareaRef.current?.blur();
    setUploadError(null);
    // Heavy media (video / audio) never goes to the gateway as base64 — it
    // would clog the pipeline and OOM the tab. We keep a text note so the
    // pillars know a clip exists, and strip the file part entirely.
    const heavyMedia = msg.files.filter(isHeavyMedia);
    const lightFiles = msg.files.filter((f) => !isHeavyMedia(f));
    let textWithAttachments = await addInlineAttachmentText(text, lightFiles);
    if (heavyMedia.length > 0) {
      const notes = heavyMedia
        .map((f) => `• ${f.filename ?? "clip"} (${f.mediaType ?? "media"})`)
        .join("\n");
      textWithAttachments = `${textWithAttachments || "Attached a screen recording — can't inline the bytes, but here's the reference:"}\n\n[Heavy media attached, not sent to the model]\n${notes}`;
    }
    const passthroughFiles = [
      ...heavyMedia,
      ...lightFiles.filter((file) => !shouldInlineFile(file)),
    ];
    setGuardianRun(null);
    setLastPayload(null);
    await sendMessage({ text: textWithAttachments, files: passthroughFiles });
  };

  // Each preview/published address is its own browser storage bucket, so the
  // room can look "empty" on one URL and full on another. Export/Import moves
  // the whole conversation (plus who spoke each line) between them.
  const exportRoom = (directDownload = false) => {
    if (typeof window === "undefined") return;
    const backup = JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        messages: compactMessages(messages),
        messagePersonas,
        draft: textareaRef.current?.value ?? loadDraft(),
      },
      null,
      2
    );
    const transcript = formatChatForCopy(messages);
    const payload = `${transcript}\n\n--- MACHINE-READABLE MERGE BACKUP ---\n${backup}`;
    const name = `caleb-war-room-${new Date().toISOString().slice(0, 10)}.txt`;
    const file = new File([payload], name, { type: "text/plain;charset=utf-8" });
    const requestDownload = () => {
      downloadText(payload, name);
      setExportNotice(`Download requested: ${name}. Check your phone’s Downloads folder.`);
    };
    // The phone's save/share sheet must start inside this tap, not after a wait.
    // Forcing a blob download skips the available native handoff in embedded rooms.
    try {
      if (!directDownload && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
        void navigator.share({ files: [file], title: name }).then(() => {
          setExportNotice("Chat handed to your phone’s share options. Saving is handled by your phone.");
        }).catch((error: unknown) => {
          const cancelled = error instanceof Error && error.name === "AbortError";
          setExportNotice(cancelled
            ? "Export cancelled. Your chat is unchanged. Tap Download chat to try a direct save."
            : "Phone sharing unavailable. Tap Download chat to try a direct save.");
        });
      } else {
        requestDownload();
      }
    } catch {
      setExportNotice("Export could not start. Your chat is unchanged. Tap Download chat to try again.");
    }
  };

  const importRoom = async (file: File) => {
    try {
      const fileText = await file.text();
      const backupMarker = "--- MACHINE-READABLE MERGE BACKUP ---";
      const jsonText = fileText.includes(backupMarker)
        ? fileText.slice(fileText.indexOf(backupMarker) + backupMarker.length).trim()
        : fileText;
      const parsed = JSON.parse(jsonText) as {
        messages?: UIMessage[];
        messagePersonas?: Record<string, PersonaKey>;
      };
      const incoming = Array.isArray(parsed.messages) ? parsed.messages : [];
      if (incoming.length === 0) {
        setUploadError("That file had no messages in it.");
        return;
      }
      // Merge, never wipe: existing messages stay, only unseen ids are added.
      const seen = new Set(messages.map((m) => m.id));
      const merged = [...messages, ...incoming.filter((m) => !seen.has(m.id))];
      setMessages(merged);
      if (parsed.messagePersonas) {
        setMessagePersonas((prev) => ({ ...parsed.messagePersonas, ...prev }));
      }
      setUploadError(null);
    } catch {
      setUploadError("Couldn't read that room file.");
    }
  };

  const clearRoom = async () => {
    if (typeof window === "undefined") return;
    const ok = window.confirm(
      "Wipe the whole War Room chat? This can't be undone. What Kaleb and Irony remember about you stays."
    );
    if (!ok) return;
    // Anything Jed said since the last memory update is remembered before the wipe.
    const unsaved = pendingMemoryTurns();
    if (unsaved.some((turn) => turn.role === "user")) updateMemory(unsaved);
    setMessages([]);
    window.localStorage.removeItem(STORAGE_KEY);
    await clearPersistedMessages().catch(() => undefined);
  };

  const active = PERSONAS[persona];
  const isLoading = status === "submitted" || status === "streaming";

  return (
    <div className="flex h-screen min-h-0 min-w-0 flex-col overflow-hidden bg-background text-foreground">
      <OtherAddressNotice empty={messages.length === 0} />
      {showPrompt && (
        <SystemPromptViewer persona={persona} lastPayload={lastPayload} onClose={() => setShowPrompt(false)} />
      )}
      {showMemory && (
        <MemoryPanel notes={memoryNotes} onChange={changeMemory} onClose={() => setShowMemory(false)} />
      )}
      {/* Header */}
      <header ref={headerRef} className="relative z-40 border-b border-border/60 bg-card/40 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl items-center gap-1.5 px-3 py-2 sm:gap-2 sm:px-4">
          <div
            className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl bg-[image:var(--gradient-brand)] text-foreground shadow-[var(--shadow-glow)] sm:grid"
            aria-hidden
          >
            <Flame className="h-4 w-4" />
          </div>
          <div className="hidden shrink-0 text-sm font-semibold text-foreground sm:block">War Room</div>
          <select
            aria-label="Talking to"
            title={active.blurb}
            value={persona}
            onChange={(event) => {
              const next = event.target.value;
              if (next in PERSONAS) setPersona(next as PersonaKey);
            }}
            className={cn(
              "min-h-12 shrink-0 rounded-md border border-border/70 bg-background px-2 text-sm font-semibold",
              active.textClass,
            )}
          >
            {(Object.keys(PERSONAS) as PersonaKey[]).map((key) => (
              <option key={key} value={key} className="text-foreground">
                {PERSONAS[key].name}
              </option>
            ))}
          </select>
          <div className="min-w-0 flex-1" />
          <Button variant="ghost"
            onClick={() => {
              if (!voicesOn) primeRoomAudio();
              setVoicesOn((v) => !v);
            }}
            className={cn(
              "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-md border p-0 transition-colors",
              voicesOn
                ? "border-primary/70 bg-primary/10 text-foreground"
                : "border-border/70 text-foreground hover:border-border hover:text-foreground"
            )}
            aria-label={voicesOn ? "Turn voices off" : "Turn voices on"}
            title={
              voicesOn
                ? "Voices ON — Kaleb & Irony can speak. Click to mute and stop spending."
                : "Voices OFF — new replies will stay silent until you turn this back on."
            }
          >
            {voicesOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
          <details className="min-w-0 sm:relative">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1 rounded-md border border-border/70 px-2.5 text-xs text-foreground [&::-webkit-details-marker]:hidden">
              <span className="truncate">
                Voice: {voiceEngine === "browser" ? "Free" : voiceEngine === "lovable" ? "Lovable AI" : `Paid · ${CALEB_VOICE_OPTIONS[speechPreferences.calebVoice].label.split(" ")[0]}`}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </summary>
            <div className="absolute inset-x-3 top-full z-50 mt-1 flex max-h-[calc(100dvh-9rem)] flex-col gap-3 overflow-y-auto rounded-md border border-border bg-background p-3 text-xs text-foreground shadow-lg sm:inset-x-auto sm:right-0 sm:max-h-[75vh] sm:w-96">
                <label className="flex flex-col gap-1">
                  <span>Speaking with</span>
                  <select
                    aria-label="Voice engine"
                    value={voiceEngine}
                    onChange={(event) =>
                      changeVoiceEngine(isVoiceEngine(event.target.value) ? event.target.value : "browser")
                    }
                    className="min-h-12 rounded border border-border bg-background px-2 text-foreground"
                  >
                    <option value="browser">Free phone voice (no credits)</option>
                    <option value="lovable">Lovable AI voice (uses Lovable credits)</option>
                    <option value="elevenlabs">ElevenLabs (uses credits)</option>
                  </select>
                </label>
                {voiceEngine === "browser" ? (
                  <FreeVoiceControls
                    onChange={() => {
                      stopAllVoicePlayback();
                      setAutoVoiceMessageId(null);
                    }}
                    onUseBranded={() => {
                      changeSpeechPreferences({ ...speechPreferences, mode: "turbo" });
                      changeVoiceEngine("elevenlabs");
                    }}
                    onUseLovable={() => changeVoiceEngine("lovable")}
                  />
                ) : voiceEngine === "lovable" ? (
                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    <p className="font-semibold text-foreground">Lovable AI voice · uses Lovable credits</p>
                    <p className="leading-relaxed text-foreground">
                      Speaks on every screen, including this one. Each reply it voices uses a small amount of Lovable credits, and no ElevenLabs credits. These are stand-in voices, not Sophie or Caleb. Turn Voices off to stop spending.
                    </p>
                    <AiVoiceControls
                      onChange={() => {
                        stopAllVoicePlayback();
                        setAutoVoiceMessageId(null);
                      }}
                    />
                  </div>
                ) : (
                  <>
                    <label className="flex flex-col gap-1">
                      <span>Caleb voice</span>
                      <select
                        aria-label="Caleb voice"
                        value={speechPreferences.calebVoice}
                        onChange={(event) =>
                          changeSpeechPreferences({
                            ...speechPreferences,
                            calebVoice: isCalebVoice(event.target.value) ? event.target.value : "chris",
                          })
                        }
                        className="min-h-12 rounded border border-border bg-background px-2 text-foreground"
                      >
                        {Object.entries(CALEB_VOICE_OPTIONS).map(([value, option]) => (
                          <option key={value} value={value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span>Quality</span>
                      <select
                        aria-label="Speech model"
                        value={speechPreferences.mode}
                        onChange={(event) =>
                          changeSpeechPreferences({
                            ...speechPreferences,
                            mode: isSpeechMode(event.target.value) ? event.target.value : "turbo",
                          })
                        }
                        className="min-h-12 rounded border border-border bg-background px-2 text-foreground"
                      >
                        <option value="original">Eleven v4 (best)</option>
                        <option value="turbo">v4 Turbo (half price)</option>
                        <option value="forge">Fantasy Forge (v4 Turbo)</option>
                      </select>
                    </label>
                    <span>Sophie stays Jessica · bright American</span>
                  </>
                )}
            </div>
          </details>
          <details
            className="relative shrink-0"
            onToggle={(e) => {
              if (e.currentTarget.open) loadGuardianState();
            }}
          >
            <summary
              aria-label="More room tools"
              className="flex h-12 w-12 cursor-pointer list-none items-center justify-center rounded-md border border-border/70 text-foreground [&::-webkit-details-marker]:hidden"
            >
              <MenuIcon className="h-5 w-5" />
            </summary>
            <div className="absolute right-0 top-full z-50 mt-1 flex w-64 flex-col gap-0.5 rounded-md border border-border bg-background p-1.5 text-foreground shadow-lg">
              <Button variant="ghost"
                onClick={() => {
                  closeHeaderMenus();
                  setShowPrompt(true);
                }}
                className="flex h-auto min-h-12 w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm font-normal text-foreground hover:bg-muted hover:text-foreground"
                aria-label="Show the instructions the AI sees"
              >
                <Eye className="h-4 w-4" />
                What they see
              </Button>
              <Button variant="ghost"
                onClick={() => {
                  closeHeaderMenus();
                  setShowMemory(true);
                }}
                className="flex h-auto min-h-12 w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm font-normal text-foreground hover:bg-muted hover:text-foreground"
                aria-label="Show what the AI remembers"
              >
                <Brain className="h-4 w-4" />
                What they remember{memoryNotes.length > 0 ? ` (${memoryNotes.length})` : ""}
              </Button>
              <Button variant="ghost"
                onClick={async () => {
                  const transcript = formatChatForCopy(messages);
                  const ok = await copyTextSafe(transcript);
                  if (ok) {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }
                }}
                className="flex h-auto min-h-12 w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm font-normal text-foreground hover:bg-muted hover:text-foreground"
                aria-label="Copy conversation"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy whole chat"}
              </Button>
              <Button variant="ghost"
                onClick={async () => {
                  const ok = await copyTextSafe(window.location.href);
                  if (ok) {
                    setShared(true);
                    setTimeout(() => setShared(false), 2000);
                  }
                }}
                className="flex h-auto min-h-12 w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm font-normal text-foreground hover:bg-muted hover:text-foreground"
                aria-label="Copy shareable link"
              >
                {shared ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                {shared ? "Link copied" : "Copy room link"}
              </Button>
              <Button variant="ghost"
                onClick={() => {
                  closeHeaderMenus();
                  exportRoom();
                }}
                className="flex h-auto min-h-12 w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm font-normal text-foreground hover:bg-muted hover:text-foreground"
                aria-label="Download room export"
              >
                <Download className="h-4 w-4" />
                Export chat to a file
              </Button>
              <label className="flex min-h-12 w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm font-normal text-foreground hover:bg-muted hover:text-foreground cursor-pointer">
                <Upload className="h-4 w-4" />
                Import a saved chat
                <input
                  type="file"
                  accept="application/json,text/plain,.json,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    closeHeaderMenus();
                    if (file) void importRoom(file);
                  }}
                />
              </label>
              <Button variant="ghost"
                onClick={() => {
                  closeHeaderMenus();
                  clearRoom();
                }}
                className="flex h-auto min-h-12 w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm font-normal text-foreground hover:bg-muted hover:text-foreground border-t border-border/60"
                aria-label="Clear conversation"
              >
                <Trash2 className="h-4 w-4" />
                Clear chat
              </Button>
              <p
                role="status"
                data-testid="guardian-status"
                className="border-t border-border/60 px-3 py-2 text-xs text-foreground"
              >
                {guardianState === null
                  ? "Guardian check: reading…"
                  : guardianState === "unknown"
                    ? "Guardian check: status unavailable. Central Gateway: not connected."
                    : guardianState.enabled
                      ? "Guardian check: ON (local test rules only). Central Gateway: not connected."
                      : "Guardian check: OFF — nothing is being blocked. Central Gateway: not connected."}
              </p>
            </div>
          </details>
        </div>
        {(saveWarning || exportNotice) && (
          <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-3 pb-2 sm:px-4">
            {saveWarning && <p role="alert" className="w-full text-xs text-foreground">{saveWarning}</p>}
            {exportNotice && <p role="status" className="w-full text-xs text-foreground">{exportNotice}</p>}
            {exportNotice && <Button variant="outline" onClick={() => exportRoom(true)} aria-label="Download chat backup" className="min-h-12 text-xs"><Download className="h-4 w-4" />Download chat</Button>}
          </div>
        )}
      </header>

      {/* Conversation */}
      <Conversation className="min-h-0 min-w-0 flex-1">
        <ConversationContent className="mx-auto w-full min-w-0 max-w-4xl px-3 sm:px-4">
          {messages.length === 0 ? (
            <ConversationEmptyState
              className="mt-16"
              icon={
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[image:var(--gradient-brand)] text-foreground shadow-[var(--shadow-glow)]">
                  <Flame className="h-6 w-6" />
                </div>
              }
              title="The room is open"
              description="Pick who you're talking to up top (or leave it on The Room). Drop text, files, images — start building."
            />
          ) : (
            messages.map((m) => (
              <Message key={m.id} from={m.role === "user" ? "user" : "assistant"}>
                <MessageContent
                  className={cn(
                    m.role === "assistant" &&
                      "bg-transparent p-0 text-foreground [&_p]:text-foreground [&_li]:text-foreground [&_strong]:text-foreground [&_code]:text-foreground"
                  )}
                >
                  {m.role === "user" ? (
                    <>
                      <UserMessageBody message={m} />
                      <div className="mt-2 flex justify-end">
                        <MessageCopyButton message={m} />
                      </div>
                    </>
                  ) : (
                    <>
                      <AssistantBody message={m} />
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <MessageCopyButton message={m} />
                        {voicesOn &&
                          !(guardianRun?.replyId === m.id && guardianRun.result !== "released") &&
                          (() => {
                          const msgPersona = messagePersonas[m.id] ?? persona;
                          // A two-voice reply always plays as the Room (each voice reads only its own part),
                          // even if the message was tagged to one persona; otherwise Irony reads "Kaleb:" aloud.
                          const roomBlocks = parseRoomBlocks(m.parts.map((p) => (p.type === "text" ? p.text : "")).join(""));
                          const isDuo = new Set(roomBlocks.map((b) => b.persona)).size > 1;
                          if (!isDuo && (msgPersona === "kaleb" || msgPersona === "irony")) {
                            return (
                              <>
                                <PlayVoiceButton
                                    key={`play:${speechKey}`}
                                  message={m}
                                  persona={msgPersona}
                                  autoPlay={autoVoiceMessageId === m.id}
                                  onAutoPlayConsumed={() => setAutoVoiceMessageId((id) => (id === m.id ? null : id))}
                                />
                                  <DownloadVoiceButton
                                    key={`save:${speechKey}`}
                                    message={m}
                                    persona={msgPersona}
                                  />
                              </>
                            );
                          }
                          return (
                            <>
                              <PlayRoomButton
                                key={`room:${speechKey}`}
                                message={m}
                                autoPlay={autoVoiceMessageId === m.id}
                                onAutoPlayConsumed={() => setAutoVoiceMessageId((id) => (id === m.id ? null : id))}
                              />
                              <DownloadRoomRecordingButton
                                key={`room-recording:${speechKey}`}
                                message={m}
                                allowSingle={msgPersona === "room"}
                              />
                            </>
                          );
                        })()}
                      </div>
                    </>
                  )}
                </MessageContent>
              </Message>
            ))
          )}
          {isLoading && (
            <div className="px-2 py-1">
              <Shimmer>{`${active.name} is thinking…`}</Shimmer>
            </div>
          )}
          {error && (
            <div className="mt-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-foreground">
              {error.message}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {/* Composer */}
      <div className="relative z-0 border-t border-border/60 bg-card/40 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-4xl px-3 py-3 sm:px-4">
          <PromptInputProvider initialInput={initialDraftRef.current}>
            <DraftPersistence />
            <PromptInput
              onSubmit={handleSubmit}
              onError={(err) => setUploadError(uploadErrorMessage(err))}
              multiple
              inputId="war-room-file-upload"
              accept="image/*,video/*,audio/*,application/pdf,text/*,application/json,application/xml,application/octet-stream,.bin,.dat,.log,.dump,.hex,.raw,.sql,.json,.md,.ts,.tsx,.js,.jsx,.py,.csv,.yml,.yaml,.txt,.html,.css,.xml,.toml"
              maxFiles={10}
              maxFileSize={4 * 1024 * 1024 * 1024}
            >
              <ComposerAttachments />
              <PromptInputTextarea
                ref={textareaRef}
                onChange={(event) => saveDraftNow(event.currentTarget.value)}
                placeholder={`Talk to ${active.name}…`}
              />
              <PromptInputFooter>
                <PromptInputTools>
                  <AttachButton />
                  <VoiceInputButton />
                </PromptInputTools>
                <PromptInputSubmit status={status} disabled={isLoading} />
              </PromptInputFooter>
            </PromptInput>
          </PromptInputProvider>
          {uploadError && (
            <p className="mt-2 text-center text-xs text-foreground" role="alert">
              {uploadError}
            </p>
          )}
          <p className="mt-2 text-center text-[10px] text-foreground">
            Drafts and chat are locked to this browser. Refresh won't wipe the room.
          </p>
        </div>
      </div>
    </div>
  );
}

function DraftPersistence() {
  const { textInput } = usePromptInputController();
  useEffect(() => {
    saveDraftNow(textInput.value);
  }, [textInput.value]);

  return null;
}

type SpeechRecognitionResult = {
  isFinal: boolean;
  0: { transcript: string };
};

type SpeechRecognitionEvent = {
  results: ArrayLike<SpeechRecognitionResult>;
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function VoiceInputButton() {
  const { textInput } = usePromptInputController();
  const [listening, setListening] = useState(false);
  const [voiceInputMessage, setVoiceInputMessage] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const startingDraftRef = useRef("");

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceInputMessage("Voice input isn't supported in this browser.");
      return;
    }

    setVoiceInputMessage("");
    startingDraftRef.current = textInput.value;
    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";
    recognition.onresult = (event) => {
      const recognizedText = Array.from(event.results)
        .map((result) => result[0].transcript.trim())
        .filter(Boolean)
        .join(" ");
      const prefix = startingDraftRef.current.trimEnd();
      textInput.setInput([prefix, recognizedText].filter(Boolean).join(prefix && recognizedText ? " " : ""));
    };
    recognition.onerror = () => {
      recognitionRef.current = null;
      setListening(false);
      setVoiceInputMessage("Voice input stopped. Try again.");
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setVoiceInputMessage("Couldn't start voice input. Try again.");
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label={listening ? "Stop voice input" : "Start voice input"}
        aria-pressed={listening}
        title={listening ? "Stop voice input" : "Dictate message"}
        onClick={toggleVoiceInput}
        className={cn(
          "relative z-10 inline-flex size-11 touch-manipulation items-center justify-center rounded-md text-foreground transition-colors active:bg-accent/80",
          listening ? "bg-destructive text-destructive-foreground" : "bg-accent",
        )}
      >
        {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
      </button>
      <span className="sr-only" role="status">{voiceInputMessage}</span>
    </>
  );
}


function ComposerAttachments() {
  const { attachments } = usePromptInputController();
  if (attachments.files.length === 0) return null;

  return (
    <PromptInputHeader className="border-b border-border/60 px-3 py-2">
      <div className="flex w-full flex-wrap gap-2">
        {attachments.files.map((file) => (
          <div
            key={file.id}
            className="inline-flex max-w-full items-center gap-2 rounded-md border border-border/70 bg-background/60 px-2 py-1 text-xs text-foreground"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
            <AttachmentComposerPreview file={file} />
            <Button variant="ghost"
              type="button"
              className="grid h-5 w-5 shrink-0 place-items-center rounded-sm text-foreground hover:bg-voice-surface/10"
              aria-label={`Remove ${file.filename ?? "attachment"}`}
              onClick={() => attachments.remove(file.id)}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        ))}
      </div>
    </PromptInputHeader>
  );
}

function AttachmentComposerPreview({ file }: { file: FileUIPart }) {
  const type = file.mediaType ?? "";
  if (type.startsWith("video/") && file.url) {
    return (
      <div className="flex max-w-56 flex-col gap-1 sm:max-w-80">
        <video src={file.url} controls preload="metadata" className="max-h-24 max-w-full rounded border border-border/60" />
        <span className="truncate text-foreground">{file.filename ?? "video"}</span>
      </div>
    );
  }
  if (type.startsWith("audio/") && file.url) {
    return (
      <div className="flex max-w-56 flex-col gap-1 sm:max-w-80">
        <audio src={file.url} controls preload="metadata" className="w-52 max-w-full" />
        <span className="truncate text-foreground">{file.filename ?? "audio"}</span>
      </div>
    );
  }
  return (
    <span className="max-w-44 truncate text-foreground sm:max-w-72">
      {file.filename ?? "attachment"}
    </span>
  );
}

function uploadErrorMessage(err: { code: string; message: string }) {
  return uploadErrorMessageImpl(err);
}

// Shows the exact system prompt the AI receives before every reply — pulled
// live from /api/chat so it can never drift from what's actually sent.
function SystemPromptViewer({
  persona,
  lastPayload,
  onClose,
}: {
  persona: PersonaKey;
  lastPayload: SendPayload | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<{
    personaName: string;
    model: string;
    lockLabel: string;
    systemPrompt: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [tab, setTab] = useState<"system" | "payload">("system");

  const payloadText = lastPayload
    ? JSON.stringify(
        {
          sent_at: lastPayload.at,
          persona: lastPayload.persona,
          model: lastPayload.model,
          system: lastPayload.system,
          messages: lastPayload.messages,
        },
        null,
        2,
      )
    : "Nothing sent yet in this session — send one message, then reopen this to see the exact payload.";
  const shownText = tab === "system" ? (data?.systemPrompt ?? "Loading…") : payloadText;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/chat?persona=${encodeURIComponent(persona)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load");
      });
    return () => {
      cancelled = true;
    };
  }, [persona]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-3"
      role="dialog"
      aria-modal="true"
      aria-label="What the AI sees"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border/70 bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-foreground">
              What {data?.personaName ?? "they"} see before every reply
            </div>
            <div className="text-xs text-foreground">
              {data ? `Model ${data.model} · prompt lock ${data.lockLabel}` : "Loading…"}
            </div>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <Button variant="ghost"
              onClick={async () => {
                if (!data) return;
                const ok = await copyTextSafe(shownText);
                if (ok) {
                  setCopiedPrompt(true);
                  setTimeout(() => setCopiedPrompt(false), 2000);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border/70 px-2.5 py-1.5 text-xs text-foreground hover:border-border"
            >
              {copiedPrompt ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedPrompt ? "Copied" : "Copy"}
            </Button>
            <Button variant="ghost"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-md text-foreground hover:bg-voice-surface/10"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex gap-2 border-b border-border/60 px-4 py-2">
          <Button variant="ghost"
            onClick={() => setTab("system")}
            className={`rounded-md px-2.5 py-1 text-xs ${tab === "system" ? "bg-voice-surface/15 text-foreground" : "text-foreground hover:bg-muted"}`}
          >
            Standing instructions
          </Button>
          <Button variant="ghost"
            onClick={() => setTab("payload")}
            className={`rounded-md px-2.5 py-1 text-xs ${tab === "payload" ? "bg-voice-surface/15 text-foreground" : "text-foreground hover:bg-muted"}`}
          >
            Full last send
          </Button>
        </div>
        <div className="overflow-y-auto px-4 py-3">
          {error ? (
            <p className="text-sm text-destructive">Couldn't load it: {error}</p>
          ) : (
            <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-foreground">
              {shownText}
            </pre>
          )}
        </div>
        <div className="border-t border-border/60 px-4 py-2 text-[11px] text-foreground">
          {tab === "system"
            ? "The app's standing instructions. Provider-level instructions and safeguards are not shown here."
            : "The exact system prompt and converted messages supplied by this app on your last send, held only in this browser session."}
        </div>
      </div>
    </div>
  );
}

function uploadErrorMessageImpl(err: { code: string; message: string }) {
  if (err.code === "max_file_size") {
    return "That clip is too large for this room. Try one under 4 GB.";
  }
  if (err.code === "max_files") {
    return "The room can hold 10 attachments at once. Remove one and try again.";
  }
  if (err.code === "accept") {
    return "That file type is not allowed here. Videos, audio, images, PDFs, and text files are okay.";
  }
  return err.message;
}

function AttachButton() {
  return (
    // Use the browser's native label → file-input path. Mobile browsers require
    // the picker to open directly from the tap; routing it through React refs,
    // tooltip wrappers, and input.click() can silently block the picker.
    <label
      htmlFor="war-room-file-upload"
      aria-label="Attach files"
      title="Attach files"
      className="relative z-10 inline-flex size-11 cursor-pointer touch-manipulation items-center justify-center rounded-md bg-accent text-foreground transition-colors active:bg-accent/80"
    >
      <Paperclip className="size-4" />
    </label>
  );
}

// Each web address (preview vs published vs the id-preview mirror) gets its own
// browser storage bucket, so the room can look empty on one and full on another.
// When this address is empty, point at the sibling addresses instead of leaving
// a blank room that looks like lost data.
function OtherAddressNotice({ empty }: { empty: boolean }) {
  const [others, setOthers] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const host = window.location.hostname;
    const match = host.match(
      /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
    );
    if (!match) return;
    const id = match[1];
    const candidates = [
      `https://${id}.lovableproject.com/`,
      `https://id-preview--${id}.lovable.app/`,
    ];
    setOthers(candidates.filter((url) => !url.includes(host)));
  }, []);

  if (!empty || others.length === 0) return null;

  return (
    <div className="border-b border-border/60 bg-card/70 px-4 py-2 text-center text-xs text-foreground">
      This address has its own empty copy of the room. Your conversation lives at:
      <span className="ml-1 inline-flex flex-wrap justify-center gap-2">
        {others.map((url) => (
          <a
            key={url}
            href={url}
            target="_top"
            rel="noopener"
            className="underline underline-offset-2 text-foreground"
          >
            {new URL(url).hostname}
          </a>
        ))}
      </span>
    </div>
  );
}

async function addInlineAttachmentText(text: string, files: FileUIPart[]) {
  let remaining = INLINE_ATTACHMENT_LIMIT;
  const blocks: string[] = [];

  for (const file of files) {
    if (remaining <= 0 || !shouldInlineFile(file)) continue;
    const content = await readFilePartAsText(file);
    if (!content) continue;

    const clipped = content.slice(0, remaining);
    remaining -= clipped.length;
    const fence = codeFenceFor(file.filename);
    blocks.push(
      `--- FILE: ${file.filename ?? "attachment"} ---\n\`\`\`${fence}\n${clipped}\n\`\`\`${
        clipped.length < content.length ? "\n[File truncated for message size.]" : ""
      }`
    );
  }

  if (blocks.length === 0) return text;

  const intro = text || "Please read this attached schema/context with us.";
  return `${intro}\n\nAttached files for the room to read:\n\n${blocks.join("\n\n")}`;
}

function shouldInlineFile(file: FileUIPart) {
  const name = (file.filename ?? "").toLowerCase();
  const mediaType = (file.mediaType ?? "").toLowerCase();
  if (name.endsWith(".env")) return false;
  if (mediaType.startsWith("text/")) return true;
  if (mediaType.includes("json") || mediaType.includes("xml") || mediaType.includes("yaml")) return true;
  return [...INLINABLE_EXTENSIONS].some((ext) => name.endsWith(ext));
}

function isHeavyMedia(file: FileUIPart) {
  const mediaType = (file.mediaType ?? "").toLowerCase();
  return mediaType.startsWith("video/") || mediaType.startsWith("audio/");
}

const BINARY_EXTENSIONS = new Set([".bin", ".dat", ".dump", ".hex", ".raw"]);

function isBinaryish(file: FileUIPart) {
  const name = (file.filename ?? "").toLowerCase();
  return [...BINARY_EXTENSIONS].some((ext) => name.endsWith(ext));
}

// Binary blobs can't go to the model as raw bytes. We decode what we can:
// if it's really just text with a weird extension, pass it straight through;
// otherwise pull the printable strings out plus a hex header preview.
function renderBinary(bytes: Uint8Array) {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const printable = text.replace(/[^\x09\x0a\x0d\x20-\x7e]/g, "").length;
  if (text.length > 0 && printable / text.length > 0.9) return text;

  const head = Array.from(bytes.slice(0, 256))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ")
    .replace(/((?:\w\w ){16})/g, "$1\n");

  const strings: string[] = [];
  let current = "";
  for (const b of bytes) {
    if (b >= 0x20 && b <= 0x7e) {
      current += String.fromCharCode(b);
    } else {
      if (current.length >= 4) strings.push(current);
      current = "";
    }
  }
  if (current.length >= 4) strings.push(current);

  return [
    `[binary file — ${bytes.length} bytes]`,
    "",
    "First 256 bytes (hex):",
    head,
    "",
    `Readable strings found (${strings.length}):`,
    strings.join("\n") || "(none)",
  ].join("\n");
}

async function readFilePartAsText(file: FileUIPart) {
  if (!file.url?.startsWith("data:")) return null;
  const commaIndex = file.url.indexOf(",");
  if (commaIndex === -1) return null;

  try {
    const header = file.url.slice(0, commaIndex);
    const payload = file.url.slice(commaIndex + 1);
    if (header.includes(";base64")) {
      const binary = window.atob(payload);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      return isBinaryish(file)
        ? renderBinary(bytes)
        : new TextDecoder().decode(bytes);
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

function codeFenceFor(filename?: string) {
  const name = (filename ?? "").toLowerCase();
  if (name.endsWith(".sql")) return "sql";
  if (name.endsWith(".json")) return "json";
  if (name.endsWith(".ts") || name.endsWith(".tsx")) return "tsx";
  if (name.endsWith(".js") || name.endsWith(".jsx")) return "jsx";
  if (name.endsWith(".py")) return "python";
  if (name.endsWith(".csv")) return "csv";
  if (name.endsWith(".yml") || name.endsWith(".yaml")) return "yaml";
  if (name.endsWith(".html")) return "html";
  if (name.endsWith(".css")) return "css";
  if (name.endsWith(".xml")) return "xml";
  return "";
}

function UserMessageBody({ message }: { message: UIMessage }) {
  return (
    <div className="space-y-2">
      {message.parts.map((part, i) => {
        if (part.type === "text") {
          return (
            <p key={i} className="whitespace-pre-wrap text-foreground">
              {part.text}
            </p>
          );
        }
        if (part.type === "file") {
          return <AttachmentPreview key={i} url={part.url} mediaType={part.mediaType} filename={part.filename} />;
        }
        return null;
      })}
    </div>
  );
}

function AssistantBody({ message }: { message: UIMessage }) {
  const text = message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("");
  return (
    <div className="prose prose-invert prose-sm max-w-none prose-p:text-foreground prose-li:text-foreground prose-headings:text-foreground prose-a:text-primary">
      <Streamdown components={{ strong: ColoredStrong as never }}>{text}</Streamdown>
    </div>
  );
}

function MessageCopyButton({ message }: { message: UIMessage }) {
  const [copied, setCopied] = useState(false);
  const text = message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
  if (!text) return null;
  return (
    <Button variant="ghost"
      type="button"
      onClick={async () => {
        const ok = await copyTextSafe(text);
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      }}
      className="inline-flex items-center gap-1 rounded border border-border/60 px-1.5 py-0.5 text-[10px] text-foreground transition-colors hover:border-border hover:text-foreground hover:opacity-100"
      aria-label="Copy this message"
      title="Copy this message"
    >
      {copied ? <Check className="h-3 w-3 text-green-400" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

// Clipboard helper with a legacy fallback. Some mobile/preview contexts
// reject navigator.clipboard.writeText (permissions, insecure origin,
// iframe policy) — fall back to a hidden textarea + execCommand so Copy
// NEVER silently no-ops and Jed never loses data.
async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function PlayVoiceButton({
  message,
  persona,
  autoPlay = false,
  onAutoPlayConsumed,
}: {
  message: UIMessage;
  persona: "kaleb" | "irony";
  autoPlay?: boolean;
  onAutoPlayConsumed?: () => void;
}) {
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error" | "held">("idle");
  const [provider, setProvider] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastAutoPlayKeyRef = useRef<string | null>(null);
  const text = message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();

  const stop = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setState("idle");
  };

  const play = async (fromTap = false) => {
    onAutoPlayConsumed?.();
    if (!text) return;
    if (abortControllerRef.current) {
      stop();
      return;
    }
    stopAllVoicePlayback();
    if (fromTap) primeRoomAudio();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setState("loading");
    setProvider(null);
    try {
      const engine = loadVoiceEngine();
      if (engine === "browser") {
        setState("playing");
        await speakWithBrowser(persona, cleanVoiceText(text, false), controller.signal);
        if (!controller.signal.aborted) setState("idle");
        return;
      }
      if (engine === "lovable") {
        await playAiVoice(persona, text, controller.signal, () => {
          setProvider(AI_VOICE_PROVIDER);
          setState("playing");
        });
        if (!controller.signal.aborted) setState("idle");
        return;
      }
      const { blob, provider: voiceProvider } = await getVoiceClip(persona, text, controller.signal);
      controller.signal.throwIfAborted();
      setProvider(voiceProvider);
      setState("playing");
      await playRoomAudio(blob, controller.signal);
      if (!controller.signal.aborted) setState("idle");
    } catch (err) {
      if (controller.signal.aborted) return;
      // The phone refused to start sound without a tap: say so instead of going quiet.
      setState(isAbortError(err) ? "idle" : isAutoplayBlockedError(err) ? "held" : "error");
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  };

  useEffect(() => {
    if (!autoPlay || !text) return;
    const autoKey = `${message.id}:${cleanVoiceText(text)}`;
    if (lastAutoPlayKeyRef.current === autoKey) return;
    lastAutoPlayKeyRef.current = autoKey;
    void play();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, message.id, text]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("war-room:voice-stop", stop);
    return () => {
      window.removeEventListener("war-room:voice-stop", stop);
      stop();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!text) return null;

  const label =
    state === "loading" ? "Loading…" :
    state === "playing" ? "Stop" :
    state === "held" ? PHONE_HELD_SOUND :
    state === "error" ? (loadVoiceEngine() === "browser" ? "No free voice on this screen — pick Lovable AI under Voice" : loadVoiceEngine() === "lovable" ? AI_VOICE_NOT_ARRIVED : "Voice unavailable — retry") : `Hear ${persona === "kaleb" ? "Kaleb" : "Irony"}`;

  return (
    <Button variant="ghost"
      type="button"
      onClick={() => void play(true)}
      className={cn(
        "inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium shadow-sm transition-colors",
        persona === "kaleb"
          ? "border-persona-kaleb/40 bg-voice-surface text-persona-kaleb hover:bg-voice-surface hover:text-persona-kaleb"
          : "border-persona-irony/40 bg-voice-surface text-persona-irony hover:bg-voice-surface hover:text-persona-irony",
      )}
      aria-label={label}
      title={provider === "elevenlabs" ? "Locked ElevenLabs voice" : label}
    >
      {state === "playing" ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
      {label}
    </Button>
  );
}

function DownloadVoiceButton({
  message,
  persona,
}: {
  message: UIMessage;
  persona: "kaleb" | "irony";
}) {
  // Mirrors Vocal Pop: the MP3 and its private save link are ready BEFORE the
  // tap, so the tap hands the link to the phone instantly (no waiting inside
  // the tap — phones silently drop downloads that start after a network wait).
  const [state, setState] = useState<"idle" | "making" | "preparing" | "ready" | "done" | "error" | "blocked">("idle");
  const readyRef = useRef<Blob | null>(null);
  const linkRef = useRef<{ url: string; filename: string; at: number } | null>(null);
  const preparingRef = useRef(false);
  const [visible, setVisible] = useState(false);
  const rootRef = useRef<HTMLButtonElement | null>(null);
  const text = message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();

  // Only prepare links for replies that are on screen.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const fileName = () => {
    const date = new Date().toISOString().slice(0, 10);
    const time = new Date().toTimeString().slice(0, 8).replace(/:/g, "");
    return `caleb-${persona}-${date}-${time}.mp3`;
  };

  const linkFresh = () => !!linkRef.current && Date.now() - linkRef.current.at < 240_000;

  // Upload the already-made clip privately and get a short signed link.
  const prepareLink = async (blob: Blob) => {
    if (preparingRef.current) return;
    preparingRef.current = true;
    setState((s) => (s === "done" ? s : "preparing"));
    try {
      const name = fileName();
      const res = await fetch(`/api/clip-link?name=${encodeURIComponent(name)}`, {
        method: "POST",
        headers: { "Content-Type": "audio/mpeg" },
        body: blob,
      });
      if (!res.ok) throw new Error("link");
      const data = (await res.json()) as { url: string; filename: string };
      linkRef.current = { url: data.url, filename: data.filename, at: Date.now() };
    } catch {
      linkRef.current = null; // in-page save stays available as the fallback
    } finally {
      preparingRef.current = false;
      setState((s) => (s === "done" ? s : "ready"));
    }
  };

  // Clip already made (heard before / autoplayed): get it ready for one tap.
  useEffect(() => {
    if (!text || !visible) return;
    let cancelled = false;
    let myKeys: string[] = [];
    const load = async () => {
      const clean = cleanVoiceText(text);
      if (!clean) return;
      myKeys = await voiceCacheKeys(persona, clean);
      for (const candidateKey of myKeys) {
        const cached = await readCachedVoiceClip(candidateKey);
        if (cached?.provider !== "elevenlabs") continue;
        if (cancelled) return;
        readyRef.current = cached.blob;
        if (!linkFresh()) void prepareLink(cached.blob);
        return;
      }
    };
    void load();
    const onCached = (e: Event) => {
      if (myKeys.includes((e as CustomEvent<string>).detail)) void load();
    };
    window.addEventListener("war-room:voice-cached", onCached);
    // Signed links last 5 minutes; refresh before they expire.
    const refresh = setInterval(() => {
      if (readyRef.current && !linkFresh()) void prepareLink(readyRef.current);
    }, 60_000);
    return () => {
      cancelled = true;
      window.removeEventListener("war-room:voice-cached", onCached);
      clearInterval(refresh);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persona, text, visible]);

  if (!text) return null;

  // Runs synchronously inside the tap — nothing awaited before the handoff.
  const saveNow = () => {
    if (linkFresh()) {
      downloadFromUrl(linkRef.current!.url, linkRef.current!.filename);
    } else {
      const blob = readyRef.current!;
      downloadBlob(blob.type === "audio/mpeg" ? blob : new Blob([blob], { type: "audio/mpeg" }), fileName());
      void prepareLink(blob);
    }
    setState("done");
  };

  const onTap = () => {
    if (state === "making" || state === "preparing") return;
    if (readyRef.current) {
      saveNow();
      return;
    }
    // Never-voiced reply: make the clip first (uses voice credits), then the
    // button becomes Save MP3 for a fresh tap.
    if (!brandedSpeechPicked()) {
      setState("blocked");
      return;
    }
    setState("making");
    void getVoiceClip(persona, text)
      .then(({ blob }) => {
        readyRef.current = blob;
        return prepareLink(blob);
      })
      .catch(() => setState("error"));
  };

  const label =
    state === "making" ? "Making MP3…" :
    state === "preparing" ? "Getting MP3 ready…" :
    state === "ready" ? "Save MP3" :
    state === "done" ? "Downloading — save again" :
    state === "blocked" ? MP3_NEEDS_ELEVENLABS :
    state === "error" ? "Voice unavailable — retry" : "Download MP3";
  return (
    <Button variant="ghost"
      ref={rootRef}
      type="button"
      onClick={onTap}
      className={cn(
        "inline-flex min-h-12 items-center gap-1 rounded border px-3 py-2 text-xs font-bold shadow-sm transition-colors",
        persona === "kaleb"
          ? "border-persona-kaleb/40 bg-voice-surface text-persona-kaleb hover:bg-voice-surface hover:text-persona-kaleb"
          : "border-persona-irony/40 bg-voice-surface text-persona-irony hover:bg-voice-surface hover:text-persona-irony",
      )}
      aria-label={`Download ${persona} MP3`}
    >
      <Download className="h-3 w-3" />
      {label}
    </Button>
  );
}

// Parse an assistant "Room" reply into ordered (persona, text) blocks so we
// can hand each block to the right voice and play them back-to-back.
function parseRoomBlocks(
  text: string,
): Array<{ persona: "kaleb" | "irony"; text: string }> {
  const clean = text.replace(/\r/g, "");
  // Match "**Kaleb:** ..." or "Kaleb: ..." up to the next pillar header or EOF.
  // Accept nicknames and decorated headers ("🍊 **Caleb:**", "Irony (Sophie):").
  const NAME = "Kaleb|Caleb|Irony|Sophie|Vee";
  const head = (group: string) =>
    `(?:^|\\n)[ \\t>#*_\\-]*(?:[^\\w\\n\\s]{1,3}\\s*)?(?:\\*\\*)?${group}(?:\\s*\\([^)\\n]*\\))?(?:\\*\\*)?\\s*[:\\u2014]\\s*(?:\\*\\*)?`;
  const re = new RegExp(`${head(`(${NAME})`)}([\\s\\S]*?)(?=${head(`(?:${NAME})`)}|$)`, "gi");
  const blocks: Array<{ persona: "kaleb" | "irony"; text: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(clean)) !== null) {
    const raw = match[1].toLowerCase();
    const name = raw === "caleb" ? "kaleb" : raw === "sophie" ? "irony" : raw;
    const body = match[2].replace(/\*\*/g, "").trim();
    if (name !== "kaleb" && name !== "irony") continue;
    if (!body || /^\[?PASS\]?\.?$/i.test(body)) continue;
    blocks.push({ persona: name, text: body });
  }
  return blocks;
}

function roomRecordingFilename() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `war-room-${stamp}.mp3`;
}

async function encodeRoomRecording(clips: Blob[]): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await Promise.all(
      clips.map(async (clip) => context.decodeAudioData(await clip.arrayBuffer())),
    );
    if (decoded.length === 0) throw new Error("No room audio");
    const sampleRate = decoded[0].sampleRate;
    const channelCount = Math.min(2, Math.max(...decoded.map((buffer) => buffer.numberOfChannels)));
    const gapFrames = Math.round(sampleRate * 0.3);
    const frameCounts = decoded.map((buffer) => Math.ceil(buffer.duration * sampleRate));
    const totalFrames =
      frameCounts.reduce((sum, count) => sum + count, 0) + gapFrames * Math.max(0, decoded.length - 1);
    const channels = Array.from({ length: channelCount }, () => new Int16Array(totalFrames));

    let cursor = 0;
    decoded.forEach((buffer, blockIndex) => {
      const outputFrames = frameCounts[blockIndex];
      for (let frame = 0; frame < outputFrames; frame++) {
        const sourcePosition = (frame * buffer.sampleRate) / sampleRate;
        const sourceStart = Math.min(Math.floor(sourcePosition), buffer.length - 1);
        const sourceEnd = Math.min(sourceStart + 1, buffer.length - 1);
        const mix = sourcePosition - sourceStart;
        for (let channel = 0; channel < channelCount; channel++) {
          const source = buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1));
          const sample = source[sourceStart] * (1 - mix) + source[sourceEnd] * mix;
          const clamped = Math.max(-1, Math.min(1, sample));
          channels[channel][cursor + frame] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
        }
      }
      cursor += outputFrames + (blockIndex < decoded.length - 1 ? gapFrames : 0);
    });

    // Encode a real MP3 only after the user asks for the room recording. The
    // dynamic import keeps this encoder out of normal chat/playback startup.
    const { Mp3Encoder } = await import("@breezystack/lamejs");
    const encoder = new Mp3Encoder(channelCount, sampleRate, 192);
    const encoded: Uint8Array[] = [];
    for (let offset = 0; offset < totalFrames; offset += 1152) {
      const left = channels[0].subarray(offset, offset + 1152);
      const right = channelCount === 2 ? channels[1].subarray(offset, offset + 1152) : undefined;
      const chunk = encoder.encodeBuffer(left, right);
      if (chunk.length) encoded.push(chunk);
    }
    const finalChunk = encoder.flush();
    if (finalChunk.length) encoded.push(finalChunk);
    const parts = encoded.map((chunk) =>
      chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer,
    );
    return new Blob(parts, { type: "audio/mpeg" });
  } finally {
    await context.close().catch(() => undefined);
  }
}

function PlayRoomButton({
  message,
  autoPlay = false,
  onAutoPlayConsumed,
}: {
  message: UIMessage;
  autoPlay?: boolean;
  onAutoPlayConsumed?: () => void;
}) {
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error" | "held">("idle");
  const [current, setCurrent] = useState<"kaleb" | "irony" | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastAutoPlayKeyRef = useRef<string | null>(null);

  const fullText = message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
  const blocks = useMemo(() => parseRoomBlocks(fullText), [fullText]);

  const stop = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setCurrent(null);
    setState("idle");
  };

  const playAll = async (fromTap = false) => {
    onAutoPlayConsumed?.();
    if (!fullText || blocks.length === 0) return;
    if (abortControllerRef.current) {
      stop();
      return;
    }
    stopAllVoicePlayback();
    if (fromTap) primeRoomAudio();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;
    const preferences = loadSpeechPreferences();
    const engine = loadVoiceEngine();
    const fetchClip = (block: (typeof blocks)[number]) =>
      getVoiceClip(block.persona, block.text, signal, preferences);

    setState("loading");
    try {
      if (engine === "browser") {
        for (const block of blocks) {
          signal.throwIfAborted();
          setCurrent(block.persona);
          setState("playing");
          await speakWithBrowser(block.persona, cleanVoiceText(block.text, false), signal);
        }
        setCurrent(null);
        setState("idle");
        return;
      }
      if (engine === "lovable") {
        for (const block of blocks) {
          signal.throwIfAborted();
          await playAiVoice(block.persona, block.text, signal, () => {
            setCurrent(block.persona);
            setState("playing");
          });
        }
        setCurrent(null);
        setState("idle");
        return;
      }
      let nextClip: Promise<CachedVoiceClip> | null = null;
      for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        signal.throwIfAborted();
        const clip = nextClip ?? fetchClip(block);
        const following = blocks[i + 1];
        nextClip = following ? fetchClip(following) : null;
        if (nextClip) void nextClip.catch(() => undefined);
        const { blob } = await clip;
        signal.throwIfAborted();
        setCurrent(block.persona);
        setState("playing");
        await playRoomAudio(blob, signal);
      }
      signal.throwIfAborted();
      setCurrent(null);
      setState("idle");
    } catch (err) {
      if (signal.aborted) return;
      setCurrent(null);
      setState(isAbortError(err) ? "idle" : isAutoplayBlockedError(err) ? "held" : "error");
    } finally {
      controller.abort();
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  };

  useEffect(() => {
    if (!autoPlay || blocks.length === 0) return;
    const autoKey = `${message.id}:${blocks.map((block) => `${block.persona}:${cleanVoiceText(block.text)}`).join("|")}`;
    if (lastAutoPlayKeyRef.current === autoKey) return;
    lastAutoPlayKeyRef.current = autoKey;
    void playAll();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, message.id, blocks.length]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("war-room:voice-stop", stop);
    return () => {
      window.removeEventListener("war-room:voice-stop", stop);
      stop();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (blocks.length === 0) return null;

  const label =
    state === "loading" ? "Loading…" :
    state === "playing" ? `Stop (${current ?? ""})` :
    state === "held" ? PHONE_HELD_SOUND :
    state === "error" ? (loadVoiceEngine() === "browser" ? "No free voice on this screen — pick Lovable AI under Voice" : loadVoiceEngine() === "lovable" ? AI_VOICE_NOT_ARRIVED : "Voice unavailable — retry Room") :
    "▶ Play the Room";

  return (
    <Button variant="ghost"
      type="button"
      onClick={() => void playAll(true)}
      className="inline-flex items-center gap-1 rounded border border-foreground/40 bg-[image:var(--gradient-brand)] px-2 py-0.5 text-[10px] font-medium text-foreground opacity-100 transition-none hover:text-foreground"
      aria-label={label}
      title={`Plays ${blocks.map((b) => b.persona[0].toUpperCase() + b.persona.slice(1)).join(" → ")} in order`}
    >
      {state === "playing" ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
      {label}
    </Button>
  );
}

function DownloadRoomRecordingButton({ message, allowSingle = false }: { message: UIMessage; allowSingle?: boolean }) {
  const [state, setState] = useState<"idle" | "making" | "preparing" | "ready" | "done" | "error" | "blocked">("idle");
  const recordingRef = useRef<Blob | null>(null);
  const linkRef = useRef<{ url: string; filename: string; at: number } | null>(null);
  const fullText = message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
  const blocks = useMemo(() => parseRoomBlocks(fullText), [fullText]);

  // One-voice reply in the Room still gets its MP3 button.
  if (blocks.length < 2) return !allowSingle ? null : <DownloadVoiceButton message={message} persona={blocks[0]?.persona ?? "irony"} />;

  const linkFresh = () => !!linkRef.current && Date.now() - linkRef.current.at < 240_000;
  const prepareLink = async (recording: Blob) => {
    setState("preparing");
    try {
      const name = roomRecordingFilename();
      const res = await fetch(`/api/clip-link?name=${encodeURIComponent(name)}`, {
        method: "POST",
        headers: { "Content-Type": "audio/mpeg" },
        body: recording,
      });
      if (!res.ok) throw new Error("link");
      const data = (await res.json()) as { url: string; filename: string };
      linkRef.current = { url: data.url, filename: data.filename, at: Date.now() };
    } catch {
      linkRef.current = null;
    } finally {
      setState("ready");
    }
  };

  // This sibling of PlayRoomButton never unmounts or disables during playback.
  // Once prepared, the actual tap synchronously hands the phone its MP3 link.
  const saveNow = () => {
    const recording = recordingRef.current!;
    if (linkFresh()) {
      downloadFromUrl(linkRef.current!.url, linkRef.current!.filename);
    } else {
      downloadBlob(recording, roomRecordingFilename());
      void prepareLink(recording);
    }
    setState("done");
  };

  const onTap = () => {
    if (state === "making" || state === "preparing") return;
    if (recordingRef.current) {
      saveNow();
      return;
    }
    setState("making");
    const paid = brandedSpeechPicked();
    let needsElevenLabs = false;
    void Promise.all(
      blocks.map(async (block) => {
        const clip = paid
          ? await getVoiceClip(block.persona, block.text)
          : await getSavedBrandedClip(block.persona, block.text);
        if (!clip) {
          needsElevenLabs = true;
          throw new Error("MP3 needs ElevenLabs");
        }
        return clip.blob;
      }),
    )
      .then(encodeRoomRecording)
      .then(async (recording) => {
        recordingRef.current = recording;
        await prepareLink(recording);
      })
      .catch(() => setState(needsElevenLabs ? "blocked" : "error"));
  };

  const label =
    state === "making" ? "Preparing both voices…" :
    state === "preparing" ? "Getting MP3 ready…" :
    state === "ready" ? "Save MP3" :
    state === "done" ? "Download requested — save again" :
    state === "blocked" ? MP3_NEEDS_ELEVENLABS :
    state === "error" ? "MP3 unavailable — retry" :
    "Download MP3";

  return (
    <Button
      variant="ghost"
      type="button"
      onClick={onTap}
      className="inline-flex min-h-12 items-center gap-1 rounded border border-primary/40 bg-voice-surface px-3 py-2 text-xs font-bold text-persona-irony shadow-sm transition-colors hover:bg-voice-surface hover:text-persona-irony"
      aria-label="Download room MP3"
      title="Creates one real MP3 with Kaleb and Irony's parts in order; stays available while the room plays."
    >
      <Download className="h-3 w-3" />
      {label}
    </Button>
  );
}

function ColoredStrong({ children }: React.HTMLAttributes<HTMLElement>) {
  const txt = typeof children === "string" ? children : "";
  if (txt === "Kaleb:" || txt === "Kaleb") {
    return <strong style={{ color: "var(--persona-kaleb)" }}>{children}</strong>;
  }
  if (txt === "Irony:" || txt === "Irony") {
    return <strong style={{ color: "var(--persona-irony)" }}>{children}</strong>;
  }
  if (txt === "Vee:" || txt === "Vee") {
    return <strong style={{ color: "var(--persona-vee)" }}>{children}</strong>;
  }
  return <strong>{children}</strong>;
}

function AttachmentPreview({
  url,
  mediaType,
  filename,
}: {
  url: string;
  mediaType?: string;
  filename?: string;
}) {
  const type = mediaType ?? "";
  // Trimmed history zeros out `url` on prior-turn attachments — don't render
  // an <img src=""> for those (React warns and the browser re-fetches the page).
  if (!url) {
    return (
      <span className="inline-flex items-center gap-2 rounded-md border border-border/60 bg-background/40 px-2 py-1 text-[11px] text-foreground">
        📎 {filename ?? "attachment"} <span className="text-foreground">(kept local; reattach after refresh to play)</span>
      </span>
    );
  }
  if (type.startsWith("image/")) {
    return (
      <img
        src={url}
        alt={filename ?? "attachment"}
        className="max-h-64 rounded-lg border border-border/60 object-cover"
      />
    );
  }
  if (type.startsWith("video/")) {
    return <video src={url} controls preload="metadata" className="max-h-64 rounded-lg border border-border/60" />;
  }
  if (type.startsWith("audio/")) {
    return <audio src={url} controls preload="metadata" className="w-full" />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 rounded-md border border-border/70 bg-background/50 px-3 py-1.5 text-xs text-foreground hover:border-border"
    >
      📎 {filename ?? "file"}
    </a>
  );
}
