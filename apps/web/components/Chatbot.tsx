"use client";

import { useState, useRef, useEffect, useMemo } from 'react';
import { useAuth } from '@clerk/nextjs';
import { toast } from 'sonner';
import { computeSha256Hex, extractIOCs } from '@repo/shared';
import { useThreats } from '../hooks/useThreats';
import { BUILTIN_PLUGINS, type PluginDefinition } from '../lib/plugins';
import { runPlugin } from '../lib/runPlugin';

type Message = {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  source?: string;
  pluginBadge?: string;
};

function makeMsgId(suffix: string): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${rand}-${suffix}`;
}

function buildLocalReply(query: string, threats: ReturnType<typeof useThreats.getState>['threats']): string {
  const q = query.toLowerCase();
  const total = threats.length;
  const malicious = threats.filter((t) => t.classification === 'Malicious');
  const suspicious = threats.filter((t) => t.classification === 'Suspicious');
  const openCases = threats.filter((t) => t.status === 'Open' || t.status === 'Investigating');

  if (q.includes('summary') || q.includes('status') || q.includes('how many') || q.includes('count')) {
    if (total === 0) {
      return 'No cases recorded yet. Submit an artifact in Artifact Analyzer or create a case in Case Docket.';
    }
    return `You have ${total} total case(s): ${malicious.length} malicious, ${suspicious.length} suspicious, and ${openCases.length} currently open or investigating. Latest case: ${threats[0]?.id} (${threats[0]?.threatType}).`;
  }

  if (q.includes('critical') || q.includes('malicious') || q.includes('high')) {
    if (malicious.length === 0) return 'No malicious-severity cases are currently recorded.';
    return `Malicious cases (${malicious.length}): ${malicious
      .slice(0, 5)
      .map((c) => `${c.id} (${c.threatType} — ${c.status})`)
      .join('; ')}.`;
  }

  if (q.includes('ioc') || q.includes('indicator') || /\bips?\b/.test(q) || q.includes('hash')) {
    const pastedIocs = extractIOCs(query);
    if (pastedIocs.length > 0) {
      return `Extracted IOCs: ${pastedIocs.join(', ')}. Use /ioc or open Artifact Analyzer to hash and log them.`;
    }
    const allIocs = Array.from(new Set(threats.flatMap((t) => t.indicators))).slice(0, 12);
    return allIocs.length > 0
      ? `Observed indicators (${allIocs.length}): ${allIocs.join(', ')}.`
      : 'No indicators have been extracted yet.';
  }

  const matchedCase = threats.find(
    (t) =>
      q.includes(t.id.toLowerCase()) ||
      t.threatType.toLowerCase().split(/\s+/).some((w) => w.length > 4 && q.includes(w)),
  );
  if (matchedCase) {
    return `${matchedCase.id} — ${matchedCase.threatType} (${matchedCase.classification}, ${matchedCase.confidenceScore}%, ${matchedCase.status}). Recommended action: ${matchedCase.recommendation}`;
  }

  return `Running in local mode (${total} cases indexed). Type "/" for plugins (/cve, /rdap, /url, /eml, /ioc, /mitre, /hash, /cases, /advisories), or ask for a summary or critical alerts.`;
}

const INITIAL_MESSAGE: Message = {
  id: 'init-1',
  sender: 'ai',
  text: 'Ask about your cases, paste an indicator, or type "/" to run an enabled tool plugin.',
  timestamp: new Date(0).toISOString(),
};

const QUICK_PROMPTS = [
  'Summarize workspace',
  'Critical cases',
  '/cve CVE-2024-3094',
];

export function Chatbot() {
  const { isSignedIn } = useAuth();
  const threats = useThreats((s) => s.threats);
  const enabledPluginIds = useThreats((s) => s.enabledPluginIds);
  const customPlugins = useThreats((s) => s.customPlugins);

  const [isOpen, setIsOpen] = useState(false);
  const [modeLabel, setModeLabel] = useState<'Cloud AI' | 'Local'>(
    isSignedIn ? 'Cloud AI' : 'Local',
  );
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const enabledPlugins = useMemo<PluginDefinition[]>(() => {
    const all = [...customPlugins, ...BUILTIN_PLUGINS];
    return all.filter((p) => enabledPluginIds.includes(p.id));
  }, [customPlugins, enabledPluginIds]);

  const slashSuggestions = useMemo(() => {
    if (!inputValue.startsWith('/')) return [];
    const cmdPart = inputValue.split(/\s+/)[0]?.toLowerCase() ?? '/';
    if (inputValue.includes(' ')) return [];
    return enabledPlugins.filter((p) => p.slashCommand.startsWith(cmdPart));
  }, [inputValue, enabledPlugins]);

  useEffect(() => {
    setModeLabel(isSignedIn ? 'Cloud AI' : 'Local');
  }, [isSignedIn]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? inputValue).trim();
    if (!text || isTyping) return;

    const userMessage: Message = {
      id: makeMsgId('u'),
      sender: 'user',
      text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInputValue('');
    setIsTyping(true);

    try {
      if (text.startsWith('/')) {
        const spaceIdx = text.indexOf(' ');
        const cmd = (spaceIdx === -1 ? text : text.slice(0, spaceIdx)).toLowerCase();
        const arg = spaceIdx === -1 ? '' : text.slice(spaceIdx + 1).trim();
        const matched = enabledPlugins.find((p) => p.slashCommand === cmd);
        if (matched) {
          const result = await runPlugin(matched, arg || matched.exampleInput, threats);
          setMessages((prev) => [
            ...prev,
            {
              id: makeMsgId('plg'),
              sender: 'ai',
              text: result.output,
              timestamp: new Date().toISOString(),
              source: matched.permission === 'LOCAL_ONLY' ? 'local-plugin' : 'network-plugin',
              pluginBadge: `${matched.slashCommand} · ${matched.name}`,
            },
          ]);
          return;
        }
        setMessages((prev) => [
          ...prev,
          {
            id: makeMsgId('unknown-cmd'),
            sender: 'ai',
            text: `Unknown or disabled command "${cmd}". Available commands: ${enabledPlugins.map((p) => p.slashCommand).join(', ') || 'none'}.`,
            timestamp: new Date().toISOString(),
            source: 'local',
          },
        ]);
        return;
      }

      const cvePlugin = enabledPlugins.find((p) => p.id === 'cve-lookup');
      const cveHit = text.match(/\bCVE-\d{4}-\d{4,7}\b/i);
      if (cvePlugin && cveHit && !isSignedIn) {
        setMessages((prev) => [
          ...prev,
          {
            id: makeMsgId('auto-cve'),
            sender: 'ai',
            text: `Detected ${cveHit[0].toUpperCase()}. Sign in to run live CVE lookups via /cve (local plugins like /ioc, /url, /eml, /mitre, /hash, and /cases work without signing in).`,
            timestamp: new Date().toISOString(),
            source: 'local',
            pluginBadge: cvePlugin.slashCommand,
          },
        ]);
        return;
      }

      if (!isSignedIn) {
        setModeLabel('Local');
        setMessages((prev) => [
          ...prev,
          {
            id: makeMsgId('l'),
            sender: 'ai',
            text: buildLocalReply(text, threats),
            timestamp: new Date().toISOString(),
            source: 'local',
          },
        ]);
        return;
      }

      const caseContext = threats.slice(0, 15).map((t) => ({
        id: t.id,
        threatType: t.threatType,
        classification: t.classification,
        status: t.status,
        confidenceScore: t.confidenceScore,
        indicators: t.indicators.slice(0, 8),
        timestamp: t.timestamp,
      }));

      const apiMessages = nextHistory
        .filter((m) => m.id !== 'init-1')
        .slice(-10)
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text.slice(0, 4000),
        }));

      const pluginInstructions = enabledPlugins
        .filter((p) => p.kind === 'prompt' && p.systemInstruction)
        .slice(0, 5)
        .map((p) => `${p.name}: ${p.systemInstruction!.slice(0, 700)}`);

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          caseContext,
          pluginInstructions,
        }),
      });

      if (!res.ok) {
        setModeLabel('Local');
        setMessages((prev) => [
          ...prev,
          {
            id: makeMsgId('fb'),
            sender: 'ai',
            text: buildLocalReply(text, threats),
            timestamp: new Date().toISOString(),
            source: 'local',
          },
        ]);
        return;
      }

      const data = await res.json();
      setModeLabel('Cloud AI');
      setMessages((prev) => [
        ...prev,
        {
          id: makeMsgId('a'),
          sender: 'ai',
          text: String(data.reply ?? 'No reply returned.'),
          timestamp: new Date().toISOString(),
          source: String(data.source ?? 'cloud-ai'),
        },
      ]);
    } catch {
      setModeLabel('Local');
      setMessages((prev) => [
        ...prev,
        {
          id: makeMsgId('err'),
          sender: 'ai',
          text: buildLocalReply(text, threats),
          timestamp: new Date().toISOString(),
          source: 'local',
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleAttachFile = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const sha256 = await computeSha256Hex(buf);
      const isText =
        file.type.startsWith('text/') ||
        /\.(txt|log|csv|json|sql|eml|ps1|sh)$/i.test(file.name);
      const snippet = isText
        ? new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 2000))
        : '';
      const msg = snippet
        ? `/ioc ${snippet}`
        : `/hash ${file.name} (${file.size} bytes, SHA-256: ${sha256})`;
      setInputValue(msg.slice(0, 3800));
    } catch {
      toast.error('Unable to read or hash the attached file.');
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-5 right-4 md:right-6 z-[100] flex flex-col items-end gap-2.5 pointer-events-none no-print">
      {isOpen && (
        <div className="pointer-events-auto w-[calc(100vw-2rem)] max-w-[390px] h-[500px] max-h-[calc(100vh-140px)] ui-modal overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0 bg-[var(--bg-elevated)]">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-[var(--radius-active)] bg-[var(--accent-soft)] flex items-center justify-center">
                <span
                  className={`w-2 h-2 rounded-full ${
                    modeLabel === 'Cloud AI' ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
                  }`}
                />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-[var(--text-primary)] leading-tight">
                  Copilot
                </div>
                <div className="text-[11px] text-[var(--text-muted)] leading-tight">
                  {modeLabel} · {enabledPlugins.length} plugins enabled
                </div>
              </div>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setMessages([INITIAL_MESSAGE])}
                className="ui-btn-ghost h-7 px-2 text-[11px]"
              >
                Clear
              </button>
              <button
                type="button"
                aria-label="Close copilot"
                onClick={() => setIsOpen(false)}
                className="ui-close-btn"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[var(--bg-panel)]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                {msg.pluginBadge && (
                  <span className="mb-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    {msg.pluginBadge}
                  </span>
                )}
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words rounded-xl ${
                    msg.sender === 'user'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] rounded-br-sm'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-body)] border border-[var(--border-subtle)] rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && !isTyping && (
              <div className="pt-2 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="px-2.5 py-1.5 rounded-full border border-[var(--border-main)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {isTyping && (
              <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)] px-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                <span>Thinking...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Slash command menu */}
          {slashSuggestions.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] max-h-40 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {slashSuggestions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setInputValue(`${p.slashCommand} `)}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 text-[12px]"
                >
                  <span className="font-mono font-medium text-[var(--accent-text)]">
                    {p.slashCommand}
                  </span>
                  <span className="text-[var(--text-secondary)] truncate flex-1">
                    {p.name}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {p.permission === 'LOCAL_ONLY' ? 'Local' : 'Web'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Composer */}
          <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Attach artifact"
                onClick={() => fileInputRef.current?.click()}
                className="w-9 h-9 rounded-[var(--radius-active)] border border-[var(--border-main)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 transition-colors"
                title="Attach file to extract IOCs or SHA-256"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleAttachFile(file);
                  e.target.value = '';
                }}
              />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void sendMessage();
                }}
                placeholder='Ask anything or type "/"...'
                className="ui-input flex-1 h-9"
              />
              <button
                type="button"
                aria-label="Send message"
                onClick={() => void sendMessage()}
                disabled={!inputValue.trim() || isTyping}
                className="ui-btn-primary w-9 h-9 p-0 shrink-0"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="pointer-events-auto h-10 px-4 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] shadow-lg flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)] transition-all"
      >
        <span
          className={`w-2 h-2 rounded-full ${
            modeLabel === 'Cloud AI' ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
          }`}
        />
        <span>{isOpen ? 'Close Copilot' : 'Ask Copilot'}</span>
      </button>
    </div>
  );
}
