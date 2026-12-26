"use client";

import { usePathname } from "next/navigation";
import { Navbar } from "./Navbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = pathname === "/login" || pathname === "/signup";
  const isFullScreenAttempt = Boolean(pathname?.endsWith("/attempt"));
  const isAIInterviewRoom = Boolean(pathname?.startsWith("/ai-interview-room"));

  if (isAuthPage || isFullScreenAttempt || isAIInterviewRoom) {
    return <div className="min-h-screen w-full bg-white">{children}</div>;
  }

  return (
    <>
      <Navbar />
      <div className="flex-1">{children}</div>
      <footer className="border-t border-slate-200/80 bg-white py-4 text-center text-xs text-slate-500">
        Recruit AI · Smart Job Templates, Resume Screening & Candidate Ranking
      </footer>
    </>
  );
}
