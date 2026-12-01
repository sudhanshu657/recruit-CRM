"use client";

interface ScoreRingProps {
  score: number;
  verdict: string;
}

export function ScoreRing({ score, verdict }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  let strokeColor = "#ef4444"; // rose
  let badgeClass = "bg-rose-50 text-rose-700 border-rose-200";
  if (clamped >= 80) {
    strokeColor = "#10b981"; // emerald
    badgeClass = "bg-emerald-50 text-emerald-700 border-emerald-200";
  } else if (clamped >= 65) {
    strokeColor = "#4f46e5"; // indigo
    badgeClass = "bg-indigo-50 text-indigo-700 border-indigo-200";
  } else if (clamped >= 45) {
    strokeColor = "#f59e0b"; // amber
    badgeClass = "bg-amber-50 text-amber-800 border-amber-200";
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative h-32 w-32">
        <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="10"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold tracking-tight text-slate-900">
            {clamped}
          </span>
          <span className="text-xs font-medium text-slate-500">out of 100</span>
        </div>
      </div>
      <span
        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${badgeClass}`}
      >
        {verdict}
      </span>
    </div>
  );
}
