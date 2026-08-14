import { useState, useCallback } from 'react';
import { Wheat, ScanLine, MapPin } from 'lucide-react';
import { Detector } from '@/components/Detector';
import { ResultsPanel } from '@/components/ResultsPanel';
import { BuyerFinder } from '@/components/BuyerFinder';
import type { DetectionResult } from '@/types';

function App() {
  const [detectionResult, setDetectionResult] = useState<DetectionResult | null>(null);

  const handleResult = useCallback((result: DetectionResult) => {
    setDetectionResult(result);
  }, []);

  const handleLiveResult = useCallback((result: DetectionResult) => {
    setDetectionResult(result);
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-rice-50">
      {/* Slim header */}
      <header className="shrink-0 border-b border-rice-200 bg-white/90 backdrop-blur-md">
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rice-800 text-wheat-300">
              <Wheat className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold text-rice-950">
              Grain<span className="text-wheat-600">Lens</span>
            </span>
          </div>
          <div className="flex items-center gap-1 text-xs">
            <span className="hidden items-center gap-1 rounded-full bg-rice-100 px-2.5 py-1 font-medium text-rice-700 sm:inline-flex">
              <ScanLine className="h-3 w-3" />
              AI Detection
            </span>
            <span className="hidden items-center gap-1 rounded-full bg-rice-100 px-2.5 py-1 font-medium text-rice-700 sm:inline-flex">
              <MapPin className="h-3 w-3" />
              GIS Buyers
            </span>
            <span className="rounded-full bg-green-100 px-2.5 py-1 font-medium text-green-700">
              No login
            </span>
          </div>
        </div>
      </header>

      {/* Main dashboard — three panels, no page scroll */}
      <main className="flex flex-1 gap-3 overflow-hidden p-3">
        {/* Left: Camera/Detector */}
        <div className="flex w-full flex-col overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-rice-200 lg:w-[40%]">
          <div className="shrink-0 border-b border-rice-100 px-4 py-2">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-rice-900">
              <ScanLine className="h-4 w-4 text-wheat-600" />
              Rice Detector
            </h2>
          </div>
          <div className="flex-1 overflow-hidden">
            <Detector onResult={handleResult} onLiveResult={handleLiveResult} />
          </div>
        </div>

        {/* Middle: Results */}
        <div className="hidden w-[28%] shrink-0 flex-col overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-rice-200 md:flex">
          <div className="shrink-0 border-b border-rice-100 px-4 py-2">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-rice-900">
              <Wheat className="h-4 w-4 text-wheat-600" />
              Quality Results
            </h2>
          </div>
          <div className="flex-1 overflow-y-auto">
            <ResultsPanel result={detectionResult} />
          </div>
        </div>

        {/* Right: Buyer Finder */}
        <div className="hidden w-[32%] shrink-0 flex-col overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-rice-200 lg:flex">
          <div className="shrink-0 border-b border-rice-100 px-4 py-2">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-rice-900">
              <MapPin className="h-4 w-4 text-wheat-600" />
              Nearby Buyers
            </h2>
          </div>
          <div className="flex-1 overflow-hidden">
            <BuyerFinder />
          </div>
        </div>

        {/* Mobile: stacked results + buyers below detector (scroll only within panels) */}
        <div className="flex w-full flex-col gap-3 overflow-y-auto md:hidden lg:hidden">
          <div className="shrink-0 rounded-2xl bg-white shadow-lg ring-1 ring-rice-200">
            <div className="border-b border-rice-100 px-4 py-2">
              <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-rice-900">
                <Wheat className="h-4 w-4 text-wheat-600" />
                Quality Results
              </h2>
            </div>
            <ResultsPanel result={detectionResult} />
          </div>
          <div className="rounded-2xl bg-white shadow-lg ring-1 ring-rice-200">
            <div className="border-b border-rice-100 px-4 py-2">
              <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-rice-900">
                <MapPin className="h-4 w-4 text-wheat-600" />
                Nearby Buyers
              </h2>
            </div>
            <BuyerFinder />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
