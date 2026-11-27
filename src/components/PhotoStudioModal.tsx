import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, RotateCw, Sparkles, Upload, X } from 'lucide-react';

interface PhotoStudioModalProps {
  isOpen: boolean;
  fieldName: string;
  initialImageSrc?: string;
  aspectRatio?: number;
  onClose: () => void;
  onSave: (croppedDataUrl: string) => void;
}

function applySharpen(imageData: ImageData, amount: number): ImageData {
  if (amount <= 0) return imageData;
  const { width, height, data } = imageData;
  const copy = new Uint8ClampedArray(data);
  const k = (amount / 100) * 0.65;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c];
        const neighbors =
          copy[((y - 1) * width + x) * 4 + c] +
          copy[((y + 1) * width + x) * 4 + c] +
          copy[(y * width + (x - 1)) * 4 + c] +
          copy[(y * width + (x + 1)) * 4 + c];
        const val = center + k * (4 * center - neighbors);
        data[idx + c] = Math.max(0, Math.min(255, val));
      }
    }
  }
  return imageData;
}

export const PhotoStudioModal: React.FC<PhotoStudioModalProps> = ({
  isOpen,
  fieldName,
  initialImageSrc,
  aspectRatio = 250 / 320,
  onClose,
  onSave,
}) => {
  const [sourceSrc, setSourceSrc] = useState<string>(initialImageSrc || '');
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [grayscale, setGrayscale] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [sharpen, setSharpen] = useState(15);
  const [bgBoost, setBgBoost] = useState(0);
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  useEffect(() => {
    if (isOpen) {
      setSourceSrc(initialImageSrc || '');
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setRotation(0);
      setWebcamError(null);
    } else {
      stopWebcam();
    }
  }, [isOpen, initialImageSrc]);

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  };

  useEffect(() => {
    return () => stopWebcam();
  }, []);

  const startWebcam = async () => {
    setWebcamError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      streamRef.current = stream;
      setWebcamActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setWebcamError('Could not access camera. Check browser permissions or upload a file.');
    }
  };

  const captureFromWebcam = () => {
    const video = videoRef.current;
    if (!video) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth || 640;
    c.height = video.videoHeight || 480;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, c.width, c.height);
    setSourceSrc(c.toDataURL('image/png'));
    setZoom(1.1);
    setOffsetX(0);
    setOffsetY(0);
    stopWebcam();
  };

  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !img.complete || img.naturalWidth === 0) return;

    const outW = 360;
    const outH = Math.round(outW / aspectRatio);
    canvas.width = outW;
    canvas.height = outH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);

    ctx.save();
    const filters: string[] = [];
    if (grayscale) filters.push('grayscale(100%)');
    if (brightness !== 100) filters.push(`brightness(${brightness}%)`);
    if (contrast !== 100) filters.push(`contrast(${contrast}%)`);
    if (filters.length > 0) ctx.filter = filters.join(' ');

    const baseScale = Math.max(outW / img.naturalWidth, outH / img.naturalHeight);
    const finalScale = baseScale * zoom;

    ctx.translate(outW / 2 + offsetX, outH / 2 + offsetY);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(finalScale, finalScale);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    if (bgBoost > 0) {
      const idata = ctx.getImageData(0, 0, outW, outH);
      const d = idata.data;
      const threshold = 245 - bgBoost * 1.1;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum > threshold) {
          const factor = Math.min(1, (lum - threshold) / (255 - threshold));
          d[i] = d[i] + (255 - d[i]) * factor * 0.85;
          d[i + 1] = d[i + 1] + (255 - d[i + 1]) * factor * 0.85;
          d[i + 2] = d[i + 2] + (255 - d[i + 2]) * factor * 0.85;
        }
      }
      ctx.putImageData(idata, 0, 0);
    }

    if (sharpen > 0) {
      const idata = ctx.getImageData(0, 0, outW, outH);
      ctx.putImageData(applySharpen(idata, sharpen), 0, 0);
    }
  }, [aspectRatio, zoom, offsetX, offsetY, rotation, grayscale, brightness, contrast, sharpen, bgBoost]);

  useEffect(() => {
    if (!sourceSrc) return;
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      drawPreview();
    };
    img.src = sourceSrc;
  }, [sourceSrc, drawPreview]);

  useEffect(() => {
    drawPreview();
  }, [drawPreview]);

  const handleApplySave = () => {
    const img = imgRef.current;
    if (!img) return;
    const outW = 500;
    const outH = Math.round(outW / aspectRatio);
    const scaleRatio = outW / 360;

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);

    ctx.save();
    const filters: string[] = [];
    if (grayscale) filters.push('grayscale(100%)');
    if (brightness !== 100) filters.push(`brightness(${brightness}%)`);
    if (contrast !== 100) filters.push(`contrast(${contrast}%)`);
    if (filters.length > 0) ctx.filter = filters.join(' ');

    const baseScale = Math.max(outW / img.naturalWidth, outH / img.naturalHeight);
    const finalScale = baseScale * zoom;
    ctx.translate(outW / 2 + offsetX * scaleRatio, outH / 2 + offsetY * scaleRatio);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(finalScale, finalScale);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    if (bgBoost > 0) {
      const idata = ctx.getImageData(0, 0, outW, outH);
      const d = idata.data;
      const threshold = 245 - bgBoost * 1.1;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum > threshold) {
          const factor = Math.min(1, (lum - threshold) / (255 - threshold));
          d[i] = d[i] + (255 - d[i]) * factor * 0.85;
          d[i + 1] = d[i + 1] + (255 - d[i + 1]) * factor * 0.85;
          d[i + 2] = d[i + 2] + (255 - d[i + 2]) * factor * 0.85;
        }
      }
      ctx.putImageData(idata, 0, 0);
    }

    if (sharpen > 0) {
      const idata = ctx.getImageData(0, 0, outW, outH);
      ctx.putImageData(applySharpen(idata, sharpen), 0, 0);
    }

    onSave(c.toDataURL('image/png'));
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Photo Studio & Cropper · {fieldName}
            </h2>
            <p className="text-xs text-slate-400">
              Drag to position face, zoom, capture from webcam, or apply B&W print presets
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left: Crop Canvas or Webcam */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 w-full justify-center">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload File</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    stopWebcam();
                    const r = new FileReader();
                    r.onload = () => {
                      setSourceSrc(r.result as string);
                      setZoom(1);
                      setOffsetX(0);
                      setOffsetY(0);
                    };
                    r.readAsDataURL(f);
                  }}
                />
              </label>

              {!webcamActive ? (
                <button
                  type="button"
                  onClick={startWebcam}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Use Webcam</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={captureFromWebcam}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Snap Photo</span>
                </button>
              )}
            </div>

            {webcamError && (
              <p className="text-xs text-red-600 text-center">{webcamError}</p>
            )}

            {webcamActive ? (
              <div className="relative w-72 bg-slate-900 rounded-lg overflow-hidden border border-slate-300">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-auto block"
                />
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-36 h-48 border-2 border-dashed border-white/80 rounded-[999px]" />
                </div>
              </div>
            ) : sourceSrc ? (
              <div
                className="relative border border-slate-300 rounded-lg overflow-hidden bg-slate-100 cursor-grab active:cursor-grabbing select-none"
                style={{ width: 260 }}
                onMouseDown={(e) => {
                  dragRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: offsetX,
                    origY: offsetY,
                  };
                }}
                onMouseMove={(e) => {
                  if (!dragRef.current) return;
                  setOffsetX(dragRef.current.origX + (e.clientX - dragRef.current.startX));
                  setOffsetY(dragRef.current.origY + (e.clientY - dragRef.current.startY));
                }}
                onMouseUp={() => {
                  dragRef.current = null;
                }}
                onMouseLeave={() => {
                  dragRef.current = null;
                }}
              >
                <canvas ref={previewCanvasRef} className="w-full h-auto block" />
                {/* Subtle oval head alignment guide */}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-[56%] h-[62%] border border-dashed border-blue-500/45 rounded-[999px] -translate-y-2" />
                </div>
              </div>
            ) : (
              <div className="w-64 h-80 border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center text-xs text-slate-400 p-4 text-center">
                <p>Upload a member photo or click "Use Webcam" to capture live.</p>
              </div>
            )}
          </div>

          {/* Right: Controls & Presets */}
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-800">
                1-Click Studio Presets
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setGrayscale(true);
                    setBrightness(105);
                    setContrast(118);
                    setSharpen(25);
                    setBgBoost(30);
                  }}
                  className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 rounded-md cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Fayda B&W</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGrayscale(false);
                    setBrightness(108);
                    setContrast(108);
                    setSharpen(20);
                    setBgBoost(20);
                  }}
                  className="px-2 py-2 text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-md cursor-pointer"
                >
                  Color Bright
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGrayscale(false);
                    setBrightness(100);
                    setContrast(100);
                    setSharpen(0);
                    setBgBoost(0);
                    setZoom(1);
                    setOffsetX(0);
                    setOffsetY(0);
                    setRotation(0);
                  }}
                  className="px-2 py-2 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Zoom</span>
                  <span className="font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">Rotate</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRotation((r) => r - 90)}
                    className="px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                  >
                    -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => r + 90)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>+90°</span>
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer pt-1">
                <span>Black & White (Grayscale)</span>
                <input
                  type="checkbox"
                  checked={grayscale}
                  onChange={(e) => setGrayscale(e.target.checked)}
                  className="rounded accent-blue-600"
                />
              </label>

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Brightness</span>
                  <span className="font-mono tabular-nums">{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={140}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Contrast</span>
                  <span className="font-mono tabular-nums">{contrast}%</span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={150}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Crisp Sharpening</span>
                  <span className="font-mono tabular-nums">{sharpen}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sharpen}
                  onChange={(e) => setSharpen(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Clean Light Background</span>
                  <span className="font-mono tabular-nums">{bgBoost}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={80}
                  value={bgBoost}
                  onChange={(e) => setBgBoost(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!sourceSrc}
            onClick={handleApplySave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-md cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply Photo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
