import {
  CheckCircle2,
  XCircle,
  Award,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import type { DetectionResult } from '@/types';

interface ResultsPanelProps {
  result: DetectionResult | null;
}

export function ResultsPanel({ result }: ResultsPanelProps) {
  if (!result) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-4 text-center">
        <ScanIcon />
        <p className="mt-4 text-sm font-medium text-rice-500">
          Detection results will appear here
        </p>
        <p className="mt-1 text-xs text-rice-400">
          Upload a photo or start live camera scan
        </p>
      </div>
    );
  }

  const isStandard = result.grade === 'standard';
  const isUnknown = result.grade === 'unknown';
  const pct = Math.round(result.standardRatio * 100);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      {/* Grade badge */}
      <div
        className={`rounded-2xl p-4 ${
          isUnknown
            ? 'bg-rice-50 ring-1 ring-rice-200'
            : isStandard
              ? 'bg-gradient-to-br from-green-50 to-emerald-50 ring-1 ring-green-200'
              : 'bg-gradient-to-br from-amber-50 to-orange-50 ring-1 ring-amber-200'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isUnknown
                ? 'bg-rice-200 text-rice-700'
                : isStandard
                  ? 'bg-green-600 text-white'
                  : 'bg-amber-600 text-white'
            }`}
          >
            {isUnknown ? (
              <AlertTriangle className="h-5 w-5" />
            ) : isStandard ? (
              <Award className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-rice-500">
              Quality Grade
            </p>
            <h3
              className={`font-display text-xl font-bold leading-tight ${
                isUnknown
                  ? 'text-rice-800'
                  : isStandard
                    ? 'text-green-800'
                    : 'text-amber-800'
              }`}
            >
              {isUnknown ? 'No Grains Detected' : isStandard ? 'Standard' : 'Sub-Standard'}
            </h3>
          </div>
        </div>
        <p className="mt-2 text-xs text-rice-700 leading-relaxed">{result.summary}</p>
      </div>

      {/* Stat pills */}
      <div className="grid grid-cols-3 gap-2">
        <Pill
          icon={<Sparkles className="h-4 w-4" />}
          label="Total"
          value={result.totalGrains}
          className="bg-rice-50 text-rice-700 ring-rice-200"
        />
        <Pill
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="Standard"
          value={result.standardCount}
          className="bg-green-50 text-green-700 ring-green-200"
        />
        <Pill
          icon={<XCircle className="h-4 w-4" />}
          label="Sub-Std"
          value={result.subStandardCount}
          className="bg-amber-50 text-amber-700 ring-amber-200"
        />
      </div>

      {/* Progress bar */}
      {result.totalGrains > 0 && (
        <div>
          <div className="mb-1 flex items-center justify-between text-xs font-medium text-rice-700">
            <span>Quality ratio</span>
            <span>{pct}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-rice-100 ring-1 ring-rice-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-green-500 to-emerald-600 transition-all duration-700 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {/* Per-class tags */}
      {result.predictions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {aggregateClasses(result.predictions).map((c) => (
            <span
              key={c.name}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                c.bucket === 'standard'
                  ? 'bg-green-100 text-green-800 ring-1 ring-green-200'
                  : c.bucket === 'substandard'
                    ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-200'
                    : 'bg-rice-100 text-rice-700 ring-1 ring-rice-200'
              }`}
            >
              {c.bucket === 'standard' && <CheckCircle2 className="h-3 w-3" />}
              {c.bucket === 'substandard' && <XCircle className="h-3 w-3" />}
              {c.name} ({c.count})
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Pill({
  icon,
  label,
  value,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  className: string;
}) {
  return (
    <div className={`rounded-xl p-2.5 ring-1 ${className}`}>
      <div className="flex items-center gap-1">
        {icon}
        <span className="text-[10px] font-medium uppercase tracking-wide opacity-70">
          {label}
        </span>
      </div>
      <p className="mt-1 font-display text-lg font-bold leading-none">{value}</p>
    </div>
  );
}

function ScanIcon() {
  return (
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rice-100 text-rice-400">
      <Sparkles className="h-7 w-7" />
    </div>
  );
}

interface AggregatedClass {
  name: string;
  count: number;
  bucket: 'standard' | 'substandard' | 'other';
}

function aggregateClasses(
  predictions: { name: string; class: string }[],
): AggregatedClass[] {
  const map = new Map<string, AggregatedClass>();
  for (const p of predictions) {
    const name = p.name || p.class;
    if (!map.has(name)) {
      map.set(name, { name, count: 0, bucket: classifyLabel(name) });
    }
    map.get(name)!.count++;
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 8);
}

function classifyLabel(name: string): 'standard' | 'substandard' | 'other' {
  const norm = name.toLowerCase();
  if (/broken|damage|discolor|yellow|chalk|rot|fung|crack|immature|weed|black|sub/.test(norm))
    return 'substandard';
  if (/whole|good|normal|standard|premium|healthy|mature|unbroken/.test(norm))
    return 'standard';
  return 'other';
}
