import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResumeMatch AI — Job Templates & Resume Scorer",
  description:
    "Create structured job posts from templates, screen candidate resumes, and rank top matches out of 100.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <Navbar />
        <div className="flex-1">{children}</div>
        <footer className="border-t border-slate-200/80 bg-white py-4 text-center text-xs text-slate-500">
          ResumeMatch AI · Smart Job Templates, Resume Screening & Candidate Ranking
        </footer>
      </body>
    </html>
  );
}
