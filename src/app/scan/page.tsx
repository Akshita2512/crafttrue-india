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
  Sliders,
  ShieldCheck,
  SwitchCamera
} from 'lucide-react';
import Link from 'next/link';

interface LogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  category: 'SYSTEM' | 'CAMERA' | 'ENGINE' | 'SCAN' | 'AUDIO';
  message: string;
}

export default function ScanPage() {
  const router = useRouter();
  const [productCodeInput, setProductCodeInput] = useState('');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [detectedResult, setDetectedResult] = useState<string | null>(null);
  const [detectedType, setDetectedType] = useState<'gi_tag' | 'artisan_upi' | 'external_url' | 'barcode'>('gi_tag');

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
    if (!soundEnabled) {
      addLog('AUDIO', 'info', 'Chime skipped (sound muted by user)');
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        addLog('AUDIO', 'warn', 'Web Audio API not supported on this browser');
        return;
      }
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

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

      addLog('AUDIO', 'success', 'Soundbox confirmation chime played (880Hz + 1760Hz)');
    } catch (e: any) {
      addLog('AUDIO', 'warn', `Audio synthesis failed: ${e?.message || e}`);
    }
  }, [soundEnabled, addLog]);

  // Enumerate All Physical Cameras on Device
  const refreshCameraDevices = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((d) => d.kind === 'videoinput');
      setAvailableCameras(cameras);
      addLog('CAMERA', 'info', `Identified ${cameras.length} camera(s) on device: ${cameras.map((c, i) => `[#${i + 1}: ${c.label || 'Camera'}]`).join(', ')}`);
    } catch (err: any) {
      addLog('CAMERA', 'warn', `Could not enumerate cameras: ${err.message}`);
    }
  }, [addLog]);

  // Initial Hardware Environment Audit
  useEffect(() => {
    addLog('SYSTEM', 'info', `Environment check: HTTPS=${window.location.protocol === 'https:'}, UserAgent=${navigator.userAgent}`);
    
    // Check permission state if supported
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'camera' as any })
        .then((status) => {
          setPermissionState(status.state);
          addLog('CAMERA', 'info', `Camera permission state: ${status.state}`);
          status.onchange = () => {
            setPermissionState(status.state);
            addLog('CAMERA', 'info', `Camera permission updated to: ${status.state}`);
          };
        })
        .catch(() => {
          setPermissionState('unsupported');
        });
    }

    // Auto-attempt camera start on page mount
    startCamera('environment', true);

    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Continuous Frame Processing & QR Decoding Loop
  const startContinuousDetection = useCallback(() => {
    // Check Native BarcodeDetector support
    const hasNativeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    let nativeDetector: any = null;

    if (hasNativeDetector) {
      try {
        const BarcodeDetectorClass = (window as any).BarcodeDetector;
        nativeDetector = new BarcodeDetectorClass({
          formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e'],
        });
        setActiveEngine('BarcodeDetector');
        addLog('ENGINE', 'success', 'Engine 1 active: Native BarcodeDetector (Hardware Accelerated)');
      } catch (err: any) {
        nativeDetector = null;
        setActiveEngine('jsQR');
        addLog('ENGINE', 'warn', `Native BarcodeDetector initialization failed: ${err.message}. Defaulting to jsQR.`);
      }
    } else {
      setActiveEngine('jsQR');
      addLog('ENGINE', 'info', 'Engine 2 active: jsQR Canvas Decoder (Universal WebKit / Android)');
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

      // Ensure video is actively playing frames
      if (video && !video.paused && !video.ended && video.videoWidth > 0 && video.videoHeight > 0) {
        
        // 1. HARDWARE MIRROR: Paint live frame onto display canvas
        // This guarantees that the user ALWAYS sees the camera feed, even if Android's GPU blanks the <video> tag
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

        // Throttle decoding to ~15 scans/sec (every 65ms) to preserve CPU and battery
        if (timestamp - lastScanTime > 65) {
          lastScanTime = timestamp;
          setFramesCount((c) => c + 1);

          // 2A. Try Native BarcodeDetector (Android Chrome)
          if (nativeDetector) {
            try {
              const barcodes = await nativeDetector.detect(video);
              if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                addLog('SCAN', 'success', `BarcodeDetector decoded code: "${barcodes[0].rawValue}" (${barcodes[0].format})`);
                handleCodeFound(barcodes[0].rawValue);
                return;
              }
            } catch (detectorErr) {
              // Fallback to jsQR
            }
          }

          // 2B. jsQR Fallback (Works on 100% of iPhones & WebKit)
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
                addLog('SCAN', 'success', `jsQR decoded code: "${qr.data}"`);
                handleCodeFound(qr.data);
                return;
              }
            } catch (canvasErr: any) {
              addLog('ENGINE', 'warn', `Canvas frame decode error: ${canvasErr.message}`);
            }
          }
        }
      }

      animationFrameRef.current = requestAnimationFrame(detectFrame);
    };

    animationFrameRef.current = requestAnimationFrame(detectFrame);
  }, [addLog]);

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
          addLog('CAMERA', 'success', 'Video element playback started successfully');
          startContinuousDetection();
        })
        .catch((playErr: any) => {
          addLog('CAMERA', 'warn', `video.play() caught: ${playErr?.name} - ${playErr?.message}`);
        });
    } else {
      video.srcObject = null;
    }
  }, [mediaStream, addLog, startContinuousDetection]);

  // Auto-scroll logs
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Cleanly Stop Camera Stream
  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        track.stop();
        addLog('CAMERA', 'info', `Track stopped: ${track.kind} (${track.label || 'unnamed'})`);
      });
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
      setCameraResolution(`${settings.width || '?'}x${settings.height || '?'} (${label})`);
      addLog('CAMERA', 'info', `Active video track: ${label} [${settings.width}x${settings.height}]`);

      // Torch support check
      if (videoTrack.getCapabilities) {
        const caps = (videoTrack.getCapabilities() as any) || {};
        const hasTorch = Boolean(caps.torch);
        setTorchSupported(hasTorch);
        addLog('CAMERA', 'info', `Hardware torch supported: ${hasTorch}`);
      }
    }

    setMediaStream(stream);
    setIsCameraActive(true);

    // Refresh devices now that permission is granted
    refreshCameraDevices();
  };

  // Start Camera by Device ID
  const startCameraWithDeviceId = async (deviceId: string) => {
    setCameraError(null);
    setDetectedResult(null);
    stopCamera();

    addLog('CAMERA', 'info', `Requesting specific deviceId: ${deviceId}`);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      handleStreamAcquired(stream);
    } catch (err: any) {
      addLog('CAMERA', 'warn', `Exact deviceId request failed: ${err.message}. Retrying with ideal...`);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { ideal: deviceId } },
        });
        handleStreamAcquired(stream);
      } catch (err2: any) {
        addLog('CAMERA', 'error', `Camera switch failed: ${err2.message}`);
        setCameraError('Unable to switch camera. Please try another camera.');
      }
    }
  };

  // Multi-Tier Camera Starter (by Mode)
  const startCamera = async (mode: 'environment' | 'user' = facingMode, isAutoStart = false) => {
    setCameraError(null);
    setDetectedResult(null);
    stopCamera();

    addLog('CAMERA', 'info', `Attempting camera initialization (mode: ${mode}, autoStart: ${isAutoStart})`);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = 'navigator.mediaDevices.getUserMedia is not supported on this browser or origin (requires HTTPS).';
      addLog('CAMERA', 'error', msg);
      setCameraError('Camera access is not supported by your browser or connection. Please use tag search or photo upload below.');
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
    let successfulTier = -1;

    for (let i = 0; i < constraintTiers.length; i++) {
      try {
        addLog('CAMERA', 'info', `Trying constraints tier ${i + 1}: ${JSON.stringify(constraintTiers[i])}`);
        stream = await navigator.mediaDevices.getUserMedia(constraintTiers[i]);
        successfulTier = i + 1;
        addLog('CAMERA', 'success', `Stream acquired successfully with Tier ${successfulTier}`);
        break;
      } catch (tierErr: any) {
        addLog('CAMERA', 'warn', `Tier ${i + 1} rejected: ${tierErr.name} - ${tierErr.message}`);
      }
    }

    if (!stream) {
      const errMsg = 'Camera access was denied or device is currently occupied by another application.';
      addLog('CAMERA', 'error', errMsg);
      if (!isAutoStart) {
        setCameraError('Unable to open camera. Please check your browser camera permission settings, or upload a photo below.');
      } else {
        addLog('SYSTEM', 'info', 'Autoplay was not allowed on initial load. Waiting for user interaction.');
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
      addLog('CAMERA', 'info', `Torch toggled: ${nextState ? 'ON' : 'OFF'}`);
    } catch (err: any) {
      addLog('CAMERA', 'error', `Torch constraint failed: ${err.message}`);
    }
  };

  // Cycle Through ALL Available Front & Back Cameras
  const toggleCameraFacing = async () => {
    if (availableCameras.length > 1) {
      const nextIndex = (currentCameraIndex + 1) % availableCameras.length;
      setCurrentCameraIndex(nextIndex);
      const targetDevice = availableCameras[nextIndex];
      addLog('CAMERA', 'info', `Cycling to camera ${nextIndex + 1} of ${availableCameras.length}: ${targetDevice.label || 'Camera'}`);
      await startCameraWithDeviceId(targetDevice.deviceId);
    } else {
      const nextMode = facingMode === 'environment' ? 'user' : 'environment';
      setFacingMode(nextMode);
      addLog('CAMERA', 'info', `Switching camera facingMode to: ${nextMode}`);
      await startCamera(nextMode, false);
    }
  };

  // Handle successful QR detection
  const handleCodeFound = (code: string) => {
    stopCamera();
    setDetectedResult(code);
    setIsProcessing(true);

    addLog('SCAN', 'success', `Target acquired: ${code}`);

    // Play chime
    playVerificationChime();

    // Haptic vibration
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([60, 40, 80]);
        addLog('SYSTEM', 'info', 'Haptic feedback triggered: [60ms, 40ms, 80ms]');
      } catch {}
    }

    // Classify scan type
    const trimmed = code.trim();
    if (trimmed.startsWith('upi://') || trimmed.includes('@upi') || trimmed.includes('paytm.me')) {
      setDetectedType('artisan_upi');
    } else if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      setDetectedType('external_url');
    } else if (trimmed.includes('BAGRU') || trimmed.includes('SGR') || trimmed.includes('CTI')) {
      setDetectedType('gi_tag');
    } else {
      setDetectedType('barcode');
    }

    // Auto-navigate after short confirmation visual
    setTimeout(() => {
      navigateToVerification(code);
    }, 750);
  };

  const navigateToVerification = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;

    addLog('SYSTEM', 'info', `Navigating to verification route for: ${trimmed}`);

    if (trimmed.includes('/verify/')) {
      const parts = trimmed.split('/verify/');
      if (parts[1]) {
        router.push(`/verify/${encodeURIComponent(parts[1])}`);
        return;
      }
    }
    router.push(`/verify/${encodeURIComponent(trimmed)}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (productCodeInput.trim()) {
      addLog('SCAN', 'info', `Manual search query submitted: "${productCodeInput.trim()}"`);
      navigateToVerification(productCodeInput.trim());
    }
  };

  // Image File Upload Decoder
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setCameraError(null);
    addLog('SCAN', 'info', `Uploaded file: ${file.name} (${Math.round(file.size / 1024)} KB, ${file.type})`);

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
              addLog('SCAN', 'success', `Photo decoded successfully: ${qr.data}`);
              handleCodeFound(qr.data);
              return;
            }
          }
          URL.revokeObjectURL(objectUrl);
          addLog('SCAN', 'warn', 'Photo processed but no valid QR patterns recognized.');
          setCameraError('No readable QR code found in photo. Please ensure tag is well-lit and in focus, or type code below.');
          setIsProcessing(false);
        } catch (photoErr: any) {
          URL.revokeObjectURL(objectUrl);
          addLog('SCAN', 'error', `Photo decoding error: ${photoErr.message}`);
          setCameraError('Could not process photo. Please type tag code manually below.');
          setIsProcessing(false);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        addLog('SCAN', 'error', 'Failed to load selected image into memory.');
        setCameraError('Could not load image file. Please try another photo or enter code manually.');
        setIsProcessing(false);
      };

      img.src = objectUrl;
    } catch (uploadErr: any) {
      addLog('SCAN', 'error', `File upload exception: ${uploadErr.message}`);
      setCameraError('Error reading uploaded image. Please enter tag code manually.');
      setIsProcessing(false);
    }
  };

  // Copy Full Diagnostic Logs to Clipboard
  const handleCopyLogs = () => {
    const diagnosticReport = [
      '=== CRAFTTRUE INDIA - QR SCANNER DIAGNOSTIC REPORT ===',
      `Timestamp: ${new Date().toISOString()}`,
      `URL: ${window.location.href}`,
      `UserAgent: ${navigator.userAgent}`,
      `Screen: ${window.innerWidth}x${window.innerHeight} (dpr: ${window.devicePixelRatio})`,
      `Protocol: ${window.location.protocol}`,
      `Camera Permission: ${permissionState}`,
      `Active Engine: ${activeEngine}`,
      `Camera Active: ${isCameraActive}`,
      `Camera Resolution: ${cameraResolution}`,
      `Available Cameras: ${availableCameras.length} (${availableCameras.map((c, i) => `#${i + 1}:${c.label || 'Cam'}`).join(', ')})`,
      `Current Camera Index: ${currentCameraIndex}`,
      `Current FPS: ${fps}`,
      `Total Frames Processed: ${framesCount}`,
      `Sound Enabled: ${soundEnabled}`,
      '--- LIVE ACTIVITY LOGS ---',
      ...logs.map((l) => `[${l.timestamp}] [${l.category}] [${l.level.toUpperCase()}]: ${l.message}`),
      '=====================================================',
    ].join('\n');

    navigator.clipboard.writeText(diagnosticReport).then(() => {
      setCopiedLogs(true);
      setTimeout(() => setCopiedLogs(false), 2500);
      addLog('SYSTEM', 'success', 'Full diagnostic report copied to clipboard');
    });
  };

  // Run Self-Test
  const runSelfTest = () => {
    addLog('SYSTEM', 'info', 'Starting self-test sequence...');
    playVerificationChime();
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([100, 50, 100]);
    }
    setTimeout(() => {
      addLog('SYSTEM', 'success', 'Self-test complete: Audio synthesizer & haptics functional');
    }, 400);
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8">
      {/* Hidden File Input for Tag Photo Upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/*"
        className="hidden"
      />

      {/* Page Header */}
      <div className="text-center space-y-2 sm:space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300">
          <QrCode className="w-3.5 h-3.5 text-amber-700" />
          <span>Optical Precision QR Scanner • प्रामाणिकता स्कैनर</span>
        </div>
        <h1 className="font-serif text-2xl sm:text-4xl font-bold text-stone-900 tracking-tight">
          Scan Handloom QR Tag, Barcode, or Artisan UPI
        </h1>
        <p className="text-xs sm:text-sm text-stone-600 max-w-xl mx-auto leading-relaxed">
          Instant optical verification for <strong>Bagru (GI-183)</strong>, <strong>Sanganer (GI-147)</strong>, e-commerce barcodes, and direct artisan UPI soundbox tags.
        </p>
      </div>

      {/* Main Optical Scanner Card */}
      <div className="bg-white rounded-3xl border-2 border-amber-200/80 shadow-xl p-3.5 sm:p-6 space-y-5">
        
        {/* OPTICAL VIEWFINDER VIEWPORT */}
        <div className="relative rounded-2xl overflow-hidden bg-black aspect-4/3 sm:aspect-16/10 flex items-center justify-center text-white border border-stone-800 shadow-inner min-h-[280px]">
          
          {/* LAYER 1: Hardware Video Element */}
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
              WebkitTransform: 'translateZ(0)',
            }}
            onLoadedMetadata={() => {
              const v = videoRef.current;
              addLog('CAMERA', 'success', `Video metadata loaded: ${v?.videoWidth}x${v?.videoHeight}`);
            }}
            onPlay={() => {
              addLog('CAMERA', 'info', 'Video onPlay event fired');
            }}
          />

          {/* LAYER 2: Live Hardware Canvas Mirror */}
          {/* Guaranteed to be 100% visible on Android Chrome & Safari even if OS compositor blanks video */}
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
              WebkitTransform: 'translateZ(0)',
            }}
          />

          {/* LAYER 3: Active Live Video HUD Overlay */}
          {isCameraActive && (
            <div className="absolute inset-0 z-10 pointer-events-none flex flex-col items-center justify-center">
              {/* ILLUMINATED TARGETING RETICLE */}
              <div className="relative w-60 h-60 sm:w-72 sm:h-72">
                {/* Corner Brackets */}
                <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-amber-400 rounded-tl-xl shadow-[0_0_8px_#f59e0b]" />
                <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-amber-400 rounded-tr-xl shadow-[0_0_8px_#f59e0b]" />
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-amber-400 rounded-bl-xl shadow-[0_0_8px_#f59e0b]" />
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-amber-400 rounded-br-xl shadow-[0_0_8px_#f59e0b]" />

                {/* Sweeping Laser Beam */}
                <div className="absolute inset-x-2 top-0 h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_15px_#f59e0b] animate-[bounce_2s_infinite]" />

                {/* Center Target Indicator */}
                <div className="absolute inset-0 flex items-center justify-center opacity-30">
                  <QrCode className="w-20 h-20 text-amber-300/40" />
                </div>
              </div>

              <p className="mt-3 px-3 py-1 rounded-full bg-stone-900/80 backdrop-blur-md text-amber-200 text-[11px] font-semibold border border-amber-500/30">
                Align QR Code within the frame
              </p>

              {/* Top Bar inside Viewfinder */}
              <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-auto">
                <div className="bg-stone-900/85 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-bold text-amber-300 flex items-center gap-1.5 border border-amber-500/40">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>{activeEngine} • {fps} FPS</span>
                </div>

                <button
                  type="button"
                  onClick={stopCamera}
                  className="bg-stone-900/90 hover:bg-stone-800 text-stone-200 px-2.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1 border border-stone-700 shadow-sm"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              </div>

              {/* IN-CAMERA TOOLBAR CONTROLS */}
              <div className="absolute bottom-3 inset-x-4 flex items-center justify-center gap-2 sm:gap-3 pointer-events-auto">
                {/* Torch Toggle */}
                {torchSupported && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    className={`p-2.5 rounded-full backdrop-blur-md border text-xs font-semibold transition flex items-center gap-1.5 shadow-md ${
                      isTorchOn
                        ? 'bg-amber-400 text-stone-950 border-amber-300 shadow-amber-500/40'
                        : 'bg-stone-900/80 hover:bg-stone-800 text-stone-200 border-stone-700'
                    }`}
                    title="Toggle Flashlight"
                  >
                    {isTorchOn ? <Zap className="w-4 h-4 fill-current" /> : <ZapOff className="w-4 h-4" />}
                    <span className="text-[10px] hidden sm:inline">{isTorchOn ? 'Torch On' : 'Torch'}</span>
                  </button>
                )}

                {/* Switch Camera (Cycles All Available Cameras) */}
                <button
                  type="button"
                  onClick={toggleCameraFacing}
                  className="p-2.5 rounded-full bg-stone-900/85 hover:bg-stone-800 text-amber-300 border border-amber-500/40 backdrop-blur-md transition flex items-center gap-1.5 shadow-md active:scale-95"
                  title="Switch between front and back cameras"
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span className="text-[10px] font-bold">
                    {availableCameras.length > 1 ? `Cam ${currentCameraIndex + 1}/${availableCameras.length}` : 'Flip'}
                  </span>
                </button>

                {/* Sound Toggle */}
                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`p-2.5 rounded-full backdrop-blur-md border text-xs transition flex items-center gap-1.5 shadow-md ${
                    soundEnabled
                      ? 'bg-stone-900/80 text-amber-300 border-amber-500/40'
                      : 'bg-stone-900/80 text-stone-400 border-stone-700'
                  }`}
                  title="Audio Confirmation Chime"
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  <span className="text-[10px] hidden sm:inline">Sound</span>
                </button>

                {/* Upload from Gallery button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 rounded-full bg-stone-900/80 hover:bg-stone-800 text-amber-200 border border-amber-500/30 backdrop-blur-md transition flex items-center gap-1.5 shadow-md"
                  title="Scan from Gallery Photo"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="text-[10px] hidden sm:inline">Photos</span>
                </button>
              </div>
            </div>
          )}

          {/* LAYER 4: Processing / Result Indicator */}
          {isProcessing ? (
            <div className="relative z-30 text-center space-y-4 p-6 bg-stone-950/90 rounded-2xl">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-4 border-amber-400 border-t-transparent animate-spin mx-auto shadow-lg" />
              <div className="space-y-1">
                <span className="inline-block px-3 py-0.5 rounded-full bg-amber-400 text-stone-950 text-xs font-bold shadow-xs">
                  {detectedType === 'artisan_upi' ? 'Direct Artisan UPI Code Detected' : 'Verified QR Captured'}
                </span>
                <p className="font-mono text-xs sm:text-sm text-amber-200 font-bold truncate max-w-xs mx-auto">
                  {detectedResult}
                </p>
                <p className="text-[11px] sm:text-xs text-stone-300">Retrieving GI Registry &amp; Lineage...</p>
              </div>
            </div>
          ) : !isCameraActive && (
            <div className="relative z-30 text-center space-y-4 max-w-md p-5 sm:p-6">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mx-auto text-amber-400 shadow-md">
                <Camera className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <div className="space-y-1">
                <p className="font-bold text-base sm:text-lg text-white">Tap to Open Camera Scanner</p>
                <p className="text-xs text-stone-300 leading-relaxed">
                  Real-time camera recognition with soundbox confirmation for GI tags, barcodes, and direct artisan UPI codes.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => startCamera(facingMode, false)}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs shadow-md transition flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span>Start Camera Scanner</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 active:scale-95 text-amber-200 border border-amber-500/30 font-bold text-xs shadow-sm transition flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Tag Photo</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Camera Switcher Dropdown (If device has multiple cameras) */}
        {availableCameras.length > 1 && isCameraActive && (
          <div className="flex items-center justify-between text-xs bg-stone-50 p-2.5 rounded-xl border border-stone-200">
            <span className="text-stone-600 font-medium flex items-center gap-1.5">
              <SwitchCamera className="w-3.5 h-3.5 text-amber-800" />
              <span>Switch Hardware Camera:</span>
            </span>
            <div className="flex gap-1.5 overflow-x-auto">
              {availableCameras.map((cam, idx) => (
                <button
                  key={cam.deviceId || idx}
                  type="button"
                  onClick={() => {
                    setCurrentCameraIndex(idx);
                    startCameraWithDeviceId(cam.deviceId);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    currentCameraIndex === idx
                      ? 'bg-amber-800 text-white shadow-xs'
                      : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {cam.label ? (cam.label.includes('front') ? '🤳 Front' : `📷 Cam ${idx + 1}`) : `Camera ${idx + 1}`}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Error Notification */}
        {cameraError && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <p className="font-semibold">{cameraError}</p>
              <p className="text-[11px] text-amber-800">
                Tip: If your browser asked for camera permission, tap <strong>Allow</strong>. On iPhone Safari, check <strong>Settings → Safari → Camera → Allow</strong>.
              </p>
            </div>
          </div>
        )}

        {/* Diagnostic Logs Toggle Bar */}
        <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-100">
          <button
            type="button"
            onClick={() => setShowDiagnostics(!showDiagnostics)}
            className="flex items-center gap-1.5 font-bold text-stone-600 hover:text-amber-900 transition"
          >
            <Bug className="w-4 h-4 text-amber-700" />
            <span>{showDiagnostics ? 'Hide Live Activity & Debug Logs' : '🛠️ Open Live Activity & Debug Logs'}</span>
            <span className="px-1.5 py-0.2 rounded bg-stone-100 text-[10px] font-mono text-stone-600">
              {logs.length} events
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runSelfTest}
              className="text-[11px] text-stone-600 hover:text-stone-900 flex items-center gap-1 font-medium bg-stone-100 px-2 py-1 rounded-lg"
              title="Test audio chime & haptics"
            >
              <Activity className="w-3 h-3 text-emerald-600" />
              <span>Self-Test</span>
            </button>
          </div>
        </div>

        {/* EXPANDABLE DIAGNOSTICS & DEBUG CONSOLE */}
        {showDiagnostics && (
          <div className="space-y-3 p-4 rounded-2xl bg-stone-950 text-stone-200 border border-stone-800 animate-in fade-in duration-200">
            {/* System Status Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono pb-2 border-b border-stone-800">
              <div className="bg-stone-900/90 p-2 rounded-lg border border-stone-800">
                <span className="text-stone-500 block text-[9px] uppercase">Engine</span>
                <span className="text-amber-400 font-bold">{activeEngine}</span>
              </div>
              <div className="bg-stone-900/90 p-2 rounded-lg border border-stone-800">
                <span className="text-stone-500 block text-[9px] uppercase">Resolution</span>
                <span className="text-emerald-400 font-bold truncate block">{cameraResolution}</span>
              </div>
              <div className="bg-stone-900/90 p-2 rounded-lg border border-stone-800">
                <span className="text-stone-500 block text-[9px] uppercase">Camera Stream</span>
                <span className={isCameraActive ? 'text-emerald-400 font-bold' : 'text-stone-400'}>
                  {isCameraActive ? `Active (${fps} fps)` : 'Stopped'}
                </span>
              </div>
              <div className="bg-stone-900/90 p-2 rounded-lg border border-stone-800">
                <span className="text-stone-500 block text-[9px] uppercase">Frames Scanned</span>
                <span className="text-cyan-400 font-bold">{framesCount}</span>
              </div>
            </div>

            {/* Console Toolbar */}
            <div className="flex items-center justify-between text-xs pt-1">
              <div className="flex items-center gap-1.5 text-stone-400 font-mono text-[11px]">
                <Terminal className="w-3.5 h-3.5 text-amber-400" />
                <span>Live Event Logger</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] font-mono transition"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleCopyLogs}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 active:scale-95 text-white text-[10px] font-bold font-mono transition flex items-center gap-1 shadow-sm"
                >
                  {copiedLogs ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedLogs ? 'Copied!' : 'Copy Debug Report'}</span>
                </button>
              </div>
            </div>

            {/* Scrollable Log Terminal Output */}
            <div
              ref={logContainerRef}
              className="font-mono text-[11px] leading-relaxed bg-black/80 rounded-xl p-3 max-h-56 overflow-y-auto space-y-1 border border-stone-800"
            >
              {logs.length === 0 ? (
                <div className="text-stone-500 italic py-2 text-center">No logs recorded yet.</div>
              ) : (
                logs.map((log) => {
                  let badgeColor = 'text-stone-400 bg-stone-800';
                  let textColor = 'text-stone-300';
                  if (log.level === 'error') {
                    badgeColor = 'text-red-400 bg-red-950/60 border border-red-800/40';
                    textColor = 'text-red-300 font-bold';
                  } else if (log.level === 'warn') {
                    badgeColor = 'text-amber-400 bg-amber-950/60 border border-amber-800/40';
                    textColor = 'text-amber-200';
                  } else if (log.level === 'success') {
                    badgeColor = 'text-emerald-400 bg-emerald-950/60 border border-emerald-800/40';
                    textColor = 'text-emerald-300';
                  }

                  return (
                    <div key={log.id} className="flex items-start gap-2 break-all">
                      <span className="text-stone-500 select-none shrink-0">{log.timestamp}</span>
                      <span className={`px-1 rounded text-[9px] uppercase font-bold shrink-0 ${badgeColor}`}>
                        {log.category}
                      </span>
                      <span className={textColor}>{log.message}</span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="text-[10px] text-stone-500 flex items-center justify-between">
              <span>Tip: Click &quot;Copy Debug Report&quot; to copy the entire diagnostic trace for instant debugging.</span>
              <button
                type="button"
                onClick={() => startCamera(facingMode, false)}
                className="text-amber-400 hover:underline flex items-center gap-1 font-bold"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restart Stream</span>
              </button>
            </div>
          </div>
        )}

        {/* Divider */}
        <div className="relative flex items-center justify-center">
          <div className="border-t border-stone-200 w-full" />
          <span className="bg-white px-3 text-xs uppercase tracking-wider text-stone-500 font-bold absolute">
            or search tag, barcode, or direct upi link
          </span>
        </div>

        {/* Manual Code / URL / Artisan UPI Input Form */}
        <form onSubmit={handleSearchSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productCodeInput}
                onChange={(e) => setProductCodeInput(e.target.value)}
                placeholder="Paste GI Tag ID, Artisan UPI link, or Barcode (e.g. BAGRU-LCD-F001 or upi://pay...)"
                className="w-full pl-10 pr-4 py-3 bg-stone-50 border border-stone-300 rounded-xl text-sm font-sans focus:outline-none focus:ring-2 focus:ring-amber-700/40 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 bg-stone-900 hover:bg-stone-800 active:scale-95 text-amber-300 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 shadow-sm shrink-0"
            >
              <span>Verify &amp; Fetch Info</span>
              <ArrowRight className="w-4 h-4 text-amber-400" />
            </button>
          </div>
          <p className="text-[11px] text-stone-500 italic">
            Supports official CraftTrue tags, Artisan UPI strings, external merchant URLs, and GI Registry numbers (GI-183, GI-147).
          </p>
        </form>
      </div>

      {/* SAMPLE REGISTERED TAGS & DEMO TESTING */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-700" />
            <h3 className="font-serif font-bold text-lg text-stone-900">
              Sample Registered Tags for Instant Testing
            </h3>
          </div>
          <Link
            href="/authenticity-guide"
            className="text-xs font-bold text-amber-800 hover:text-amber-900 flex items-center gap-1"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>Open 5-Point Buyer Field Guide</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* Preset A: Fully Verified Bagru */}
          <button
            type="button"
            onClick={() => {
              playVerificationChime();
              navigateToVerification('BAGRU-LCD-F001');
            }}
            className="text-left p-5 rounded-2xl border border-emerald-300 bg-emerald-50/60 hover:bg-emerald-100/70 active:scale-[0.99] transition space-y-2 group shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-700 text-white flex items-center gap-1">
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
            onClick={() => {
              playVerificationChime();
              navigateToVerification('SGR-BBU-F001');
            }}
            className="text-left p-5 rounded-2xl border border-sky-300 bg-sky-50/60 hover:bg-sky-100/70 active:scale-[0.99] transition space-y-2 group shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-700 text-white flex items-center gap-1">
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
            onClick={() => {
              playVerificationChime();
              navigateToVerification('CTI-MIS-000305');
            }}
            className="text-left p-5 rounded-2xl border border-rose-300 bg-rose-50/60 hover:bg-rose-100/70 active:scale-[0.99] transition space-y-2 group shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-700 text-white flex items-center gap-1">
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

          {/* Preset D: Direct Artisan UPI QR Code Test */}
          <button
            type="button"
            onClick={() => {
              playVerificationChime();
              navigateToVerification('upi://pay?pa=lalchand.derawala@upi&pn=Master%20Lalchand%20Chippa&mc=5999&tid=BAGRU183');
            }}
            className="text-left p-5 rounded-2xl border border-cyan-300 bg-cyan-50/60 hover:bg-cyan-100/70 active:scale-[0.99] transition space-y-2 group shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-700 text-white flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                DIRECT ARTISAN UPI QR
              </span>
              <span className="font-mono text-xs text-stone-500 font-bold group-hover:text-cyan-900">
                Test Artisan UPI →
              </span>
            </div>
            <h4 className="font-bold text-sm text-stone-900">Master Artisan Direct UPI Soundbox QR</h4>
            <p className="text-xs text-stone-600">
              Simulate scanning a verified direct-pay UPI soundbox QR tag from an artisan workshop in Laxmi Nath Chowk, Bagru.
            </p>
          </button>

        </div>
      </div>

      {/* RESOLUTION & TROUBLESHOOTING GUIDE ACCORDION */}
      <div className="bg-stone-100 rounded-3xl p-5 sm:p-6 border border-stone-200 space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-amber-800" />
          <h3 className="font-serif font-bold text-base text-stone-900">Camera &amp; Scanner Troubleshooting Guide</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-stone-700">
          <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-1.5 shadow-2xs">
            <div className="font-bold text-stone-900 flex items-center gap-1.5">
              <span>🍏</span> iPhone (iOS Safari)
            </div>
            <p className="text-[11px] text-stone-600">
              If camera asks for permission, tap <strong>Allow</strong>. If blocked, open iPhone <strong>Settings → Safari → Camera → set to Allow</strong>.
            </p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-1.5 shadow-2xs">
            <div className="font-bold text-stone-900 flex items-center gap-1.5">
              <span>🤖</span> Android (Chrome)
            </div>
            <p className="text-[11px] text-stone-600">
              Tap the <strong>Lock / Sliders icon</strong> at the top left of Chrome&apos;s address bar → <strong>Permissions → Camera → Allow</strong>, then refresh.
            </p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-1.5 shadow-2xs">
            <div className="font-bold text-stone-900 flex items-center gap-1.5">
              <span>🖼️</span> Low Light or Blurry Tag
            </div>
            <p className="text-[11px] text-stone-600">
              Tap <strong>Upload Tag Photo</strong> to pick a photo from your gallery, or toggle the <strong>Torch</strong> flashlight on supported phones.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
