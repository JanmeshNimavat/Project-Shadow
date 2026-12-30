import "./globals.css";
import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";
import { AppearanceProvider } from "../components/AppearanceProvider";

export const viewport: Viewport = {
  themeColor: "#0C0E12",
};

export const metadata: Metadata = {
  title: "Aegis — Cyber Case Management & Threat Intelligence",
  description:
    "Modern cybercrime case management, artifact triage, evidence integrity, and threat intelligence workspace.",
  manifest: "/manifest.json",
};

// Apply saved theme, font, radius, density, and zoom before first paint (no flash).
const THEME_BOOT_SCRIPT = `
try {
  var raw = localStorage.getItem('aegis_threats');
  var root = document.documentElement;
  if (raw) {
    var parsed = JSON.parse(raw);
    var ap = parsed && parsed.state && parsed.state.appearance;
    var ver = parsed && typeof parsed.version === 'number' ? parsed.version : 0;
    if (ap) {
      var tMap = {'qradar-dark':'obsidian-blue','splunk-midnight':'abyssal-teal','carbon-light':'daylight-slate'};
      var fMap = {'ibm-sans':'enterprise-sans'};
      var fonts = {
        'enterprise-sans': '-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", system-ui, "Helvetica Neue", Arial, sans-serif',
        'geometric': '"Inter", "Aptos", "Helvetica Neue", Arial, system-ui, sans-serif',
        'editorial': 'Georgia, "Cambria", "Times New Roman", serif',
        'terminal-mono': '"Cascadia Mono", "Consolas", ui-monospace, SFMono-Regular, monospace',
        'readable': 'Verdana, "Tahoma", "Segoe UI", sans-serif'
      };
      var radii = { sharp: '0px', tactical: '4px', balanced: '8px', soft: '12px' };
      var theme = tMap[ap.theme] || ap.theme || 'obsidian-blue';
      var isLight = theme === 'daylight-slate';
      root.setAttribute('data-theme', theme);
      root.classList.toggle('dark', !isLight);
      root.style.colorScheme = isLight ? 'light' : 'dark';
      var fk = fMap[ap.font] || ap.font;
      if (fonts[fk]) root.style.setProperty('--font-active', fonts[fk]);
      var rk = (ver < 7 && (!ap.radius || ap.radius === 'tactical')) ? 'balanced' : (ap.radius || 'balanced');
      root.setAttribute('data-radius', rk);
      if (radii[rk]) root.style.setProperty('--radius-active', radii[rk]);
      if (ap.density) root.setAttribute('data-density', ap.density);
      if (ap.bgPattern) root.setAttribute('data-pattern', ap.bgPattern);
      if (ap.highContrast) root.setAttribute('data-contrast', 'high');
      if (ap.reducedMotion) root.setAttribute('data-motion', 'reduced');
      if (typeof ap.zoom === 'number' && ap.zoom >= 75 && ap.zoom <= 150) {
        root.style.fontSize = (16 * ap.zoom / 100) + 'px';
      }
      if (ap.customAccent && /^#[0-9a-fA-F]{6}$/.test(ap.customAccent)) {
        root.style.setProperty('--accent', ap.customAccent);
        root.style.setProperty('--accent-text', ap.customAccent);
        root.style.setProperty('--accent-soft', ap.customAccent + '22');
      }
    }
  }
} catch (_) {}
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider>
      <html lang="en" className="dark" data-theme="obsidian-blue" data-radius="balanced" suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        </head>
        <body className="font-sans bg-[var(--bg-canvas)] text-[var(--text-primary)] selection:bg-[var(--accent-soft)] selection:text-[var(--text-primary)] antialiased">
          <AppearanceProvider>{children}</AppearanceProvider>
          <Toaster
            theme="system"
            position="bottom-right"
            toastOptions={{
              style: {
                background: "var(--bg-panel)",
                border: "1px solid var(--border-strong)",
                borderRadius: "var(--radius-active)",
                color: "var(--text-primary)",
                fontSize: "13px",
                boxShadow: "var(--shadow-overlay)",
              },
            }}
          />
        </body>
      </html>
    </ClerkProvider>
  );
}
