import type { GeoPoint, Buyer } from '@/types';

/** Haversine distance in kilometers. */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Get the user's current position via the browser Geolocation API. */
export function getCurrentLocation(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Your browser does not support location detection.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => {
        const messages: Record<number, string> = {
          1: 'Location access was denied. Please allow location to find nearby buyers.',
          2: 'Your location could not be determined. Try again or enter a location manually.',
          3: 'Location request timed out. Please try again.',
        };
        reject(new Error(messages[err.code] || 'Could not get your location.'));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

/** Reverse-geocode a coordinate to a short human label using Nominatim (no account). */
export async function reverseGeocode(point: GeoPoint): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${point.lat}&lon=${point.lon}&zoom=14&addressdetails=1`;
    const res = await fetch(url, {
      headers: { 'Accept-Language': 'en' },
    });
    if (!res.ok) return `${point.lat.toFixed(3)}, ${point.lon.toFixed(3)}`;
    const data = await res.json();
    const addr = data.address ?? {};
    const parts = [
      addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city,
      addr.state || addr.county,
      addr.country,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : data.display_name ?? `${point.lat.toFixed(3)}, ${point.lon.toFixed(3)}`;
  } catch {
    return `${point.lat.toFixed(3)}, ${point.lon.toFixed(3)}`;
  }
}

/** Free-text search → coordinates using Nominatim (no account needed). */
export async function geocodeSearch(query: string): Promise<GeoPoint | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Query the Overpass API for rice mills, grain markets, and rice buyers near a point.
 * Overpass is a free, no-account OpenStreetMap data API.
 */
export async function findNearbyBuyers(
  point: GeoPoint,
  radiusKm: number = 50,
): Promise<Buyer[]> {
  // Overpass radius is in meters
  const radiusM = Math.min(Math.round(radiusKm * 1000), 50000);
  const query = `
    [out:json][timeout:25];
    (
      node["shop"="rice"](around:${radiusM},${point.lat},${point.lon});
      way["shop"="rice"](around:${radiusM},${point.lat},${point.lon});
      node["shop"="grain"](around:${radiusM},${point.lat},${point.lon});
      way["shop"="grain"](around:${radiusM},${point.lat},${point.lon});
      node["industrial"="rice_mill"](around:${radiusM},${point.lat},${point.lon});
      way["industrial"="rice_mill"](around:${radiusM},${point.lat},${point.lon});
      node["man_made"="mill"]["product"="rice"](around:${radiusM},${point.lat},${point.lon});
      way["man_made"="mill"]["product"="rice"](around:${radiusM},${point.lat},${point.lon});
      node["amenity"="marketplace"]["name"~"rice|grain|paddy",i](around:${radiusM},${point.lat},${point.lon});
      way["amenity"="marketplace"]["name"~"rice|grain|paddy",i](around:${radiusM},${point.lat},${point.lon});
      node["shop"="farm"]["name"~"rice|grain|paddy",i](around:${radiusM},${point.lat},${point.lon});
      way["shop"="farm"]["name"~"rice|grain|paddy",i](around:${radiusM},${point.lat},${point.lon});
    );
    out center 80;
  `;

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(query),
    });
    if (!res.ok) throw new Error('Overpass query failed');
    const data = await res.json();
    const elements: any[] = data.elements ?? [];

    const buyers: Buyer[] = elements
      .map((el, idx) => {
        const lat = el.lat ?? el.center?.lat ?? 0;
        const lon = el.lon ?? el.center?.lon ?? 0;
        if (lat === 0 && lon === 0) return null;
        const tags = el.tags ?? {};
        const name =
          tags.name ||
          tags['name:en'] ||
          tags.operator ||
          defaultCategoryName(tags);
        const category = categorize(tags);

        const buyer: Buyer = {
          id: `osm-${el.type}-${el.id ?? idx}`,
          name,
          category,
          lat,
          lon,
          distanceKm: haversineKm(point, { lat, lon }),
          tags: extractTags(tags),
          source: 'overpass',
        };
        return buyer;
      })
      .filter((b): b is Buyer => b !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return buyers;
  } catch (err) {
    throw new Error(
      'Could not fetch nearby buyers from the map service. The free map API may be busy — please try again in a moment.',
    );
  }
}

function defaultCategoryName(tags: Record<string, string>): string {
  if (tags.industrial === 'rice_mill') return 'Rice Mill';
  if (tags.shop === 'rice') return 'Rice Shop';
  if (tags.shop === 'grain') return 'Grain Shop';
  if (tags.amenity === 'marketplace') return 'Grain Market';
  if (tags.shop === 'farm') return 'Farm Store';
  return 'Rice Buyer';
}

function categorize(tags: Record<string, string>): string {
  if (tags.industrial === 'rice_mill' || tags.man_made === 'mill') return 'Rice Mill';
  if (tags.amenity === 'marketplace') return 'Grain Market';
  if (tags.shop === 'farm') return 'Farm / Wholesale';
  return 'Rice Buyer';
}

function extractTags(tags: Record<string, string>): string[] {
  const result: string[] = [];
  if (tags['addr:street']) result.push(tags['addr:street']);
  if (tags['addr:city'] || tags['addr:town'] || tags['addr:village'])
    result.push(tags['addr:city'] || tags['addr:town'] || tags['addr:village']!);
  if (tags.phone) result.push(tags.phone);
  if (tags.website) result.push(tags.website);
  if (tags.opening_hours) result.push(tags.opening_hours);
  return result;
}

/** Build an OpenStreetMap static embed URL for a location with markers. */
export function buildOsmEmbedUrl(
  center: GeoPoint,
  markers: Array<{ point: GeoPoint; label: string }>,
  zoom: number = 12,
): string {
  const bbox = `${center.lon - 0.15},${center.lat - 0.15},${center.lon + 0.15},${center.lat + 0.15}`;
  let url = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${center.lat},${center.lon}`;
  // OSM embed supports a single marker; for multiple, we use a simple link
  if (markers.length === 0) return url;
  return url;
}

/** Build a direct link to an OSM map showing all buyers. */
export function buildOsmMultiMarkerUrl(center: GeoPoint, buyers: Buyer[]): string {
  if (buyers.length === 0) {
    return `https://www.openstreetmap.org/?mlat=${center.lat}&mlon=${center.lon}#map=12/${center.lat}/${center.lon}`;
  }
  const first = buyers[0];
  return `https://www.openstreetmap.org/directions?from=${center.lat},${center.lon}&to=${first.lat},${first.lon}#map=13/${center.lat}/${center.lon}`;
}

/** Get a static map preview image URL using OSM static (no API key). */
export function getStaticMapPreview(center: GeoPoint, zoom: number = 13): string {
  // Use OSM embed as an iframe source; for image, we build a bbox
  const delta = 0.02;
  const bbox = `${center.lon - delta},${center.lat - delta},${center.lon + delta},${center.lat + delta}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${center.lat},${center.lon}`;
}
