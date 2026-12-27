import { SignIn } from "@clerk/nextjs";
import Link from "next/link";

export default function Page() {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center bg-[#0B0F14] bg-tactical-grid px-4 py-10"
      style={{ backgroundSize: "32px 32px" }}
    >
      <div className="fixed top-0 left-0 right-0 h-6 bg-[#070A0E] border-b border-[#26303D] px-4 flex items-center justify-between text-[10px] font-mono tracking-wider text-[#7E8B9B]">
        <span>AEGIS // IDENTITY ACCESS GATE</span>
        <span>LOCAL WORKSPACE · AUTHENTICATION</span>
      </div>

      <div className="w-full max-w-md flex flex-col items-center gap-6 mt-6">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-9 h-9 bg-[#0F62FE] rounded-[2px] flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold tracking-[0.14em] text-white leading-none">
              AEGIS
            </div>
            <div className="text-[10px] font-mono tracking-[0.12em] text-[#7E8B9B] mt-1">
              CYBER INTELLIGENCE &amp; SOC
            </div>
          </div>
        </Link>

        <SignIn
          appearance={{
            elements: {
              formButtonPrimary:
                "bg-[#0F62FE] hover:bg-[#0353E9] text-xs font-semibold uppercase tracking-wider rounded-[2px] shadow-none",
              card: "bg-[#12171F] border border-[#26303D] rounded-[2px] shadow-none",
              headerTitle: "text-[#F4F6F8] font-semibold tracking-tight",
              headerSubtitle: "text-[#7E8B9B] text-xs",
              socialButtonsBlockButton:
                "text-[#D0D8E2] border border-[#26303D] bg-[#181F29] hover:bg-[#222B38] rounded-[2px]",
              dividerLine: "bg-[#26303D]",
              dividerText: "text-[#7E8B9B] text-[10px] uppercase tracking-wider",
              formFieldLabel: "text-[#A8B3C2] text-xs uppercase tracking-wider",
              formFieldInput:
                "bg-[#0B0F14] border border-[#26303D] text-white rounded-[2px] focus:border-[#0F62FE]",
              footerActionText: "text-[#7E8B9B] text-xs",
              footerActionLink: "text-[#4589FF] hover:text-white",
            },
          }}
        />

        <Link
          href="/"
          className="text-[11px] font-mono text-[#7E8B9B] hover:text-white transition-colors"
        >
          ← Return to Guest Workspace (Local Analysis Mode)
        </Link>
      </div>
    </div>
  );
}
