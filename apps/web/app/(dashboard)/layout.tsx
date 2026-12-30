import { Sidebar } from "../../components/Sidebar";
import { Topnav } from "../../components/Topnav";
import { Chatbot } from "../../components/Chatbot";
import { BottomNav } from "../../components/BottomNav";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="hidden md:block shrink-0">
        <Sidebar />
      </div>
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden relative pb-16 md:pb-0">
        <Topnav />
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="max-w-[1440px] mx-auto px-4 py-5 pb-16 md:px-7 md:py-6 md:pb-16">
            {children}
          </div>
        </main>
      </div>
      <BottomNav />
      <Chatbot />
    </div>
  );
}
