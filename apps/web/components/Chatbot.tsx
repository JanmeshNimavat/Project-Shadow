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

function buildLocalReply(query: string, threats: ReturnType<typeof useThreats.getState>['threats']): string {
  const q = query.toLowerCase();
  const total = threats.length;
  const malicious = threats.filter((t) => t.classification === 'Malicious');
  const suspicious = threats.filter((t) => t.classification === 'Suspicious');
  const openCases = threats.filter((t) => t.status === 'Open' || t.status === 'Investigating');

  if (q.includes('summary') || q.includes('status') || q.includes('how many') || q.includes('count')) {
    if (total === 0) {
      return 'WORKSPACE: 0 recorded cases. Submit telemetry via Artifact Analyzer (ATI) or open a manual incident record.';
    }
    return `SUMMARY: ${total} total | ${malicious.length} MALICIOUS | ${suspicious.length} SUSPICIOUS | ${openCases.length} OPEN/INVESTIGATING. Latest: ${threats[0]?.id} (${threats[0]?.threatType}).`;
  }

  if (q.includes('critical') || q.includes('malicious') || q.includes('high')) {
    if (malicious.length === 0) return 'No MALICIOUS-severity offenses currently recorded.';
    return `CRITICAL (${malicious.length}): ${malicious
      .slice(0, 5)
      .map((c) => `${c.id} [${c.threatType} / ${c.status}]`)
      .join('; ')}.`;
  }

  if (q.includes('ioc') || q.includes('indicator') || /\bips?\b/.test(q) || q.includes('hash')) {
    const pastedIocs = extractIOCs(query);
    if (pastedIocs.length > 0) {
      return `EXTRACTED IOCs: ${pastedIocs.join(', ')}. Run /ioc or submit to ATI Engine to hash and persist.`;
    }
    const allIocs = Array.from(new Set(threats.flatMap((t) => t.indicators))).slice(0, 12);
    return allIocs.length > 0
      ? `ACTIVE IOCs (${allIocs.length}): ${allIocs.join(', ')}.`
      : 'No indicators extracted across recorded cases.';
  }

  const matchedCase = threats.find(
    (t) =>
      q.includes(t.id.toLowerCase()) ||
      t.threatType.toLowerCase().split(/\s+/).some((w) => w.length > 4 && q.includes(w)),
  );
  if (matchedCase) {
    return `${matchedCase.id} :: ${matchedCase.threatType} [${matchedCase.classification.toUpperCase()} / ${matchedCase.confidenceScore}% / ${matchedCase.status.toUpperCase()}]. ACTION: ${matchedCase.recommendation}`;
  }

  return `LOCAL MODE (${total} cases indexed). Type "/" to invoke plugins (/cve, /rdap, /url, /ioc, /mitre, /hash, /cases, /advisories), or ask "summary" / "critical".`;
}

const INITIAL_MESSAGE: Message = {
  id: 'init-1',
  sender: 'ai',
  text: 'ATI Copilot ready. Type "/" to run plugins (/cve, /rdap, /url, /ioc, /mitre, /hash, /cases, /advisories) or ask about your workspace.',
  timestamp: new Date(0).toISOString(),
};

export function Chatbot() {
  const { isSignedIn } = useAuth();
  const threats = useThreats((s) => s.threats);
  const enabledPluginIds = useThreats((s) => s.enabledPluginIds);
  const customPlugins = useThreats((s) => s.customPlugins);

  const [isOpen, setIsOpen] = useState(false);
  const [modeLabel, setModeLabel] = useState<'CLOUD AI' | 'LOCAL'>(
    isSignedIn ? 'CLOUD AI' : 'LOCAL',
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
    setModeLabel(isSignedIn ? 'CLOUD AI' : 'LOCAL');
  }, [isSignedIn]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const sendMessage = async () => {
    const text = inputValue.trim();
    if (!text || isTyping) return;

    const userMessage: Message = {
      id: `${Date.now()}-u`,
      sender: 'user',
      text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInputValue('');
    setIsTyping(true);

    try {
      // 1. Explicit slash command invokes matching enabled plugin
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
              id: `${Date.now()}-plg`,
              sender: 'ai',
              text: result.output,
              timestamp: new Date().toISOString(),
              source: matched.permission === 'LOCAL_ONLY' ? 'local-plugin' : 'network-plugin',
              pluginBadge: `${matched.slashCommand} · ${matched.name}`,
            },
          ]);
          return;
        }
      }

      // 2. Auto-detect CVE ID if cve-lookup plugin is enabled
      const cvePlugin = enabledPlugins.find((p) => p.id === 'cve-lookup');
      const cveHit = text.match(/\bCVE-\d{4}-\d{4,7}\b/i);
      if (cvePlugin && cveHit && !isSignedIn) {
        const result = await runPlugin(cvePlugin, cveHit[0], threats);
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-auto-cve`,
            sender: 'ai',
            text: result.output,
            timestamp: new Date().toISOString(),
            source: 'network-plugin',
            pluginBadge: `AUTO ${cvePlugin.slashCommand} · ${cvePlugin.name}`,
          },
        ]);
        return;
      }

      // 3. Local mode fallback when signed out
      if (!isSignedIn) {
        setModeLabel('LOCAL');
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-l`,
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
        setModeLabel('LOCAL');
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-fb`,
            sender: 'ai',
            text: buildLocalReply(text, threats),
            timestamp: new Date().toISOString(),
            source: 'local',
          },
        ]);
        return;
      }

      const data = await res.json();
      setModeLabel('CLOUD AI');
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          sender: 'ai',
          text: String(data.reply ?? 'No reply returned.'),
          timestamp: new Date().toISOString(),
          source: String(data.source ?? 'cloud-ai'),
        },
      ]);
    } catch {
      setModeLabel('LOCAL');
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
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
    <div className="fixed bottom-16 md:bottom-0 right-3 md:right-6 z-[100] flex flex-col items-end pointer-events-none no-print">
      {isOpen && (
        <div className="pointer-events-auto w-[calc(100vw-1.5rem)] max-w-[410px] h-[460px] max-h-[calc(100vh-120px)] bg-[#0E131A] border border-[#384658] border-b-0 flex flex-col shadow-2xl">
          {/* Console titlebar */}
          <div className="h-9 px-3 bg-[#181F29] border-b border-[#26303D] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 ${
                  modeLabel === 'CLOUD AI' ? 'bg-[#24A148]' : 'bg-[#F1C21B]'
                }`}
              />
              <span className="text-[11px] font-mono font-semibold tracking-[0.08em] text-white">
                ATI COPILOT
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 border border-[#384658] text-[#A8B3C2]">
                {modeLabel} · {enabledPlugins.length} PLG
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMessages([INITIAL_MESSAGE])}
                className="px-2 py-0.5 text-[10px] font-mono text-[#7E8B9B] hover:text-white"
              >
                CLR
              </button>
              <button
                type="button"
                aria-label="Minimize copilot"
                onClick={() => setIsOpen(false)}
                className="px-1.5 py-0.5 text-xs font-mono text-[#7E8B9B] hover:text-white"
              >
                _
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 p-3 overflow-y-auto space-y-2.5 bg-[#0B0F14]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`border-l-2 pl-2.5 py-1 ${
                  msg.sender === 'user'
                    ? 'border-[#0F62FE] bg-[#12171F]'
                    : 'border-[#08BDBA] bg-[#0F141B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[9px] font-mono text-[#6A788A] mb-0.5 flex-wrap">
                  <span className={msg.sender === 'user' ? 'text-[#4589FF]' : 'text-[#08BDBA]'}>
                    {msg.sender === 'user'
                      ? 'ANALYST'
                      : msg.source === 'local'
                      ? 'ATI // LOCAL'
                      : msg.source?.includes('plugin')
                      ? 'ATI // PLUGIN'
                      : `ATI // ${(msg.source ?? 'AI').toUpperCase()}`}
                  </span>
                  {msg.pluginBadge && (
                    <span className="px-1.5 py-0.2 bg-[#0F62FE]/15 border border-[#0F62FE]/40 text-[#4589FF]">
                      {msg.pluginBadge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#E6EBF1] font-mono whitespace-pre-wrap break-words leading-relaxed">
                  {msg.text}
                </p>
              </div>
            ))}
            {isTyping && (
              <div className="text-[10px] font-mono text-[#08BDBA] animate-pulse pl-2">
                &gt; executing...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Slash command autocomplete popup */}
          {slashSuggestions.length > 0 && (
            <div className="border-t border-[#26303D] bg-[#12171F] max-h-40 overflow-y-auto divide-y divide-[#1C2430]">
              {slashSuggestions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setInputValue(`${p.slashCommand} `)}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#181F29] flex items-center justify-between gap-2 text-[11px] font-mono"
                >
                  <span className="text-[#08BDBA] font-bold">{p.slashCommand}</span>
                  <span className="text-[#9AA6B5] truncate flex-1">{p.name}</span>
                  <span className="text-[9px] text-[#6A788A]">{p.permission === 'LOCAL_ONLY' ? 'LOCAL' : 'NET'}</span>
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <div className="p-2.5 border-t border-[#26303D] bg-[#12171F]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Attach artifact"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-2 border border-[#26303D] bg-[#0B0F14] text-[#7E8B9B] hover:text-white shrink-0"
                title="Attach file to extract IOCs / SHA-256"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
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
                placeholder='> Type "/" for plugins or ask...'
                className="flex-1 h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs font-mono text-white focus:outline-none focus:border-[#0F62FE] placeholder:text-[#5C6A7B]"
              />
              <button
                type="button"
                onClick={() => void sendMessage()}
                disabled={!inputValue.trim() || isTyping}
                className="h-8 px-3 bg-[#0F62FE] hover:bg-[#0353E9] disabled:opacity-40 text-white text-[10px] font-mono uppercase tracking-wider shrink-0"
              >
                RUN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Docked enterprise console tab */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="pointer-events-auto h-8 px-3.5 bg-[#12171F] hover:bg-[#181F29] border border-[#384658] md:border-b-0 flex items-center gap-2 text-[11px] font-mono font-semibold tracking-[0.08em] text-[#E6EBF1] transition-colors"
      >
        <span
          className={`w-1.5 h-1.5 ${
            modeLabel === 'CLOUD AI' ? 'bg-[#24A148]' : 'bg-[#F1C21B]'
          }`}
        />
        <span>ATI COPILOT</span>
        <span className="text-[9px] text-[#7E8B9B]">{isOpen ? '▾' : '▴'}</span>
      </button>
    </div>
  );
}
