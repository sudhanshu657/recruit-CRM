"use client";

import Image from "next/image";
import Link from "next/link";
import { BrandLogo } from "./BrandLogo";

interface AuthSplitShellProps {
  activeTab: "login" | "signup";
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthSplitShell({
  activeTab,
  title,
  subtitle,
  children,
}: AuthSplitShellProps) {
  return (
    <main className="grid min-h-screen w-full bg-white lg:grid-cols-2">
      {/* LEFT HALF: Full-Height Recruitment Photo */}
      <div className="relative min-h-[260px] bg-slate-900 lg:min-h-screen">
        <Image
          src="/images/candidate01.jpg"
          alt="Recruiter and candidate having a conversation in a modern office"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/35 to-slate-900/20" />

        <div className="relative flex h-full flex-col justify-between p-6 text-white sm:p-10">
          <BrandLogo href="/" variant="light" />

          <div className="mt-20 max-w-lg space-y-3 lg:mt-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Smart Hiring & Candidate Portal
            </span>
            <h2 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              Connecting Talent with the Right Opportunities
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">
              Structured role templates, instant fit scoring, and effortless candidate applications—all in one unified workspace.
            </p>
          </div>
        </div>
      </div>

      {/* RIGHT HALF: Full-Height Sign In / Sign Up Panel */}
      <div className="flex items-center justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-md">
          {/* Tab Switcher */}
          <div className="mb-7 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <Link
              href="/login"
              className={`rounded-lg py-2.5 text-center text-xs font-bold transition sm:text-sm ${
                activeTab === "login"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className={`rounded-lg py-2.5 text-center text-xs font-bold transition sm:text-sm ${
                activeTab === "signup"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Sign Up
            </Link>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
          </div>

          {children}

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-700">
              Demo credentials (to explore):
            </p>
            <p className="mt-0.5">
              <span className="font-medium text-slate-700">Recruiter:</span>{" "}
              <code className="rounded bg-white px-1 py-0.5 text-slate-800">
                oberoisudhanshu215@gmail.com
              </code>
            </p>
            <p>
              <span className="font-medium text-slate-700">Candidate:</span>{" "}
              <code className="rounded bg-white px-1 py-0.5 text-slate-800">
                deep@gmail.com
              </code>
            </p>
            <p className="mt-0.5 text-slate-500">
              Password for both:{" "}
              <code className="rounded bg-white px-1 py-0.5 font-semibold text-slate-800">
                123456
              </code>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
