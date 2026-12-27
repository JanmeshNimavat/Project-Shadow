import "./globals.css";
import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";

export const viewport: Viewport = {
  themeColor: "#0B0F14",
};

export const metadata: Metadata = {
  title: "AEGIS | Cyber Intelligence & SOC Operations Platform",
  description:
    "Enterprise Cyber Crime Case Management, Threat Intelligence & Digital Forensics Console",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider>
      <html lang="en" className="dark">
        <body className="font-sans bg-[#0B0F14] text-[#F4F6F8] selection:bg-[#0F62FE]/30 selection:text-white antialiased">
          {children}
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              style: {
                background: "#12171F",
                border: "1px solid #384658",
                borderRadius: "2px",
                color: "#F4F6F8",
                fontSize: "12px",
              },
            }}
          />
        </body>
      </html>
    </ClerkProvider>
  );
}
