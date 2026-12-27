"use client";

import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  BUILTIN_PLUGINS,
  CustomPluginSchema,
  PLUGIN_MANIFEST_SCHEMA,
  type PluginCategory,
  type PluginDefinition,
} from '../../../lib/plugins';
import { runPlugin, type PluginExecutionResult } from '../../../lib/runPlugin';
import { useThreats } from '../../../hooks/useThreats';

const CATEGORIES: ('All' | PluginCategory)[] = [
  'All',
  'Detection',
  'Enrichment',
  'Forensics',
  'Workspace',
  'Custom',
];

function permBadge(perm: PluginDefinition['permission']) {
  if (perm === 'LOCAL_ONLY') {
    return 'bg-[#24A148]/15 text-[#42BE65] border-[#24A148]/40';
  }
  if (perm === 'NETWORK_READ') {
    return 'bg-[#0F62FE]/15 text-[#4589FF] border-[#0F62FE]/40';
  }
  return 'bg-[#F1C21B]/15 text-[#F1C21B] border-[#F1C21B]/40';
}

export default function PluginsPage() {
  const {
    threats,
    enabledPluginIds,
    customPlugins,
    togglePlugin,
    addCustomPlugin,
    removeCustomPlugin,
    importCustomPlugins,
  } = useThreats();

  const [category, setCategory] = useState<'All' | PluginCategory>('All');
  const [search, setSearch] = useState('');
  const [activeTestPlugin, setActiveTestPlugin] = useState<PluginDefinition | null>(null);
  const [testInput, setTestInput] = useState('');
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<PluginExecutionResult | null>(null);

  // Add Custom Plugin Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [pName, setPName] = useState('');
  const [pSlash, setPSlash] = useState('/custom');
  const [pKind, setPKind] = useState<'prompt' | 'webhook'>('prompt');
  const [pDesc, setPDesc] = useState('');
  const [pUrl, setPUrl] = useState('');
  const [pMethod, setPMethod] = useState<'GET' | 'POST'>('POST');
  const [pInstruction, setPInstruction] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  const allPlugins = useMemo(
    () => [...customPlugins, ...BUILTIN_PLUGINS],
    [customPlugins],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPlugins.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slashCommand.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [allPlugins, category, search]);

  const openSandbox = (plugin: PluginDefinition) => {
    setActiveTestPlugin(plugin);
    setTestInput(plugin.exampleInput);
    setTestResult(null);
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTestPlugin) return;
    setTestRunning(true);
    setTestResult(null);
    const res = await runPlugin(activeTestPlugin, testInput, threats);
    setTestResult(res);
    setTestRunning(false);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const idSlug = pName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const normalizedSlash = pSlash.trim().startsWith('/')
      ? pSlash.trim().toLowerCase()
      : `/${pSlash.trim().toLowerCase()}`;

    const candidate = {
      id: idSlug || `plugin-${Date.now().toString(36)}`,
      name: pName.trim(),
      slashCommand: normalizedSlash,
      version: '1.0.0',
      author: 'Workspace User',
      category: 'Custom' as const,
      kind: pKind,
      description: pDesc.trim(),
      exampleInput: pKind === 'webhook' ? '1.1.1.1' : 'Investigate suspicious sign-in burst',
      endpointUrl: pKind === 'webhook' ? pUrl.trim() : undefined,
      httpMethod: pKind === 'webhook' ? pMethod : undefined,
      systemInstruction: pKind === 'prompt' ? pInstruction.trim() : undefined,
    };

    const parsed = CustomPluginSchema.safeParse(candidate);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Invalid plugin fields.');
      return;
    }
    if (pKind === 'webhook' && !parsed.data.endpointUrl) {
      toast.error('HTTPS endpoint URL is required for webhook plugins.');
      return;
    }
    if (pKind === 'prompt' && !parsed.data.systemInstruction) {
      toast.error('Playbook instruction text is required for prompt plugins.');
      return;
    }

    const pluginDef: PluginDefinition = {
      ...parsed.data,
      permission: pKind === 'webhook' ? 'NETWORK_READ' : 'PROMPT_EXTENSION',
    };
    addCustomPlugin(pluginDef);
    setShowAddModal(false);
    setPName('');
    setPSlash('/custom');
    setPDesc('');
    setPUrl('');
    setPInstruction('');
    toast.success(`Installed plugin "${pluginDef.name}" (${pluginDef.slashCommand}).`);
  };

  const handleExportManifest = () => {
    const manifest = {
      version: 1,
      exportedAt: new Date().toISOString(),
      plugins: customPlugins,
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aegis-plugins.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Exported custom plugin manifest.');
  };

  const handleImportManifest = async (file: File) => {
    try {
      const raw = JSON.parse(await file.text());
      const parsed = PLUGIN_MANIFEST_SCHEMA.safeParse(raw);
      if (!parsed.success) {
        toast.error('Invalid plugin manifest format.');
        return;
      }
      const defs: PluginDefinition[] = parsed.data.plugins.map((p) => ({
        ...p,
        permission: p.kind === 'webhook' ? 'NETWORK_READ' : 'PROMPT_EXTENSION',
      }));
      const count = importCustomPlugins(defs);
      toast.success(`Imported ${count} custom plugin(s).`);
    } catch {
      toast.error('Failed to read plugin manifest JSON.');
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-[#26303D]">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Plugins &amp; Tool Extensions Hub
          </h1>
          <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5 tabular">
            {enabledPluginIds.length} ENABLED · {BUILTIN_PLUGINS.length} BUILT-IN · {customPlugins.length} CUSTOM · USE SLASH COMMANDS INSIDE ATI COPILOT
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="h-8 px-3 bg-[#12171F] hover:bg-[#181F29] border border-[#384658] text-[11px] font-mono uppercase text-[#D0D8E2]"
          >
            Import JSON
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportManifest(f);
              e.target.value = '';
            }}
          />
          {customPlugins.length > 0 && (
            <button
              type="button"
              onClick={handleExportManifest}
              className="h-8 px-3 bg-[#12171F] hover:bg-[#181F29] border border-[#384658] text-[11px] font-mono uppercase text-[#D0D8E2]"
            >
              Export Manifest
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="h-8 px-3.5 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-mono font-semibold uppercase"
          >
            + Add Custom Plugin
          </button>
        </div>
      </div>

      {/* Category & Search Bar */}
      <div className="soc-panel p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 text-[10px] font-mono uppercase border ${
                category === cat
                  ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                  : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2] hover:bg-[#181F29]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search plugin or /command..."
          className="w-full sm:w-56 h-8 bg-[#0B0F14] border border-[#26303D] px-3 text-xs font-mono text-white focus:outline-none focus:border-[#0F62FE]"
        />
      </div>

      {/* Plugin Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((plugin) => {
          const enabled = enabledPluginIds.includes(plugin.id);
          return (
            <div
              key={plugin.id}
              className={`soc-panel p-4 flex flex-col justify-between gap-3 ${
                enabled ? 'border-l-2 border-l-[#0F62FE]' : 'opacity-75'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-[#08BDBA] bg-[#0B0F14] border border-[#26303D] px-1.5 py-0.5">
                        {plugin.slashCommand}
                      </span>
                      <span className={`px-1.5 py-0.5 text-[9px] font-mono uppercase border ${permBadge(plugin.permission)}`}>
                        {plugin.permission.replace('_', ' ')}
                      </span>
                    </div>
                    <h2 className="text-sm font-semibold text-white mt-2">
                      {plugin.name}
                    </h2>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${plugin.name}`}
                    onClick={() => {
                      togglePlugin(plugin.id);
                      toast.info(
                        `${plugin.name} ${enabled ? 'disabled' : 'enabled'}.`,
                      );
                    }}
                    className={`h-6 px-2 text-[9px] font-mono uppercase font-semibold border shrink-0 ${
                      enabled
                        ? 'bg-[#24A148]/20 border-[#24A148]/60 text-[#42BE65]'
                        : 'bg-[#0B0F14] border-[#384658] text-[#7E8B9B]'
                    }`}
                  >
                    {enabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <p className="text-xs text-[#9AA6B5] leading-relaxed">
                  {plugin.description}
                </p>
              </div>

              <div className="pt-2 border-t border-[#1C2430] flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="text-[#6A788A]">
                  {plugin.category.toUpperCase()} · v{plugin.version}
                </span>
                <div className="flex gap-1.5">
                  {plugin.kind !== 'builtin' && (
                    <button
                      type="button"
                      onClick={() => {
                        removeCustomPlugin(plugin.id);
                        toast.success(`Removed ${plugin.name}.`);
                      }}
                      className="px-2 py-1 border border-[#DA1E28]/40 text-[#FA4D56] hover:bg-[#DA1E28]/15"
                    >
                      REMOVE
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openSandbox(plugin)}
                    className="px-2.5 py-1 bg-[#181F29] hover:bg-[#222B38] border border-[#384658] text-[#E6EBF1]"
                  >
                    TEST RUN
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Test Sandbox Modal */}
      {activeTestPlugin && (
        <div
          className="fixed inset-0 z-[140] bg-black/75 flex items-center justify-center p-4 no-print"
          onClick={() => setActiveTestPlugin(null)}
        >
          <div
            className="w-full max-w-xl bg-[#0E131A] border border-[#384658] flex flex-col max-h-[88vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#181F29] border-b border-[#26303D] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] text-[#08BDBA]">
                  {activeTestPlugin.slashCommand} · SANDBOX
                </span>
                <h2 className="text-sm font-semibold text-white">
                  {activeTestPlugin.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTestPlugin(null)}
                className="text-xs font-mono text-[#7E8B9B] hover:text-white px-2 py-1 border border-[#384658]"
              >
                ESC
              </button>
            </div>
            <form onSubmit={(e) => void handleRunTest(e)} className="p-4 space-y-3 overflow-y-auto">
              <div>
                <label className="soc-label block mb-1">Plugin Input</label>
                <textarea
                  rows={3}
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  className="w-full bg-[#070A0E] border border-[#26303D] p-2.5 text-xs font-mono text-white resize-none"
                />
              </div>
              <button
                type="submit"
                disabled={testRunning}
                className="h-8 px-4 bg-[#0F62FE] hover:bg-[#0353E9] disabled:opacity-50 text-white text-[11px] font-mono font-semibold uppercase"
              >
                {testRunning ? 'EXECUTING...' : `RUN ${activeTestPlugin.slashCommand}`}
              </button>
              {testResult && (
                <div
                  className={`p-3 border font-mono text-xs whitespace-pre-wrap break-words ${
                    testResult.ok
                      ? 'bg-[#0B0F14] border-[#24A148]/50 text-[#E6EBF1]'
                      : 'bg-[#DA1E28]/10 border-[#DA1E28]/50 text-[#FA4D56]'
                  }`}
                >
                  {testResult.output}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Plugin Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[140] bg-black/75 flex items-center justify-center p-4 no-print"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={handleCreateCustom}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#0E131A] border border-[#384658] flex flex-col max-h-[90vh] overflow-hidden"
          >
            <div className="px-4 py-3 bg-[#181F29] border-b border-[#26303D] flex items-center justify-between">
              <h2 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-white">
                Register Custom Plugin / Connector
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-xs font-mono text-[#7E8B9B] hover:text-white"
              >
                ESC
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPKind('prompt')}
                  className={`h-8 text-[11px] font-mono uppercase border ${
                    pKind === 'prompt'
                      ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                      : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2]'
                  }`}
                >
                  Prompt Playbook
                </button>
                <button
                  type="button"
                  onClick={() => setPKind('webhook')}
                  className={`h-8 text-[11px] font-mono uppercase border ${
                    pKind === 'webhook'
                      ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                      : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2]'
                  }`}
                >
                  HTTPS Webhook Action
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="soc-label block mb-1">Plugin Name *</label>
                  <input
                    required
                    type="text"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="e.g., Ransomware Playbook"
                    className="w-full h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="soc-label block mb-1">Command *</label>
                  <input
                    required
                    type="text"
                    value={pSlash}
                    onChange={(e) => setPSlash(e.target.value)}
                    placeholder="/playbook"
                    className="w-full h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs font-mono text-[#08BDBA]"
                  />
                </div>
              </div>
              <div>
                <label className="soc-label block mb-1">Description *</label>
                <input
                  required
                  type="text"
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Short description of what this tool does"
                  className="w-full h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs text-white"
                />
              </div>

              {pKind === 'prompt' ? (
                <div>
                  <label className="soc-label block mb-1">Playbook / System Instruction *</label>
                  <textarea
                    required
                    rows={4}
                    value={pInstruction}
                    onChange={(e) => setPInstruction(e.target.value)}
                    placeholder="e.g., Respond using a 5-step containment checklist covering isolation, memory capture, IOC blocking, credential rotation, and reporting."
                    className="w-full bg-[#070A0E] border border-[#26303D] p-2.5 text-xs font-mono text-white resize-none"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-2">
                    <div className="col-span-3">
                      <label className="soc-label block mb-1">Public HTTPS Endpoint *</label>
                      <input
                        required
                        type="url"
                        value={pUrl}
                        onChange={(e) => setPUrl(e.target.value)}
                        placeholder="https://api.example.com/enrich"
                        className="w-full h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="soc-label block mb-1">Method</label>
                      <select
                        value={pMethod}
                        onChange={(e) => setPMethod(e.target.value as 'GET' | 'POST')}
                        className="w-full h-8 bg-[#0B0F14] border border-[#26303D] px-2 text-xs font-mono text-white"
                      >
                        <option value="POST">POST</option>
                        <option value="GET">GET</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-[#F1C21B]">
                    Security: Webhook execution requires sign-in, enforces HTTPS port 443, and blocks private/metadata IPs.
                  </p>
                </div>
              )}
            </div>
            <div className="px-4 py-3 bg-[#12171F] border-t border-[#26303D] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-8 px-3 bg-[#181F29] border border-[#384658] text-[11px] font-mono uppercase text-[#D0D8E2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 bg-[#0F62FE] text-white text-[11px] font-mono font-semibold uppercase"
              >
                Install Plugin
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
