import "./globals.css";
import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";
import { AppearanceProvider } from "../components/AppearanceProvider";

export const viewport: Viewport = {
  themeColor: "#0B0F14",
};

export const metadata: Metadata = {
  title: "AEGIS | Cyber Intelligence & SOC Operations Platform",
  description:
    "Enterprise Cyber Crime Case Management, Threat Intelligence & Digital Forensics Console",
  manifest: "/manifest.json",
};

// Tiny synchronous bootstrap script to apply saved theme/font/zoom before first paint (zero flash).
const THEME_BOOT_SCRIPT = `
try {
  var raw = localStorage.getItem('aegis_threats');
  var root = document.documentElement;
  if (raw) {
    var parsed = JSON.parse(raw);
    var ap = parsed && parsed.state && parsed.state.appearance;
    if (ap) {
      var tMap = {'qradar-dark':'obsidian-blue','splunk-midnight':'abyssal-teal','carbon-light':'daylight-slate'};
      var fMap = {'ibm-sans':'enterprise-sans'};
      var fonts = {
        'enterprise-sans': '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
        'geometric': '"Inter", "Aptos", "Helvetica Neue", Arial, system-ui, sans-serif',
        'editorial': 'Georgia, "Cambria", "Times New Roman", serif',
        'terminal-mono': '"Cascadia Mono", "Consolas", ui-monospace, SFMono-Regular, monospace',
        'readable': 'Verdana, "Tahoma", "Segoe UI", sans-serif'
      };
      var theme = tMap[ap.theme] || ap.theme || 'obsidian-blue';
      var isLight = theme === 'daylight-slate';
      root.setAttribute('data-theme', theme);
      root.classList.toggle('dark', !isLight);
      root.style.colorScheme = isLight ? 'light' : 'dark';
      var fk = fMap[ap.font] || ap.font;
      if (fonts[fk]) root.style.setProperty('--font-active', fonts[fk]);
      if (ap.radius) root.setAttribute('data-radius', ap.radius);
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
        root.style.setProperty('--accent-soft', ap.customAccent + '24');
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
      <html lang="en" className="dark" data-theme="obsidian-blue" suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        </head>
        <body className="font-sans bg-[#0B0F14] text-[#F4F6F8] selection:bg-[#0F62FE]/30 selection:text-white antialiased">
          <AppearanceProvider>{children}</AppearanceProvider>
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              style: {
                background: "var(--bg-panel)",
                border: "1px solid var(--border-strong)",
                borderRadius: "var(--radius-active)",
                color: "var(--text-primary)",
                fontSize: "12px",
              },
            }}
          />
        </body>
      </html>
    </ClerkProvider>
  );
}
