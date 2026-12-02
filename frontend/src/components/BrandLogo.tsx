"use client";

import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  variant?: "dark" | "light";
  subtitle?: string;
}

export function BrandLogo({
  href = "/",
  variant = "dark",
  subtitle,
}: BrandLogoProps) {
  const isLight = variant === "light";

  return (
    <Link href={href} className="group inline-flex w-fit items-center gap-3">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25 transition group-hover:scale-105">
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
          <path d="M5 19h14" />
        </svg>
      </div>

      <div>
        <span
          className={`flex items-center gap-1.5 text-lg font-extrabold tracking-tight ${
            isLight ? "text-white" : "text-slate-900"
          }`}
        >
          Recruit
          <span
            className={`rounded-md px-1.5 py-0.5 text-xs font-extrabold tracking-wide ${
              isLight
                ? "bg-white/20 text-white backdrop-blur-xs"
                : "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80"
            }`}
          >
            AI
          </span>
        </span>
        {subtitle && (
          <span
            className={`block text-[11px] ${
              isLight ? "text-slate-200" : "text-slate-500"
            }`}
          >
            {subtitle}
          </span>
        )}
      </div>
    </Link>
  );
}
