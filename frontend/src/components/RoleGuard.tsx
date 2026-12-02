"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types/resume";

export function RoleGuard({
  allowedRole,
  children,
}: {
  allowedRole: UserRole;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, authLoading } = useAuth();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role !== allowedRole) {
      router.replace(
        user.role === "candidate" ? "/candidate-portal" : "/jobs"
      );
    }
  }, [authLoading, user, allowedRole, router]);

  if (authLoading || !user || user.role !== allowedRole) {
    return (
      <div className="mx-auto flex min-h-[360px] max-w-7xl items-center justify-center px-4 py-12">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          Checking access...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
