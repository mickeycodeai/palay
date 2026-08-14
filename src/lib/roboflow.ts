import type { DetectionResult, DetectionBox, QualityGrade, DetectionClass } from '@/types';

/**
 * Roboflow serverless inference API.
 * Direct fetch — no SDK loaded from CDN.
 */
const ROBOFLOW_ENDPOINT =
  'https://serverless.roboflow.com/rice-detection-2-lcpfq/7';
const ROBOFLOW_API_KEY = 'ecyjfBXChZAgkrv1b1aP';

/** Standard (high-quality) grain class names */
const STANDARD_CLASSES = new Set([
  'standard', 'standard_rice', 'good', 'whole', 'healthy', 'normal',
  'premium', 'high_quality', 'unbroken', 'mature',
]);

/** Sub-standard (defective) grain class names */
const SUBSTANDARD_CLASSES = new Set([
  'substandard', 'sub_standard', 'sub-standard', 'broken', 'damaged',
  'defective', 'discolored', 'yellow', 'chalky', 'paddy', 'weed',
  'immature', 'cracked', 'rotten', 'spoiled', 'low_quality',
  'black_spot', 'fungus',
]);

function normalizeClass(raw: string): string {
  return raw.toLowerCase().trim().replace(/\s+/g, '_');
}

function classifyGrain(className: string): 'standard' | 'substandard' | 'other' {
  const norm = normalizeClass(className);
  if (STANDARD_CLASSES.has(norm)) return 'standard';
  if (SUBSTANDARD_CLASSES.has(norm)) return 'substandard';
  if (/broken|damage|discolor|yellow|chalk|rot|fung|crack|immature|weed|black/.test(norm))
    return 'substandard';
  if (/whole|good|normal|standard|premium|healthy|mature|unbroken/.test(norm))
    return 'standard';
  return 'other';
}

function determineGrade(standard: number, sub: number): QualityGrade {
  const total = standard + sub;
  if (total === 0) return 'unknown';
  return standard / total >= 0.5 ? 'standard' : 'substandard';
}

function buildSummary(grade: QualityGrade, standard: number, sub: number, ratio: number): string {
  const total = standard + sub;
  if (total === 0)
    return 'No grains detected. Try a clearer, well-lit close-up of the rice.';
  const pct = Math.round(ratio * 100);
  return grade === 'standard'
    ? `${pct}% standard (${standard}/${total}). STANDARD grade.`
    : `${pct}% standard (${standard}/${total}). SUB-STANDARD grade.`;
}

/** Convert any image source to a base64 string (without the data: prefix). */
async function toBase64(
  source: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | File,
): Promise<string> {
  if (source instanceof File) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Strip data URL prefix
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(source);
    });
  }

  // For image / canvas / video → draw to canvas → export
  let width: number, height: number;
  if (source instanceof HTMLVideoElement) {
    width = source.videoWidth || 640;
    height = source.videoHeight || 480;
  } else if (source instanceof HTMLCanvasElement) {
    width = source.width;
    height = source.height;
  } else {
    width = source.naturalWidth || source.width;
    height = source.naturalHeight || source.height;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process image.');
  ctx.drawImage(source as any, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
}

/** In-flight request controller so we can cancel stale scans. */
let currentAbort: AbortController | null = null;

/**
 * Run detection via the Roboflow serverless API.
 * Accepts image elements, canvases, video frames, or files.
 */
export async function detectRice(
  source: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | File,
): Promise<DetectionResult> {
  // Cancel any previous in-flight request
  if (currentAbort) currentAbort.abort();
  currentAbort = new AbortController();

  const base64 = await toBase64(source);

  const response = await fetch(
    `${ROBOFLOW_ENDPOINT}?api_key=${ROBOFLOW_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: base64,
      signal: currentAbort.signal,
    },
  );

  if (!response.ok) {
    throw new Error(`Detection API error (${response.status}). Try again.`);
  }

  const data = await response.json();
  currentAbort = null;

  const rawPredictions: any[] = Array.isArray(data)
    ? data
    : data?.predictions ?? [];

  const predictions: DetectionClass[] = rawPredictions.map((p) => ({
    name: p.class || p.label || 'unknown',
    class: String(p.class || p.label || ''),
    confidence: typeof p.confidence === 'number' ? p.confidence : 0,
  }));

  const boxes: DetectionBox[] = rawPredictions.map((p) => ({
    x: p.x ?? 0,
    y: p.y ?? 0,
    width: p.width ?? 0,
    height: p.height ?? 0,
    confidence: typeof p.confidence === 'number' ? p.confidence : 0,
    class: String(p.class || p.label || ''),
    label: String(p.class || p.label || 'grain'),
  }));

  let standardCount = 0;
  let subStandardCount = 0;
  for (const p of predictions) {
    const bucket = classifyGrain(p.class);
    if (bucket === 'standard') standardCount++;
    else if (bucket === 'substandard') subStandardCount++;
  }

  const grade = determineGrade(standardCount, subStandardCount);
  const totalGrains = standardCount + subStandardCount;
  const standardRatio = totalGrains > 0 ? standardCount / totalGrains : 0;

  return {
    boxes,
    predictions,
    grade,
    standardCount,
    subStandardCount,
    totalGrains,
    standardRatio,
    summary: buildSummary(grade, standardCount, subStandardCount, standardRatio),
  };
}

/** Capture a video frame to a data URL for preview display. */
export function captureVideoFrame(video: HTMLVideoElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not capture camera frame.');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * Draw detection boxes directly on a canvas element overlaying the video.
 * Box coords from Roboflow are in the original image space — we scale to the canvas.
 */
export function drawDetectionsOnCanvas(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  result: DetectionResult,
): void {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  canvas.width = vw;
  canvas.height = vh;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, vw, vh);

  for (const box of result.boxes) {
    const bucket = classifyGrain(box.class);
    const color =
      bucket === 'standard' ? '#22c55e'
      : bucket === 'substandard' ? '#ef4444'
      : '#d69a4f';

    const x = box.x - box.width / 2;
    const y = box.y - box.height / 2;

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, vw / 300);
    ctx.strokeRect(x, y, box.width, box.height);

    const fontSize = Math.max(11, vw / 70);
    ctx.font = `${fontSize}px Inter, sans-serif`;
    const label = `${box.label} ${(box.confidence * 100).toFixed(0)}%`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = color;
    ctx.fillRect(x, y - fontSize - 4, tw + 8, fontSize + 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + 4, y - 4);
  }
}
