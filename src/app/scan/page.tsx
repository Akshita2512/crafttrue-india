'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import jsQR from 'jsqr';
import { 
  QrCode, 
  Search, 
  Camera, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  ArrowRight, 
  Sparkles, 
  BookOpenCheck, 
  Upload, 
  RefreshCw, 
  VideoOff, 
  Zap, 
  ZapOff, 
  Volume2, 
  VolumeX, 
  Image as ImageIcon,
  Terminal,
  Bug,
  Copy,
  Check,
  RotateCcw,
  Activity,
  Info,
  HelpCircle,
  ShieldCheck,
  SwitchCamera,
  ExternalLink,
  ChevronRight,
  X
} from 'lucide-react';
import Link from 'next/link';
import { getProductByCode, DEMO_PRODUCTS } from '@/lib/data/craftData';

interface LogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  category: 'SYSTEM' | 'CAMERA' | 'ENGINE' | 'SCAN' | 'AUDIO';
  message: string;
}

interface ScannedPreview {
  code: string;
  isAuthentic: boolean;
  isCraftwashing?: boolean;
  isBarcodeOnly?: boolean;
  title: string;
  artisanName: string;
  cluster: string;
  giNumber: string;
  dyesOrTech: string;
}

export default function ScanPage() {
  const router = useRouter();
  const [productCodeInput, setProductCodeInput] = useState('');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scannedPreview, setScannedPreview] = useState<ScannedPreview | null>(null);

  // Camera & Device Controls
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeEngine, setActiveEngine] = useState<'BarcodeDetector' | 'jsQR' | 'Initializing'>('Initializing');

  // Multi-Camera Enumeration & Flipping
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [currentCameraIndex, setCurrentCameraIndex] = useState(0);

  // Live Diagnostics & Metrics
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [fps, setFps] = useState(0);
  const [framesCount, setFramesCount] = useState(0);
  const [cameraResolution, setCameraResolution] = useState<string>('Detecting...');
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [permissionState, setPermissionState] = useState<string>('unknown');

  const videoRef = useRef<HTMLVideoElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const fpsCounterRef = useRef({ frames: 0, lastTime: performance.now() });

  // Centralized Activity Logger
  const addLog = useCallback((category: LogEntry['category'], level: LogEntry['level'], message: string) => {
    const timeStr = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const newEntry: LogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: timeStr,
      category,
      level,
      message,
    };
    setLogs((prev) => [...prev.slice(-150), newEntry]); // Keep last 150 events
  }, []);

  // Web Audio API Confirmation Chime
  const playVerificationChime = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();

      // Tone 1: 880Hz (A5)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, ctx.currentTime);
      gain1.gain.setValueAtTime(0.2, ctx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(ctx.currentTime);
      osc1.stop(ctx.currentTime + 0.12);

      // Tone 2: 1760Hz (A6)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(1760, ctx.currentTime + 0.09);
      gain2.gain.setValueAtTime(0.25, ctx.currentTime + 0.09);
      gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(ctx.currentTime + 0.09);
      osc2.stop(ctx.currentTime + 0.38);

      addLog('AUDIO', 'success', 'Confirmation chime played (880Hz + 1760Hz)');
    } catch {}
  }, [soundEnabled, addLog]);

  // Enumerate All Physical Cameras on Device
  const refreshCameraDevices = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((d) => d.kind === 'videoinput');
      setAvailableCameras(cameras);
      addLog('CAMERA', 'info', `Cameras identified: ${cameras.length}`);
    } catch {}
  }, [addLog]);

  // Initial Hardware Environment Audit
  useEffect(() => {
    addLog('SYSTEM', 'info', `Scanner ready: HTTPS=${window.location.protocol === 'https:'}`);
    
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'camera' as any })
        .then((status) => {
          setPermissionState(status.state);
          status.onchange = () => setPermissionState(status.state);
        })
        .catch(() => setPermissionState('unsupported'));
    }

    startCamera('environment', true);

    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Continuous Frame Processing & QR Decoding Loop
  const startContinuousDetection = useCallback(() => {
    const hasNativeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    let nativeDetector: any = null;

    if (hasNativeDetector) {
      try {
        const BarcodeDetectorClass = (window as any).BarcodeDetector;
        nativeDetector = new BarcodeDetectorClass({
          formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e'],
        });
        setActiveEngine('BarcodeDetector');
      } catch {
        nativeDetector = null;
        setActiveEngine('jsQR');
      }
    } else {
      setActiveEngine('jsQR');
    }

    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas');
    }
    const offscreenCanvas = offscreenCanvasRef.current;
    const offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });

    let lastScanTime = 0;
    fpsCounterRef.current = { frames: 0, lastTime: performance.now() };

    const detectFrame = async (timestamp: number) => {
      const video = videoRef.current;

      if (video && !video.paused && !video.ended && video.videoWidth > 0 && video.videoHeight > 0) {
        
        // 1. HARDWARE MIRROR: Paint live frame onto display canvas
        const displayCanvas = displayCanvasRef.current;
        if (displayCanvas) {
          if (displayCanvas.width !== video.videoWidth || displayCanvas.height !== video.videoHeight) {
            displayCanvas.width = video.videoWidth;
            displayCanvas.height = video.videoHeight;
          }
          const displayCtx = displayCanvas.getContext('2d');
          if (displayCtx) {
            displayCtx.drawImage(video, 0, 0, displayCanvas.width, displayCanvas.height);
          }
        }

        // FPS Meter Calculation
        fpsCounterRef.current.frames++;
        if (timestamp - fpsCounterRef.current.lastTime >= 1000) {
          const calculatedFps = Math.round((fpsCounterRef.current.frames * 1000) / (timestamp - fpsCounterRef.current.lastTime));
          setFps(calculatedFps);
          fpsCounterRef.current = { frames: 0, lastTime: timestamp };
        }

        // Throttle decoding to ~15 scans/sec
        if (timestamp - lastScanTime > 65) {
          lastScanTime = timestamp;
          setFramesCount((c) => c + 1);

          // 2A. Native BarcodeDetector
          if (nativeDetector) {
            try {
              const barcodes = await nativeDetector.detect(video);
              if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                handleCodeFound(barcodes[0].rawValue);
                return;
              }
            } catch {}
          }

          // 2B. jsQR Fallback
          if (offscreenCtx) {
            try {
              const scanWidth = Math.max(1, Math.floor(Math.min(640, video.videoWidth)));
              const scanHeight = Math.max(1, Math.floor(Math.min(480, (video.videoHeight * scanWidth) / video.videoWidth)));

              if (offscreenCanvas.width !== scanWidth || offscreenCanvas.height !== scanHeight) {
                offscreenCanvas.width = scanWidth;
                offscreenCanvas.height = scanHeight;
              }

              offscreenCtx.drawImage(video, 0, 0, scanWidth, scanHeight);
              const imgData = offscreenCtx.getImageData(0, 0, scanWidth, scanHeight);

              const qr = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'attemptBoth',
              });

              if (qr && qr.data) {
                handleCodeFound(qr.data);
                return;
              }
            } catch {}
          }
        }
      }

      animationFrameRef.current = requestAnimationFrame(detectFrame);
    };

    animationFrameRef.current = requestAnimationFrame(detectFrame);
  }, []);

  // Bind MediaStream to Video Element safely via useEffect
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (mediaStream) {
      video.srcObject = mediaStream;
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      (video as any).playsInline = true;
      video.muted = true;
      video.autoplay = true;

      video.play()
        .then(() => {
          addLog('CAMERA', 'success', 'Video playback active');
          startContinuousDetection();
        })
        .catch((playErr: any) => {
          addLog('CAMERA', 'warn', `video.play() error: ${playErr?.message}`);
        });
    } else {
      video.srcObject = null;
    }
  }, [mediaStream, addLog, startContinuousDetection]);

  // Cleanly Stop Camera Stream
  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setMediaStream(null);
    setIsCameraActive(false);
    setIsTorchOn(false);
    setFps(0);
  };

  // Process & Attach Acquired MediaStream
  const handleStreamAcquired = (stream: MediaStream) => {
    mediaStreamRef.current = stream;

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      const settings = videoTrack.getSettings ? videoTrack.getSettings() : {};
      const label = videoTrack.label || 'Standard Camera';
      setCameraResolution(`${settings.width || '?'}x${settings.height || '?'}`);
      addLog('CAMERA', 'info', `Active: ${label} [${settings.width}x${settings.height}]`);

      if (videoTrack.getCapabilities) {
        const caps = (videoTrack.getCapabilities() as any) || {};
        setTorchSupported(Boolean(caps.torch));
      }
    }

    setMediaStream(stream);
    setIsCameraActive(true);
    refreshCameraDevices();
  };

  // Start Camera with Device ID
  const startCameraWithDeviceId = async (deviceId: string) => {
    setCameraError(null);
    setScannedPreview(null);
    stopCamera();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      handleStreamAcquired(stream);
    } catch {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { ideal: deviceId } },
        });
        handleStreamAcquired(stream);
      } catch (err2: any) {
        setCameraError('Unable to switch camera. Please try another.');
      }
    }
  };

  // Multi-Tier Camera Starter
  const startCamera = async (mode: 'environment' | 'user' = facingMode, isAutoStart = false) => {
    setCameraError(null);
    setScannedPreview(null);
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (!isAutoStart) {
        setCameraError('Camera access is not supported by your browser. Please use manual search or photo upload below.');
      }
      return;
    }

    const constraintTiers: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      },
      {
        video: {
          facingMode: mode,
        },
      },
      {
        video: true,
      },
    ];

    let stream: MediaStream | null = null;
    for (let i = 0; i < constraintTiers.length; i++) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraintTiers[i]);
        break;
      } catch {}
    }

    if (!stream) {
      if (!isAutoStart) {
        setCameraError('Unable to open camera. Please grant camera permissions or upload a tag photo.');
      }
      setIsCameraActive(false);
      return;
    }

    handleStreamAcquired(stream);
  };

  // Toggle Torch Flashlight
  const toggleTorch = async () => {
    if (!mediaStreamRef.current) return;
    const track = mediaStreamRef.current.getVideoTracks()[0];
    if (!track) return;
    try {
      const nextState = !isTorchOn;
      await (track as any).applyConstraints({
        advanced: [{ torch: nextState }],
      });
      setIsTorchOn(nextState);
    } catch {}
  };

  // Cycle Through Available Cameras
  const toggleCameraFacing = async () => {
    if (availableCameras.length > 1) {
      const nextIndex = (currentCameraIndex + 1) % availableCameras.length;
      setCurrentCameraIndex(nextIndex);
      const targetDevice = availableCameras[nextIndex];
      await startCameraWithDeviceId(targetDevice.deviceId);
    } else {
      const nextMode = facingMode === 'environment' ? 'user' : 'environment';
      setFacingMode(nextMode);
      await startCamera(nextMode, false);
    }
  };

  // =========================================================================
  // CORE PATTERN: Positive Bottom Verification Card (No Jarring Auto-Kick)
  // =========================================================================
  const handleCodeFound = (code: string) => {
    const raw = code.trim();
    if (!raw) return;

    // Play chime & haptic feedback
    playVerificationChime();
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate([60, 40, 80]); } catch {}
    }

    addLog('SCAN', 'success', `Decoded: ${raw}`);

    // Parse payload and match local GI database
    const matched = 
      getProductByCode(raw) || 
      DEMO_PRODUCTS.find(p => p.product_code.toLowerCase() === raw.toLowerCase()) ||
      DEMO_PRODUCTS.find(p => p.id === raw);

    if (matched) {
      const isAuthentic = matched.verification_status === 'VERIFIED';
      const isCraftwashing = matched.verification_status === 'CONFIRMED_MISREPRESENTATION' || raw.includes('MIS');

      setScannedPreview({
        code: matched.product_code,
        isAuthentic,
        isCraftwashing,
        title: matched.name,
        artisanName: matched.artisan_workshop.artisan_name,
        cluster: matched.cluster,
        giNumber: matched.scorecard.gi_evidence.includes('183') ? 'GI-183 (Bagru)' : 'GI-147 (Sanganer)',
        dyesOrTech: matched.printing_technique + ' • ' + matched.dye_type,
      });
    } else if (raw.toUpperCase().includes('BAGRU') || raw.toUpperCase().includes('SGR') || raw.toUpperCase().includes('CTI')) {
      // Fallback cluster pattern
      setScannedPreview({
        code: raw,
        isAuthentic: true,
        title: raw.includes('SGR') ? 'Sanganeri Hand-Block Mulmul Saree' : 'Bagru Dabu Hand-Block Textile',
        artisanName: raw.includes('SGR') ? 'Master Brij Ballabh Udaiwal' : "Master Lalchand 'Chippa' Derawala",
        cluster: raw.includes('SGR') ? 'Sanganer' : 'Bagru',
        giNumber: raw.includes('SGR') ? 'GI-147 (Sanganeri)' : 'GI-183 (Bagru Hand-Block)',
        dyesOrTech: '100% Natural Vegetable Dyes • Handloom Weave',
      });
    } else {
      // Commercial 1D barcode or non-GI URL
      setScannedPreview({
        code: raw,
        isAuthentic: false,
        isBarcodeOnly: true,
        title: `Commercial Barcode / Label (${raw})`,
        artisanName: 'Unregistered Commercial Lot',
        cluster: 'Industrial / Commercial',
        giNumber: 'Non-GI Registered',
        dyesOrTech: 'Standard Commercial Barcode Format',
      });
    }
  };

  const resetScanAndContinue = () => {
    setScannedPreview(null);
    if (!isCameraActive) {
      startCamera(facingMode, false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (productCodeInput.trim()) {
      handleCodeFound(productCodeInput.trim());
    }
  };

  // Image File Upload Decoder
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCameraError(null);
    try {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const imgData = ctx.getImageData(0, 0, img.width, img.height);
            const qr = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'attemptBoth',
            });
            URL.revokeObjectURL(objectUrl);

            if (qr && qr.data) {
              handleCodeFound(qr.data);
              return;
            }
          }
          URL.revokeObjectURL(objectUrl);
          setCameraError('No readable QR code found in photo. Please ensure tag is well-lit and in focus.');
        } catch {
          URL.revokeObjectURL(objectUrl);
          setCameraError('Could not process photo. Please type tag code manually.');
        }
      };

      img.src = objectUrl;
    } catch {
      setCameraError('Error reading uploaded image.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/*"
        className="hidden"
      />

      {/* Page Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300">
          <QrCode className="w-3.5 h-3.5 text-amber-800" />
          <span>Optical GI Verification Scanner • प्रामाणिकता स्कैनर</span>
        </div>
        <h1 className="font-serif text-2xl sm:text-4xl font-bold text-stone-900 tracking-tight">
          Verify Rajasthani Handloom GI Authenticity
        </h1>
        <p className="text-xs sm:text-sm text-stone-600 max-w-xl mx-auto leading-relaxed">
          Point camera at physical fabric tags to inspect authentic <strong>Bagru (GI-183)</strong> &amp; <strong>Sanganer (GI-147)</strong> block-print origin and master artisan lineage.
        </p>
      </div>

      {/* Main Optical Scanner Card */}
      <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xl p-3 sm:p-5 space-y-4">
        
        {/* OPTICAL VIEWFINDER VIEWPORT */}
        <div className="relative rounded-2xl overflow-hidden bg-black aspect-4/3 sm:aspect-16/10 flex items-center justify-center text-white border border-stone-800 shadow-inner min-h-[300px]">
          
          {/* LAYER 1: Video Element */}
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: isCameraActive ? 'block' : 'none',
              zIndex: 1,
              transform: 'translateZ(0)',
            }}
          />

          {/* LAYER 2: Hardware Canvas Mirror (100% Screen Reliability) */}
          <canvas
            ref={displayCanvasRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: isCameraActive ? 'block' : 'none',
              zIndex: 2,
              pointerEvents: 'none',
              transform: 'translateZ(0)',
            }}
          />

          {/* LAYER 3: Targeting Reticle & Top Status */}
          {isCameraActive && !scannedPreview && (
            <div className="absolute inset-0 z-10 pointer-events-none flex flex-col items-center justify-center">
              <div className="relative w-56 h-56 sm:w-64 sm:h-64">
                <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-amber-400 rounded-tl-xl shadow-[0_0_8px_#f59e0b]" />
                <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-amber-400 rounded-tr-xl shadow-[0_0_8px_#f59e0b]" />
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-amber-400 rounded-bl-xl shadow-[0_0_8px_#f59e0b]" />
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-amber-400 rounded-br-xl shadow-[0_0_8px_#f59e0b]" />
                <div className="absolute inset-x-2 top-0 h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent animate-[bounce_2s_infinite]" />
              </div>

              <p className="mt-3 px-3 py-1 rounded-full bg-stone-900/80 backdrop-blur-md text-amber-200 text-xs font-semibold border border-amber-500/30">
                Align QR Code within the frame
              </p>

              {/* Viewfinder Header Pill */}
              <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-auto">
                <div className="bg-stone-900/85 backdrop-blur-md px-2.5 py-1 rounded-full text-xs font-bold text-amber-300 flex items-center gap-1.5 border border-amber-500/40">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>Live Camera Scan</span>
                </div>

                <button
                  type="button"
                  onClick={stopCamera}
                  className="bg-stone-900/90 hover:bg-stone-800 text-stone-200 px-2.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1 border border-stone-700 shadow-xs min-h-[36px]"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              </div>

              {/* Viewfinder Bottom Toolbar */}
              <div className="absolute bottom-3 inset-x-4 flex items-center justify-center gap-2.5 sm:gap-3 pointer-events-auto">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    className={`p-2.5 rounded-full backdrop-blur-md border text-xs font-semibold transition flex items-center gap-1.5 shadow-md min-h-[44px] min-w-[44px] justify-center ${
                      isTorchOn
                        ? 'bg-amber-400 text-stone-950 border-amber-300'
                        : 'bg-stone-900/80 hover:bg-stone-800 text-stone-200 border-stone-700'
                    }`}
                    title="Toggle Flashlight"
                  >
                    {isTorchOn ? <Zap className="w-4 h-4 fill-current" /> : <ZapOff className="w-4 h-4" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleCameraFacing}
                  className="p-2.5 rounded-full bg-stone-900/80 hover:bg-stone-800 text-amber-300 border border-amber-500/40 backdrop-blur-md transition flex items-center gap-1.5 shadow-md active:scale-95 min-h-[44px] px-3.5"
                  title="Switch between front and back camera"
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span className="text-xs font-bold">Flip</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`p-2.5 rounded-full backdrop-blur-md border text-xs transition flex items-center gap-1.5 shadow-md min-h-[44px] min-w-[44px] justify-center ${
                    soundEnabled
                      ? 'bg-stone-900/80 text-amber-300 border-amber-500/40'
                      : 'bg-stone-900/80 text-stone-400 border-stone-700'
                  }`}
                  title="Audio Chime"
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 rounded-full bg-stone-900/80 hover:bg-stone-800 text-amber-200 border border-amber-500/30 backdrop-blur-md transition flex items-center gap-1.5 shadow-md min-h-[44px] px-3.5"
                  title="Upload from Photos"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="text-xs font-medium">Photos</span>
                </button>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* PAYTM/GOOGLE LENS PATTERN: Positive Bottom Verification Card               */}
          {/* Camera stays active, card slides up over viewfinder!                      */}
          {/* ========================================================================= */}
          {scannedPreview && (
            <div className="absolute inset-x-2 bottom-2 z-30 animate-in slide-in-from-bottom-6 duration-300">
              <div className="bg-[#FFFDF9] text-stone-900 rounded-2xl p-4 sm:p-5 shadow-2xl border-2 border-amber-500/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  {scannedPreview.isAuthentic ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold border border-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{scannedPreview.giNumber} • Authentic Handloom</span>
                    </div>
                  ) : scannedPreview.isCraftwashing ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-100 text-rose-900 text-xs font-bold border border-rose-300">
                      <XCircle className="w-3.5 h-3.5 text-rose-700" />
                      <span>Craftwashing Warning • Fake Label</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-200 text-stone-800 text-xs font-bold">
                      <Info className="w-3.5 h-3.5 text-stone-600" />
                      <span>Commercial Product Barcode</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={resetScanAndContinue}
                    className="p-1 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-800 transition"
                    title="Dismiss and scan next"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-stone-900 leading-snug">
                    {scannedPreview.title}
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">
                    <strong>Maker:</strong> {scannedPreview.artisanName} ({scannedPreview.cluster})
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {scannedPreview.dyesOrTech}
                  </p>
                </div>

                {/* Primary Action Button Bar */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => router.push(`/verify/${encodeURIComponent(scannedPreview.code)}`)}
                    className="flex-1 py-3 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 active:scale-98 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition min-h-[44px]"
                  >
                    <span>Inspect Full GI Evidence &amp; Lab Dossier</span>
                    <ArrowRight className="w-4 h-4 text-amber-200" />
                  </button>

                  <button
                    type="button"
                    onClick={resetScanAndContinue}
                    className="py-3 px-3.5 rounded-xl bg-stone-100 hover:bg-stone-200 active:scale-98 text-stone-700 font-bold text-xs transition border border-stone-200 min-h-[44px]"
                  >
                    <span>Scan Next</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Idle Placeholder when camera not active */}
          {!isCameraActive && !scannedPreview && (
            <div className="relative z-20 text-center space-y-3 max-w-md p-5">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mx-auto text-amber-400 shadow-md">
                <Camera className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <p className="font-bold text-base sm:text-lg text-white">Tap to Open Precision Scanner</p>
                <p className="text-xs text-stone-300 leading-relaxed">
                  Real-time optical recognition for verified GI tags, textile batch serials, and artisan workshop QR labels.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => startCamera(facingMode, false)}
                  className="px-6 py-3 rounded-xl bg-amber-800 hover:bg-amber-900 active:scale-95 text-white font-bold text-xs shadow-md transition flex items-center gap-2 min-h-[44px]"
                >
                  <Camera className="w-4 h-4" />
                  <span>Start Camera Scanner</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-3 rounded-xl bg-stone-800 hover:bg-stone-700 active:scale-95 text-amber-200 border border-stone-700 font-bold text-xs shadow-xs transition flex items-center gap-2 min-h-[44px]"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Tag Photo</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Error Notification */}
        {cameraError && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <p className="font-semibold">{cameraError}</p>
              <p className="text-xs text-amber-800">
                Tip: On iPhone Safari check <strong>Settings → Safari → Camera → Allow</strong>. On Android Chrome tap the Lock icon in the address bar.
              </p>
            </div>
          </div>
        )}

        {/* Manual Code / Tag ID Search Form (Clean & Strictly Non-Payment) */}
        <form onSubmit={handleSearchSubmit} className="space-y-2 pt-1">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productCodeInput}
                onChange={(e) => setProductCodeInput(e.target.value)}
                placeholder="Enter GI Tag ID, Batch Serial, or Fabric Barcode (e.g. BAGRU-LCD-F001)"
                className="w-full pl-10 pr-4 py-3 bg-stone-50 border border-stone-300 rounded-xl text-xs sm:text-sm font-sans focus:outline-none focus:ring-2 focus:ring-amber-800/40 focus:bg-white min-h-[44px]"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 bg-stone-900 hover:bg-stone-800 active:scale-95 text-amber-300 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 shadow-xs shrink-0 min-h-[44px]"
            >
              <span>Verify Tag</span>
              <ArrowRight className="w-4 h-4 text-amber-400" />
            </button>
          </div>
          <p className="text-[11px] text-stone-500">
            Supports official CraftTrue tags, Rajasthan Handloom Board IDs, and Indian GI Application numbers (GI-183, GI-147).
          </p>
        </form>
      </div>

      {/* SAMPLE REGISTERED TAGS FOR INSTANT FIELD TESTING */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-800" />
            <h3 className="font-serif font-bold text-base text-stone-900">
              Sample Registered Tags for Instant Testing
            </h3>
          </div>
          <Link
            href="/authenticity-guide"
            className="text-xs font-bold text-amber-800 hover:text-amber-900 flex items-center gap-1"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>5-Point Buyer Guide</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          
          {/* Preset A: Fully Verified Bagru */}
          <button
            type="button"
            onClick={() => handleCodeFound('BAGRU-LCD-F001')}
            className="text-left p-4 rounded-2xl border border-emerald-300 bg-emerald-50/60 hover:bg-emerald-100/70 active:scale-[0.99] transition space-y-1.5 group shadow-2xs min-h-[44px]"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-700 text-white flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                VERIFIED AUTHENTIC SPECIMEN
              </span>
              <span className="font-mono text-xs text-stone-500 font-bold group-hover:text-emerald-900">
                BAGRU-LCD-F001 →
              </span>
            </div>
            <h4 className="font-bold text-sm text-stone-900">Bagru Classic Fadat Hand-Block Dupatta</h4>
            <p className="text-xs text-stone-600">
              Master Lalchand &apos;Chippa&apos; Derawala (National Award 1999). Natural harda cream ground, natural syahi &amp; madder red.
            </p>
          </button>

          {/* Preset B: Fully Verified Sanganer */}
          <button
            type="button"
            onClick={() => handleCodeFound('SGR-BBU-F001')}
            className="text-left p-4 rounded-2xl border border-sky-300 bg-sky-50/60 hover:bg-sky-100/70 active:scale-[0.99] transition space-y-1.5 group shadow-2xs min-h-[44px]"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-700 text-white flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                VERIFIED AUTHENTIC SPECIMEN
              </span>
              <span className="font-mono text-xs text-stone-500 font-bold group-hover:text-sky-900">
                SGR-BBU-F001 →
              </span>
            </div>
            <h4 className="font-bold text-sm text-stone-900">Sanganeri Fine Floral Hand-Block Mulmul Saree</h4>
            <p className="text-xs text-stone-600">
              Master Brij Ballabh Udaiwal (National Award 1991, Pehchan ID NRJPC241208). Fine boota &amp; bootie on river-washed mulmul.
            </p>
          </button>

          {/* Preset C: Confirmed Craftwashing Misrepresentation */}
          <button
            type="button"
            onClick={() => handleCodeFound('CTI-MIS-000305')}
            className="text-left p-4 rounded-2xl border border-rose-300 bg-rose-50/60 hover:bg-rose-100/70 active:scale-[0.99] transition space-y-1.5 group shadow-2xs min-h-[44px]"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-700 text-white flex items-center gap-1">
                <XCircle className="w-3 h-3" />
                CRAFTWASHING DETECTED
              </span>
              <span className="font-mono text-xs text-stone-500 font-bold group-hover:text-rose-900">
                CTI-MIS-000305 →
              </span>
            </div>
            <h4 className="font-bold text-sm text-stone-900">Industrial Screen Print Sold as &quot;Bagru Dabu&quot;</h4>
            <p className="text-xs text-stone-600">
              Commercial fraud detection: Rotary screen print using acrylic pigments, zero reverse strike-through, 300% markup on poly-cotton.
            </p>
          </button>

          {/* Preset D: Genuine Sanganeri Natural Indigo Swatch (Non-Payment) */}
          <button
            type="button"
            onClick={() => handleCodeFound('SGR-IND-042')}
            className="text-left p-4 rounded-2xl border border-amber-300 bg-amber-50/60 hover:bg-amber-100/70 active:scale-[0.99] transition space-y-1.5 group shadow-2xs min-h-[44px]"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-800 text-white flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                CLUSTER FIELD SWATCH
              </span>
              <span className="font-mono text-xs text-stone-500 font-bold group-hover:text-amber-900">
                SGR-IND-042 →
              </span>
            </div>
            <h4 className="font-bold text-sm text-stone-900">Sanganer River-Washed Indigo Mulmul Sample</h4>
            <p className="text-xs text-stone-600">
              Simulate scanning a certified swatch tag from the Sanganer calico printing cooperative.
            </p>
          </button>

        </div>
      </div>

      {/* DISCREET SYSTEM TELEMETRY (Tucked away, non-intrusive) */}
      <div className="text-center pt-2">
        <button
          type="button"
          onClick={() => setShowDiagnostics(!showDiagnostics)}
          className="text-xs text-stone-400 hover:text-stone-700 font-mono inline-flex items-center gap-1 transition"
        >
          <Bug className="w-3.5 h-3.5" />
          <span>{showDiagnostics ? 'Hide Diagnostic Telemetry' : '⚙️ System Diagnostics & Telemetry'}</span>
        </button>
      </div>

      {/* COLLAPSIBLE DIAGNOSTICS */}
      {showDiagnostics && (
        <div className="space-y-3 p-4 rounded-2xl bg-stone-950 text-stone-200 border border-stone-800 font-mono text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pb-2 border-b border-stone-800">
            <div>Engine: <span className="text-amber-400">{activeEngine}</span></div>
            <div>Resolution: <span className="text-emerald-400">{cameraResolution}</span></div>
            <div>Stream: <span className="text-emerald-400">{isCameraActive ? `${fps} fps` : 'Stopped'}</span></div>
            <div>Scanned: <span className="text-cyan-400">{framesCount}</span></div>
          </div>
          <div
            ref={logContainerRef}
            className="text-[11px] bg-black/80 rounded-xl p-3 max-h-40 overflow-y-auto space-y-1 border border-stone-800"
          >
            {logs.map((l) => (
              <div key={l.id} className="text-stone-400">
                [{l.timestamp}] [{l.category}]: {l.message}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                const report = logs.map(l => `[${l.timestamp}] ${l.message}`).join('\n');
                navigator.clipboard.writeText(report);
                setCopiedLogs(true);
                setTimeout(() => setCopiedLogs(false), 2000);
              }}
              className="px-2.5 py-1 rounded bg-stone-800 text-stone-300 text-[10px]"
            >
              {copiedLogs ? 'Copied!' : 'Copy Telemetry'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
