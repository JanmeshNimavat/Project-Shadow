import { Sidebar } from "../../components/Sidebar";
import { Topnav } from "../../components/Topnav";
import { SystemBanner } from "../../components/SystemBanner";
import { Chatbot } from "../../components/Chatbot";
import { BottomNav } from "../../components/BottomNav";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#0B0F14] text-[#F4F6F8]">
      <SystemBanner />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div className="hidden md:block shrink-0">
          <Sidebar />
        </div>
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden relative pb-14 md:pb-0">
          <Topnav />
          <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 md:px-6 md:py-5">
            {children}
          </main>
        </div>
      </div>
      <BottomNav />
      <Chatbot />
    </div>
  );
}
