export type QualityGrade = 'standard' | 'substandard' | 'unknown';

export interface DetectionClass {
  name: string;
  confidence: number;
  class: string;
}

export interface DetectionBox {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  class: string;
  label: string;
}

export interface DetectionResult {
  boxes: DetectionBox[];
  predictions: DetectionClass[];
  grade: QualityGrade;
  standardCount: number;
  subStandardCount: number;
  totalGrains: number;
  standardRatio: number;
  summary: string;
}

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface Buyer {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  distanceKm: number;
  tags: string[];
  source: 'overpass' | 'fallback';
}

export type DetectionStatus = 'idle' | 'loading' | 'success' | 'error';
export type GeoStatus = 'idle' | 'locating' | 'searching' | 'success' | 'error';
