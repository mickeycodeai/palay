import { useState, useCallback } from 'react';
import {
  MapPin,
  Navigation,
  Loader2,
  Search,
  Store,
  Factory,
  ShoppingCart,
  Phone,
  Globe,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import type { GeoPoint, Buyer, GeoStatus } from '@/types';
import {
  getCurrentLocation,
  findNearbyBuyers,
  reverseGeocode,
  geocodeSearch,
  buildOsmMultiMarkerUrl,
} from '@/lib/gis';

export function BuyerFinder() {
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [locationLabel, setLocationLabel] = useState('');
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [radius, setRadius] = useState(50);

  const processLocation = useCallback(async (point: GeoPoint) => {
    setLocation(point);
    setStatus('searching');
    setError(null);
    setBuyers([]);
    reverseGeocode(point).then(setLocationLabel);

    try {
      const results = await findNearbyBuyers(point, radius);
      setBuyers(results);
      setStatus('success');
    } catch (err: any) {
      setError(err.message || 'Could not find nearby buyers.');
      setStatus('error');
    }
  }, [radius]);

  const useMyLocation = useCallback(async () => {
    setStatus('locating');
    setError(null);
    try {
      const point = await getCurrentLocation();
      await processLocation(point);
    } catch (err: any) {
      setError(err.message || 'Could not get your location.');
      setStatus('error');
    }
  }, [processLocation]);

  const searchByPlace = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setStatus('locating');
    setError(null);
    try {
      const point = await geocodeSearch(searchQuery.trim());
      if (!point) {
        setError(`Could not find "${searchQuery}". Try a city name.`);
        setStatus('error');
        return;
      }
      setLocationLabel(searchQuery.trim());
      await processLocation(point);
    } catch {
      setError('Search failed. Try again.');
      setStatus('error');
    }
  }, [searchQuery, processLocation]);

  return (
    <div className="flex h-full flex-col p-4">
      {/* Search controls */}
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <button
            onClick={useMyLocation}
            disabled={status === 'locating' || status === 'searching'}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-wheat-500 px-4 py-2 text-xs font-semibold text-rice-950 transition hover:bg-wheat-400 active:scale-95 disabled:opacity-50"
          >
            {status === 'locating' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Navigation className="h-4 w-4" />
            )}
            My Location
          </button>
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-rice-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchByPlace()}
              placeholder="Search city or town..."
              className="w-full rounded-lg border-0 bg-rice-50 py-2 pl-8 pr-3 text-sm text-rice-900 ring-1 ring-rice-200 focus:ring-2 focus:ring-wheat-400 focus:outline-none placeholder:text-rice-400"
            />
          </div>
          <button
            onClick={searchByPlace}
            disabled={!searchQuery.trim() || status === 'locating' || status === 'searching'}
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-rice-800 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rice-700 active:scale-95 disabled:opacity-50"
          >
            Go
          </button>
        </div>

        {/* Radius */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-rice-600">Radius:</span>
          {[25, 50, 100].map((r) => (
            <button
              key={r}
              onClick={() => {
                setRadius(r);
                if (location) processLocation(location);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                radius === r
                  ? 'bg-rice-800 text-white'
                  : 'bg-rice-100 text-rice-700 hover:bg-rice-200'
              }`}
            >
              {r} km
            </button>
          ))}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 p-3 ring-1 ring-red-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <p className="text-xs text-red-800">{error}</p>
        </div>
      )}

      {/* Loading */}
      {(status === 'locating' || status === 'searching') && (
        <div className="mt-3 space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-14 rounded-xl" />
          ))}
          <p className="text-center text-xs text-rice-600">
            {status === 'locating' ? 'Getting location...' : 'Searching buyers...'}
          </p>
        </div>
      )}

      {/* Results */}
      {status === 'success' && (
        <div className="mt-3 flex-1 overflow-y-auto">
          {/* Map */}
          {location && (
            <div className="mb-3 overflow-hidden rounded-xl ring-1 ring-rice-200">
              <div className="relative">
                <iframe
                  title="Map"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${location.lon - 0.05},${location.lat - 0.05},${location.lon + 0.05},${location.lat + 0.05}&layer=mapnik&marker=${location.lat},${location.lon}`}
                  className="w-full h-[160px] border-0"
                  loading="lazy"
                />
                {buyers.length > 0 && (
                  <a
                    href={buildOsmMultiMarkerUrl(location, buyers)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-rice-950/85 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm transition hover:bg-rice-950"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Open
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Location + count */}
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rice-800">
              <MapPin className="h-3.5 w-3.5 text-wheat-600" />
              {locationLabel || 'Your location'}
            </div>
            {buyers.length > 0 && (
              <span className="text-xs text-rice-600">
                {buyers.length} found
              </span>
            )}
          </div>

          {buyers.length === 0 ? (
            <div className="rounded-xl bg-rice-50 p-6 text-center ring-1 ring-rice-200">
              <Store className="mx-auto h-8 w-8 text-rice-400" />
              <p className="mt-2 text-sm font-medium text-rice-800">
                No buyers within {radius} km
              </p>
              <p className="mt-1 text-xs text-rice-600">
                Try a larger radius or different location.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {buyers.map((buyer, idx) => (
                <BuyerCard key={buyer.id} buyer={buyer} rank={idx + 1} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Idle state */}
      {status === 'idle' && !error && (
        <div className="mt-3 flex flex-1 flex-col items-center justify-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rice-100 text-rice-400">
            <Store className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-medium text-rice-500">
            Find nearby rice buyers
          </p>
          <p className="mt-1 text-xs text-rice-400">
            Use your location or search a place
          </p>
        </div>
      )}
    </div>
  );
}

function BuyerCard({ buyer, rank }: { buyer: Buyer; rank: number }) {
  const icon = buyer.category.includes('Mill')
    ? <Factory className="h-4 w-4" />
    : buyer.category.includes('Market')
      ? <ShoppingCart className="h-4 w-4" />
      : <Store className="h-4 w-4" />;

  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-rice-50/50 p-3 ring-1 ring-rice-200 transition hover:bg-white hover:shadow-sm">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-wheat-100 font-display text-xs font-bold text-wheat-700">
        #{rank}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-sm font-semibold text-rice-900 truncate">{buyer.name}</h4>
          <span className="shrink-0 font-display text-sm font-bold text-wheat-700">
            {buyer.distanceKm < 1
              ? `${Math.round(buyer.distanceKm * 1000)}m`
              : `${buyer.distanceKm.toFixed(1)}km`}
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-1 text-[10px]">
          <span className="inline-flex items-center gap-0.5 rounded-full bg-rice-200/60 px-1.5 py-0.5 font-medium text-rice-700">
            {icon}
            {buyer.category}
          </span>
        </div>
        {buyer.tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {buyer.tags.slice(0, 3).map((tag, i) => (
              <span key={i} className="inline-flex items-center gap-0.5 text-[10px] text-rice-600">
                {getTagIcon(tag)}
                {tag.length > 30 ? tag.slice(0, 30) + '...' : tag}
              </span>
            ))}
          </div>
        )}
        <a
          href={`https://www.openstreetmap.org/directions?to=${buyer.lat},${buyer.lon}#map=16/${buyer.lat}/${buyer.lon}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-wheat-700 hover:text-wheat-800"
        >
          <Navigation className="h-3 w-3" />
          Directions
        </a>
      </div>
    </div>
  );
}

function getTagIcon(tag: string) {
  if (/^[\d\s+\-()]+$/.test(tag) && tag.length > 4) return <Phone className="h-2.5 w-2.5" />;
  if (tag.startsWith('http')) return <Globe className="h-2.5 w-2.5" />;
  return <MapPin className="h-2.5 w-2.5" />;
}
