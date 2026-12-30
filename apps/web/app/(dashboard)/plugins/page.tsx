"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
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
  if (perm === 'LOCAL_ONLY') return { cls: 'ui-badge ui-badge-success', label: 'Local only' };
  if (perm === 'NETWORK_READ') return { cls: 'ui-badge ui-badge-info', label: 'Network read' };
  return { cls: 'ui-badge ui-badge-warning', label: 'Prompt tool' };
}

export default function PluginsPage() {
  const { isSignedIn } = useAuth();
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

  const [showAddModal, setShowAddModal] = useState(false);
  const [pName, setPName] = useState('');
  const [pSlash, setPSlash] = useState('/custom');
  const [pKind, setPKind] = useState<'prompt' | 'webhook'>('prompt');
  const [pDesc, setPDesc] = useState('');
  const [pUrl, setPUrl] = useState('');
  const [pMethod, setPMethod] = useState<'GET' | 'POST'>('POST');
  const [pInstruction, setPInstruction] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!activeTestPlugin && !showAddModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeTestPlugin) setActiveTestPlugin(null);
        else if (showAddModal) setShowAddModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTestPlugin, showAddModal]);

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
    toast.success(`Installed "${pluginDef.name}" (${pluginDef.slashCommand}).`);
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
    toast.success('Exported plugin manifest.');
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
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="ui-page-title">Plugins &amp; Tools</h1>
          <p className="ui-page-subtitle tabular">
            {enabledPluginIds.length} enabled · {BUILTIN_PLUGINS.length} built-in · {customPlugins.length} custom. Invoke any enabled tool in Copilot with <span className="font-mono">/</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="ui-btn-secondary"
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
              className="ui-btn-secondary"
            >
              Export manifest
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="ui-btn-primary"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add custom plugin
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="ui-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors ${
                category === cat
                  ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                  : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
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
          placeholder="Search plugins or /commands..."
          className="ui-input w-full sm:w-56"
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((plugin) => {
          const enabled = enabledPluginIds.includes(plugin.id);
          const badge = permBadge(plugin.permission);
          return (
            <div
              key={plugin.id}
              className={`ui-card p-5 flex flex-col justify-between gap-4 transition-opacity ${
                enabled ? '' : 'opacity-65'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[12px] font-medium text-[var(--accent-secondary)] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[var(--radius-active)] px-2 py-0.5">
                      {plugin.slashCommand}
                    </span>
                    <span className={badge.cls}>{badge.label}</span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${plugin.name}`}
                    onClick={() => {
                      togglePlugin(plugin.id);
                      toast.info(`${plugin.name} ${enabled ? 'disabled' : 'enabled'}.`);
                    }}
                    className="ui-switch"
                  >
                    <span className="ui-switch-thumb" />
                  </button>
                </div>

                <div>
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    {plugin.name}
                  </h2>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {plugin.description}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[var(--text-muted)]">
                  {plugin.category} · v{plugin.version}
                </span>
                <div className="flex gap-1.5">
                  {plugin.kind !== 'builtin' && (
                    <button
                      type="button"
                      onClick={() => {
                        removeCustomPlugin(plugin.id);
                        toast.success(`Removed ${plugin.name}.`);
                      }}
                      className="ui-btn-danger h-7 px-2.5 text-[11px]"
                    >
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openSandbox(plugin)}
                    className="ui-btn-secondary h-7 px-2.5 text-[11px]"
                  >
                    Test run
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sandbox Modal */}
      {activeTestPlugin && (
        <div
          className="fixed inset-0 z-[140] ui-overlay flex items-center justify-center p-4 no-print"
          onClick={() => setActiveTestPlugin(null)}
        >
          <div
            className="w-full max-w-xl ui-modal flex flex-col max-h-[88vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <span className="font-mono text-[11px] text-[var(--accent-secondary)]">
                  {activeTestPlugin.slashCommand} · Test sandbox
                </span>
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mt-0.5">
                  {activeTestPlugin.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close sandbox"
                onClick={() => setActiveTestPlugin(null)}
                className="ui-close-btn"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={(e) => void handleRunTest(e)} className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="ui-label block mb-1.5">Input</label>
                <textarea
                  rows={3}
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  className="ui-textarea w-full font-mono text-[12px] resize-none"
                />
              </div>
              {!isSignedIn &&
                activeTestPlugin.permission === 'NETWORK_READ' &&
                activeTestPlugin.id !== 'advisory-correlator' && (
                  <div className="p-3 rounded-[var(--radius-active)] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[12px] text-[var(--warning-text)]">
                    Sign in required to run live network lookups or custom webhooks.
                  </div>
                )}
              <button
                type="submit"
                disabled={testRunning}
                className="ui-btn-primary"
              >
                {testRunning ? 'Running...' : `Run ${activeTestPlugin.slashCommand}`}
              </button>
              {testResult && (
                <div
                  className={`p-3.5 rounded-[var(--radius-active)] border font-mono text-[12px] whitespace-pre-wrap break-words ${
                    testResult.ok
                      ? 'bg-[var(--bg-input)] border-[var(--success-border)] text-[var(--text-primary)]'
                      : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger-text)]'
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
          className="fixed inset-0 z-[140] ui-overlay flex items-center justify-center p-4 no-print"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={handleCreateCustom}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg ui-modal flex flex-col max-h-[90vh] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Add custom plugin
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAddModal(false)}
                className="ui-close-btn"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 p-1 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] gap-1">
                <button
                  type="button"
                  onClick={() => setPKind('prompt')}
                  className={`h-8 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium ${
                    pKind === 'prompt'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  Prompt playbook
                </button>
                <button
                  type="button"
                  onClick={() => setPKind('webhook')}
                  className={`h-8 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium ${
                    pKind === 'webhook'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  HTTPS webhook
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="ui-label block mb-1.5">Name</label>
                  <input
                    required
                    type="text"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="e.g., Ransomware Playbook"
                    className="ui-input w-full"
                  />
                </div>
                <div>
                  <label className="ui-label block mb-1.5">Command</label>
                  <input
                    required
                    type="text"
                    value={pSlash}
                    onChange={(e) => setPSlash(e.target.value)}
                    placeholder="/playbook"
                    className="ui-input w-full font-mono text-[var(--accent-secondary)]"
                  />
                </div>
              </div>
              <div>
                <label className="ui-label block mb-1.5">Description</label>
                <input
                  required
                  type="text"
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Short summary of what this tool does"
                  className="ui-input w-full"
                />
              </div>

              {pKind === 'prompt' ? (
                <div>
                  <label className="ui-label block mb-1.5">Playbook instruction</label>
                  <textarea
                    required
                    rows={4}
                    value={pInstruction}
                    onChange={(e) => setPInstruction(e.target.value)}
                    placeholder="e.g., Respond using a 5-step containment checklist covering isolation, memory capture, IOC blocking, credential rotation, and reporting."
                    className="ui-textarea w-full resize-none"
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-4 gap-2.5">
                    <div className="col-span-3">
                      <label className="ui-label block mb-1.5">Public HTTPS URL</label>
                      <input
                        required
                        type="url"
                        value={pUrl}
                        onChange={(e) => setPUrl(e.target.value)}
                        placeholder="https://api.example.com/enrich"
                        className="ui-input w-full font-mono text-[12px]"
                      />
                    </div>
                    <div>
                      <label className="ui-label block mb-1.5">Method</label>
                      <select
                        value={pMethod}
                        onChange={(e) => setPMethod(e.target.value as 'GET' | 'POST')}
                        className="ui-select w-full"
                      >
                        <option value="POST">POST</option>
                        <option value="GET">GET</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-[12px] text-[var(--warning-text)]">
                    Requires sign-in, enforces HTTPS on port 443, and blocks private or metadata IP addresses.
                  </p>
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 bg-[var(--bg-sidebar)] border-t border-[var(--border-subtle)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="ui-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="ui-btn-primary">
                Install plugin
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
