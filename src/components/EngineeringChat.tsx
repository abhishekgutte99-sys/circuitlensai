import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Loader2, Send, Trash2 } from "lucide-react";
import type { CapturedFrame } from "../types/circuit";

interface EngineeringChatProps {
  frame: CapturedFrame;
  isSending: boolean;
  onSendQuestion: (question: string) => void;
  onClearChat: () => void;
}

const STARTER_PROMPTS: Record<string, string[]> = {
  breadboard: [
    "What resistor value do I need if I switch to a 9V supply?",
    "How do I protect a 3.3V GPIO pin from a 5V sensor output?",
    "Which breadboard nodes should I probe first with a DMM?",
  ],
  schematic: [
    "Verify the gain or cutoff frequency calculation step by step.",
    "What happens to the output if I double the feedback resistor?",
    "Which standard E12 components match this design?",
  ],
  pcb: [
    "Where should I place multimeter probes to check the 5V rail?",
    "What are the most common cold-solder or decoupling faults here?",
    "How do I verify the clock crystal and reset pin state?",
  ],
  default: [
    "What resistor value do I need if I switch to a 9V supply?",
    "Walk me through powering this on safely for the first time.",
    "Summarize this circuit's working principle for my viva.",
  ],
};

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-bench-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded-xs bg-bench-elevated px-1 py-0.5 font-mono text-[12px] text-cyan-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAnswer({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-bench-muted">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span aria-hidden="true" className="text-bench-cyan">
                ·
              </span>
              <p className="flex-1">
                {renderInlineFormatting(line.replace(/^[-*•]\s+/, ""))}
              </p>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+\.)\s+(.*)$/);
          if (match) {
            return (
              <div key={idx} className="flex gap-2 pl-1">
                <span className="font-mono text-xs tabular-nums text-bench-dim pt-0.5">
                  {match[1]}
                </span>
                <p className="flex-1">{renderInlineFormatting(match[2])}</p>
              </div>
            );
          }
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

export function EngineeringChat({
  frame,
  isSending,
  onSendQuestion,
  onClearChat,
}: EngineeringChatProps) {
  const [draft, setDraft] = useState<string>("");

  const modeKey = frame.analysis?.detectedMode ?? "default";
  const prompts = STARTER_PROMPTS[modeKey] ?? STARTER_PROMPTS.default;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isSending) return;
    onSendQuestion(cleaned);
    setDraft("");
  };

  return (
    <section
      aria-label="Follow-up engineering Q&A"
      className="rounded-md border border-bench-border bg-bench-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-border px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-bench-ink">
            Follow-up Engineering Q&amp;A
          </h2>
          <p className="text-xs text-bench-dim">
            Contextual bench tutor pinned to{" "}
            <span className="text-bench-muted">
              {frame.analysis?.title || frame.label}
            </span>
          </p>
        </div>

        {frame.chatMessages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs text-bench-dim transition-colors hover:bg-bench-elevated hover:text-bench-ink"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear chat
          </button>
        )}
      </div>

      {/* Transcript */}
      <div className="max-h-[300px] overflow-y-auto px-4 py-4 sm:px-5">
        {frame.chatMessages.length === 0 ? (
          <div>
            <p className="text-xs text-bench-muted">
              Ask about component substitutions, power ratings, pinouts, or viva preparation:
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendQuestion(prompt)}
                  className="rounded-md border border-bench-border bg-bench-bg px-3 py-2 text-left text-xs text-bench-muted transition-colors hover:border-bench-cyan hover:text-bench-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {frame.chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === "user"
                    ? "ml-auto max-w-[85%] rounded-md border border-bench-border-strong bg-bench-elevated px-3.5 py-2.5"
                    : "max-w-[92%]"
                }
              >
                <div className="mb-1 flex items-center gap-2 text-[11px] font-mono text-bench-dim">
                  <span
                    className={
                      msg.role === "assistant" ? "text-bench-cyan" : "text-bench-muted"
                    }
                  >
                    {msg.role === "user" ? "You" : "CircuitLens AI"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                {msg.role === "user" ? (
                  <p className="text-sm text-bench-ink">{msg.content}</p>
                ) : (
                  <FormattedAnswer content={msg.content} />
                )}
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-xs text-bench-muted">
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-bench-cyan"
                  aria-hidden="true"
                />
                <span>Calculating response from captured circuit...</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input form */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-bench-border p-3 sm:px-5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={isSending}
          placeholder="Ask a follow-up question (e.g., What resistor value for a 9V supply?)"
          className="min-w-0 flex-1 rounded-md border border-bench-border bg-bench-bg px-3.5 py-2.5 text-sm text-bench-ink placeholder:text-bench-dim focus:border-bench-cyan focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isSending || draft.trim().length === 0}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-md bg-bench-cyan px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isSending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </section>
  );
}
