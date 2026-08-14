import { useRef, useState, useCallback, useEffect } from 'react';
import {
  Upload,
  Camera,
  Loader2,
  X,
  Video,
  VideoOff,
  SwitchCamera,
  Zap,
  ZapOff,
  RefreshCw,
} from 'lucide-react';
import type { DetectionResult, DetectionStatus } from '@/types';
import {
  detectRice,
  drawDetectionsOnCanvas,
} from '@/lib/roboflow';

interface DetectorProps {
  onResult: (result: DetectionResult) => void;
  onLiveResult: (result: DetectionResult) => void;
}

type Mode = 'idle' | 'upload' | 'camera';

export function Detector({ onResult, onLiveResult }: DetectorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scanningRef = useRef(false);

  const [mode, setMode] = useState<Mode>('idle');
  const [status, setStatus] = useState<DetectionStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeCameraId, setActiveCameraId] = useState<string | undefined>(undefined);
  const [cameraReady, setCameraReady] = useState(false);
  const [liveScan, setLiveScan] = useState(false);
  const [liveResult, setLiveResult] = useState<DetectionResult | null>(null);

  // ── Live continuous scan loop ─────────────────────────────
  const startLiveScan = useCallback(() => {
    if (!videoRef.current || !cameraReady) return;
    setLiveScan(true);
    scanningRef.current = true;
    setStatus('loading');

    const runScan = async () => {
      if (!scanningRef.current || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return;

      try {
        const result = await detectRice(videoRef.current);
        if (!scanningRef.current) return;

        setLiveResult(result);
        onLiveResult(result);

        if (overlayRef.current && videoRef.current) {
          drawDetectionsOnCanvas(overlayRef.current, videoRef.current, result);
        }
        setStatus('success');
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        // Skip frame on error — keep scanning
      }
    };

    // Immediate scan, then every 2s
    runScan();
    scanTimerRef.current = setInterval(runScan, 2000);
  }, [cameraReady, onLiveResult]);

  const stopLiveScan = useCallback(() => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    scanningRef.current = false;
    setLiveScan(false);
    if (overlayRef.current) {
      const ctx = overlayRef.current.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopLiveScan();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setLiveResult(null);
  }, [stopLiveScan]);

  // ── Camera start (auto-begins live scan) ──────────────────
  const startCamera = useCallback(async (deviceId?: string) => {
    // Stop any existing stream/scan first
    stopLiveScan();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    setMode('camera');
    setError(null);
    setPreview(null);
    setCameraReady(false);
    setLiveResult(null);
    setStatus('idle');

    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId } }
          : { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
        setCameraReady(true);
        // Auto-start live scan immediately after camera is ready
        // Small delay to let video dimensions settle
        setTimeout(() => startLiveScan(), 300);
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCameras(videoInputs);

      const track = stream.getVideoTracks()[0];
      if (track) {
        const settings = track.getSettings();
        setActiveCameraId(settings.deviceId || videoInputs[0]?.deviceId);
      }
    } catch (err: any) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setError('Camera access denied. Please allow camera permissions.');
      } else if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') {
        setError('No camera found. Try uploading a photo instead.');
      } else if (err.name === 'NotReadableError') {
        setError('Camera is in use by another app. Close it and try again.');
      } else {
        setError(err.message || 'Could not start camera.');
      }
      setMode('idle');
    }
  }, [startLiveScan, stopLiveScan]);

  // Auto-start scan when cameraReady flips to true (also handles camera switch)
  useEffect(() => {
    if (cameraReady && mode === 'camera' && !scanningRef.current) {
      const timer = setTimeout(() => startLiveScan(), 300);
      return () => clearTimeout(timer);
    }
  }, [cameraReady, mode, startLiveScan]);

  const switchCamera = useCallback(
    async (deviceId: string) => {
      stopLiveScan();
      setActiveCameraId(deviceId);
      await startCamera(deviceId);
    },
    [startCamera, stopLiveScan],
  );

  // ── File upload ──────────────────────────────────────────
  const handleFile = useCallback(
    async (file: File) => {
      stopCamera();
      setMode('upload');
      setError(null);
      setPreview(null);
      setStatus('loading');

      const url = URL.createObjectURL(file);
      setPreview(url);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = async () => {
        try {
          const result = await detectRice(img);
          setStatus('success');
          onResult(result);
        } catch (err: any) {
          if (err.name === 'AbortError') return;
          setError(err.message || 'Detection failed.');
          setStatus('error');
        }
      };
      img.onerror = () => {
        setError('Could not load that image.');
        setStatus('error');
      };
      img.src = url;
    },
    [onResult, stopCamera],
  );

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const resetAll = useCallback(() => {
    stopCamera();
    setMode('idle');
    setPreview(null);
    setStatus('idle');
    setError(null);
  }, [stopCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (scanTimerRef.current) clearInterval(scanTimerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // ── Idle: mode selector ──────────────────────────────────
  if (mode === 'idle') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-4">
        <div className="grid w-full max-w-sm gap-3">
          <button
            onClick={() => startCamera()}
            className="group flex items-center gap-4 rounded-2xl border-2 border-rice-200 bg-white p-5 transition-all hover:border-wheat-400 hover:shadow-lg active:scale-95"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-wheat-100 text-wheat-600 transition-transform group-hover:scale-110">
              <Video className="h-6 w-6" />
            </div>
            <div className="text-left">
              <p className="font-bold text-rice-900">Live Camera</p>
              <p className="text-xs text-rice-600">Auto-scans continuously — no capture needed</p>
            </div>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="group flex items-center gap-4 rounded-2xl border-2 border-rice-200 bg-white p-5 transition-all hover:border-wheat-400 hover:shadow-lg active:scale-95"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rice-100 text-rice-600 transition-transform group-hover:scale-110">
              <Upload className="h-6 w-6" />
            </div>
            <div className="text-left">
              <p className="font-bold text-rice-900">Upload Photo</p>
              <p className="text-xs text-rice-600">JPG or PNG from your device</p>
            </div>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onInputChange}
        />
      </div>
    );
  }

  // ── Camera mode (live auto-scan) ─────────────────────────
  if (mode === 'camera') {
    return (
      <div className="flex h-full flex-col p-3">
        {/* Video + overlay */}
        <div className="relative flex-1 overflow-hidden rounded-2xl bg-rice-950">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />

          {/* Detection overlay canvas */}
          <canvas
            ref={overlayRef}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />

          {/* Loading indicator */}
          {!cameraReady && !error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-wheat-400" />
              <p className="mt-3 text-sm font-medium text-white">Starting camera...</p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/70 backdrop-blur-sm p-4">
              <VideoOff className="h-10 w-10 text-red-400" />
              <p className="mt-3 text-center text-sm font-medium text-white max-w-xs">{error}</p>
            </div>
          )}

          {/* LIVE badge */}
          {liveScan && !error && (
            <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-3 py-1 text-xs font-bold text-white backdrop-blur-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              LIVE
            </div>
          )}

          {/* Live counts badge */}
          {liveScan && liveResult && liveResult.totalGrains > 0 && !error && (
            <div className="absolute top-3 right-3 rounded-lg bg-rice-950/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
              {liveResult.standardCount} std / {liveResult.subStandardCount} sub
            </div>
          )}

          {/* Scanning indicator while loading first result */}
          {liveScan && status === 'loading' && !liveResult && !error && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-rice-950/80 px-4 py-2 text-xs font-medium text-white backdrop-blur-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Detecting grains...
            </div>
          )}
        </div>

        {/* Controls bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {liveScan ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-rice-700">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                </span>
                Auto-scanning every 2s
              </span>
            ) : cameraReady ? (
              <span className="text-xs text-rice-600">Camera ready</span>
            ) : (
              <span className="text-xs text-rice-600">Initializing...</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Camera selector */}
            {cameras.length > 1 && (
              <div className="relative">
                <select
                  value={activeCameraId || ''}
                  onChange={(e) => switchCamera(e.target.value)}
                  className="appearance-none rounded-lg bg-rice-100 py-1.5 pl-8 pr-7 text-xs font-medium text-rice-800 ring-1 ring-rice-200 focus:outline-none focus:ring-2 focus:ring-wheat-400"
                >
                  {cameras.map((cam, idx) => (
                    <option key={cam.deviceId || idx} value={cam.deviceId}>
                      {cam.label || `Cam ${idx + 1}`}
                    </option>
                  ))}
                </select>
                <SwitchCamera className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-rice-500" />
              </div>
            )}

            {/* Pause / resume scan */}
            {cameraReady && !error && (
              <button
                onClick={liveScan ? stopLiveScan : startLiveScan}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                  liveScan
                    ? 'bg-rice-200 text-rice-800 hover:bg-rice-300'
                    : 'bg-green-600 text-white hover:bg-green-700'
                }`}
              >
                {liveScan ? <ZapOff className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
                {liveScan ? 'Pause' : 'Resume'}
              </button>
            )}

            {/* Exit */}
            <button
              onClick={resetAll}
              className="inline-flex items-center gap-1 rounded-lg bg-rice-800 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-rice-700 active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
              Exit
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Upload preview mode ──────────────────────────────────
  return (
    <div className="flex h-full flex-col p-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onInputChange}
      />
      <div className="relative flex-1 overflow-hidden rounded-2xl bg-rice-950">
        {preview && (
          <img src={preview} alt="Rice sample" className="h-full w-full object-contain" />
        )}
        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-rice-950/60 backdrop-blur-sm">
            <Loader2 className="h-10 w-10 animate-spin text-wheat-400" />
            <p className="mt-3 text-sm font-medium text-white">Analyzing...</p>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/70 backdrop-blur-sm p-4">
            <X className="h-10 w-10 text-red-400" />
            <p className="mt-3 text-center text-sm font-medium text-white max-w-xs">{error}</p>
          </div>
        )}
        {!preview && !status && (
          <div className="absolute inset-0 flex items-center justify-center text-rice-400">
            <Camera className="h-12 w-12" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between">
        {status === 'loading' ? (
          <span className="text-xs text-rice-600">Processing...</span>
        ) : status === 'success' ? (
          <span className="text-xs font-medium text-green-700">Detection complete</span>
        ) : status === 'error' ? (
          <span className="text-xs font-medium text-red-600">Failed</span>
        ) : (
          <span className="text-xs text-rice-600">Image ready</span>
        )}
        <button
          onClick={resetAll}
          className="inline-flex items-center gap-1.5 rounded-lg bg-rice-100 px-3 py-1.5 text-xs font-medium text-rice-800 transition hover:bg-rice-200 active:scale-95"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          New
        </button>
      </div>
    </div>
  );
}
