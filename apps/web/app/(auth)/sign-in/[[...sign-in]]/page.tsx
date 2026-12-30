import { SignIn } from "@clerk/nextjs";
import Link from "next/link";

export default function Page() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <div className="w-full max-w-md flex flex-col items-center gap-7">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[var(--radius-active)] bg-[var(--accent)] flex items-center justify-center shadow-sm">
            <svg className="w-4 h-4 text-[var(--accent-fg)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.1} d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.1} d="M9 12l2 2 4-4" />
            </svg>
          </div>
          <div>
            <div className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
              Aegis
            </div>
            <div className="text-[11px] text-[var(--text-muted)] leading-tight">
              Security Workspace
            </div>
          </div>
        </Link>

        <SignIn
          appearance={{
            elements: {
              formButtonPrimary:
                "bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-medium rounded-[var(--radius-active)] shadow-none",
              card: "bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-[calc(var(--radius-active)+4px)] shadow-2xl",
              headerTitle: "text-[var(--text-primary)] font-semibold tracking-tight",
              headerSubtitle: "text-[var(--text-muted)] text-xs",
              socialButtonsBlockButton:
                "text-[var(--text-body)] border border-[var(--border-main)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] rounded-[var(--radius-active)]",
              dividerLine: "bg-[var(--border-main)]",
              dividerText: "text-[var(--text-muted)] text-xs",
              formFieldLabel: "text-[var(--text-secondary)] text-xs font-medium",
              formFieldInput:
                "bg-[var(--bg-input)] border border-[var(--border-main)] text-[var(--text-primary)] rounded-[var(--radius-active)] focus:border-[var(--accent)]",
              footerActionText: "text-[var(--text-muted)] text-xs",
              footerActionLink: "text-[var(--accent-text)] hover:underline",
            },
          }}
        />

        <Link
          href="/"
          className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
        >
          ← Continue in guest mode
        </Link>
      </div>
    </div>
  );
}
