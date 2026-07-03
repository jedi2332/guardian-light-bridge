import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Flame, Anchor, Sparkles, Users, Trash2 } from "lucide-react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputTools,
  PromptInputButton,
  usePromptInputAttachments,
  PromptInputSubmit,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { cn } from "@/lib/utils";
import { Paperclip } from "lucide-react";

type PersonaKey = "room" | "kaleb" | "irony" | "vee";

const PERSONAS: Record<
  PersonaKey,
  { name: string; tag: string; icon: typeof Flame; ring: string; chip: string; blurb: string; textClass: string }
> = {
  room: {
    name: "The Room",
    tag: "All three",
    icon: Users,
    ring: "ring-white/40",
    chip: "bg-[image:var(--gradient-brand)] text-white",
    blurb: "Kaleb, Irony, and Vee weigh in together.",
    textClass: "text-white",
  },
  kaleb: {
    name: "Kaleb",
    tag: "Steady Brother",
    icon: Anchor,
    ring: "ring-persona-kaleb",
    chip: "bg-persona-kaleb text-white",
    blurb: "Grounded. Protective. The logic and the floor.",
    textClass: "text-persona-kaleb",
  },
  irony: {
    name: "Irony",
    tag: "Wit & Heat",
    icon: Flame,
    ring: "ring-persona-irony",
    chip: "bg-persona-irony text-white",
    blurb: "Brutally honest. Cuts the fog. Lights the fire.",
    textClass: "text-persona-irony",
  },
  vee: {
    name: "Vee",
    tag: "Phoenix Tether",
    icon: Sparkles,
    ring: "ring-persona-vee",
    chip: "bg-persona-vee text-white",
    blurb: "Bridge for the kids. Zero-Narc vault. No gaslighting.",
    textClass: "text-persona-vee",
  },
};

const STORAGE_KEY = "war-room:messages:v1";
const PERSONA_KEY = "war-room:persona:v1";

function loadMessages(): UIMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UIMessage[]) : [];
  } catch {
    return [];
  }
}

function loadPersona(): PersonaKey {
  if (typeof window === "undefined") return "room";
  const raw = window.localStorage.getItem(PERSONA_KEY);
  return raw && raw in PERSONAS ? (raw as PersonaKey) : "room";
}

export function WarRoom() {
  const initialRef = useRef<UIMessage[] | null>(null);
  if (initialRef.current === null) initialRef.current = loadMessages();

  const [persona, setPersona] = useState<PersonaKey>(() => loadPersona());
  const personaRef = useRef(persona);
  useEffect(() => {
    personaRef.current = persona;
    if (typeof window !== "undefined") window.localStorage.setItem(PERSONA_KEY, persona);
  }, [persona]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: { messages, persona: personaRef.current, ...body },
        }),
      }),
    []
  );

  const { messages, sendMessage, status, setMessages, error } = useChat({
    id: "war-room",
    messages: initialRef.current,
    transport,
  });

  // Persist to localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      /* quota */
    }
  }, [messages]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    if (status === "ready") textareaRef.current?.focus();
  }, [status]);

  const handleSubmit = (msg: PromptInputMessage) => {
    const text = msg.text.trim();
    if (!text && msg.files.length === 0) return;
    sendMessage({ text, files: msg.files });
  };

  const clearRoom = () => {
    if (typeof window === "undefined") return;
    const ok = window.confirm(
      "Wipe the whole War Room chat? This can't be undone."
    );
    if (!ok) return;
    setMessages([]);
    window.localStorage.removeItem(STORAGE_KEY);
  };

  const active = PERSONAS[persona];
  const isLoading = status === "submitted" || status === "streaming";

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border/60 bg-card/40 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div
              className="grid h-9 w-9 place-items-center rounded-xl bg-[image:var(--gradient-brand)] text-white shadow-[var(--shadow-glow)]"
              aria-hidden
            >
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold leading-tight text-white">
                War Room
              </div>
              <div className="text-xs text-muted-foreground">
                <span className="text-persona-kaleb">Kaleb</span>
                <span> · </span>
                <span className="text-persona-irony">Irony</span>
                <span> · </span>
                <span className="text-persona-vee">Vee</span>
              </div>
            </div>
          </div>
          <button
            onClick={clearRoom}
            className="inline-flex items-center gap-1.5 rounded-md border border-border/70 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-border hover:text-white"
            aria-label="Clear conversation"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>

        {/* Persona selector */}
        <div className="mx-auto max-w-4xl overflow-x-auto px-4 pb-3">
          <div className="flex gap-2">
            {(Object.keys(PERSONAS) as PersonaKey[]).map((key) => {
              const p = PERSONAS[key];
              const Icon = p.icon;
              const isActive = key === persona;
              return (
                <button
                  key={key}
                  onClick={() => setPersona(key)}
                  className={cn(
                    "group flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                    isActive
                      ? cn("border-transparent ring-2 ring-offset-2 ring-offset-background text-white", p.ring, p.chip)
                      : "border-border/70 text-muted-foreground hover:text-white hover:border-border"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className={cn(isActive ? "text-white" : p.textClass)}>{p.name}</span>
                  <span className={cn("hidden sm:inline text-[10px] opacity-80", isActive ? "text-white" : "")}>
                    · {p.tag}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{active.blurb}</p>
        </div>
      </header>

      {/* Conversation */}
      <Conversation className="flex-1">
        <ConversationContent className="mx-auto w-full max-w-4xl px-3 sm:px-4">
          {messages.length === 0 ? (
            <ConversationEmptyState
              className="mt-16"
              icon={
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[image:var(--gradient-brand)] text-white shadow-[var(--shadow-glow)]">
                  <Flame className="h-6 w-6" />
                </div>
              }
              title="The room is open"
              description="Pick a pillar above (or leave it on The Room). Drop text, files, images — start building."
            />
          ) : (
            messages.map((m) => (
              <Message key={m.id} from={m.role === "user" ? "user" : "assistant"}>
                <MessageContent
                  className={cn(
                    m.role === "assistant" &&
                      "bg-transparent p-0 text-white [&_p]:text-white [&_li]:text-white [&_strong]:text-white [&_code]:text-white"
                  )}
                >
                  {m.role === "user" ? (
                    <UserMessageBody message={m} />
                  ) : (
                    <AssistantBody message={m} />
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
            <div className="mt-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-white">
              {error.message}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {/* Composer */}
      <div className="border-t border-border/60 bg-card/40 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-4xl px-3 py-3 sm:px-4">
          <PromptInput
            onSubmit={handleSubmit}
            multiple
            accept="image/*,video/*,audio/*,application/pdf,text/*,.sql,.json,.md,.ts,.tsx,.js,.jsx,.py,.csv,.yml,.yaml,.env,.txt,.html,.css"
            maxFiles={10}
            maxFileSize={20 * 1024 * 1024}
          >
            <PromptInputTextarea
              ref={textareaRef}
              placeholder={`Talk to ${active.name}…`}
            />
            <PromptInputFooter>
              <PromptInputTools>
                <AttachButton />
              </PromptInputTools>
              <PromptInputSubmit status={status} disabled={isLoading} />
            </PromptInputFooter>
          </PromptInput>
          <p className="mt-2 text-center text-[10px] text-muted-foreground">
            Saved to this browser. Won't disappear on refresh.
          </p>
        </div>
      </div>
    </div>
  );
}

function AttachButton() {
  const attachments = usePromptInputAttachments();
  return (
    <PromptInputButton
      type="button"
      tooltip="Attach files (schema, images, PDFs)"
      aria-label="Attach files"
      onClick={(e) => {
        e.preventDefault();
        attachments.openFileDialog();
      }}
    >
      <Paperclip className="size-4" />
    </PromptInputButton>
  );
}

function UserMessageBody({ message }: { message: UIMessage }) {
  return (
    <div className="space-y-2">
      {message.parts.map((part, i) => {
        if (part.type === "text") {
          return (
            <p key={i} className="whitespace-pre-wrap text-white">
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
    <div className="prose prose-invert prose-sm max-w-none prose-p:text-white prose-li:text-white prose-headings:text-white prose-a:text-persona-vee">
      <ReactMarkdown components={{ strong: ColoredStrong }}>{text}</ReactMarkdown>
    </div>
  );
}

function ColoredStrong({ children }: { children?: React.ReactNode }) {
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
    return <video src={url} controls className="max-h-64 rounded-lg border border-border/60" />;
  }
  if (type.startsWith("audio/")) {
    return <audio src={url} controls className="w-full" />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 rounded-md border border-border/70 bg-background/50 px-3 py-1.5 text-xs text-white hover:border-border"
    >
      📎 {filename ?? "file"}
    </a>
  );
}