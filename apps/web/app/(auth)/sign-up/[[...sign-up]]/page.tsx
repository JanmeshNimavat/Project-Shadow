import { SignUp } from "@clerk/nextjs";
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

        <SignUp
          appearance={{
            elements: {
              formButtonPrimary:
                "bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium rounded-lg shadow-none",
              card: "bg-[#13161C] border border-white/10 rounded-xl shadow-2xl",
              headerTitle: "text-[#F3F4F6] font-semibold tracking-tight",
              headerSubtitle: "text-[#717987] text-xs",
              socialButtonsBlockButton:
                "text-[#D1D5DB] border border-white/10 bg-[#181C24] hover:bg-[#1F242E] rounded-lg",
              dividerLine: "bg-white/10",
              dividerText: "text-[#717987] text-xs",
              formFieldLabel: "text-[#9CA3AF] text-xs font-medium",
              formFieldInput:
                "bg-[#0D1015] border border-white/10 text-white rounded-lg focus:border-[#3B82F6]",
              footerActionText: "text-[#717987] text-xs",
              footerActionLink: "text-[#60A5FA] hover:underline",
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
