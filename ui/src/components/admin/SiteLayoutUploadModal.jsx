import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { apiClient } from '@/lib/apiClient';
import {
  Upload,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  Save,
  Trash2,
  Loader2,
  Image as ImageIcon,
  Crosshair,
} from 'lucide-react';

// Matches the portrait printable area in server/report_generator.py
// (frame usable width ≈ 495 pt, usable height ≈ 732 pt -> 2x crisp canvas)
const EXPORT_WIDTH = 990;
const EXPORT_HEIGHT = 1464;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const SiteLayoutUploadModal = ({ open, onOpenChange, job, onSaved }) => {
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const loadedImageRef = useRef(null);

  const [loadingExisting, setLoadingExisting] = useState(false);
  const [imageSrc, setImageSrc] = useState(null);
  const [imageReady, setImageReady] = useState(false);
  const [hasExistingSaved, setHasExistingSaved] = useState(false);
  const [scale, setScale] = useState(100); // percentage: 25 - 250
  const [rotation, setRotation] = useState(0); // degrees: -180 to 180
  const [showGuides, setShowGuides] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Reset and load existing site layout whenever modal opens for a job
  useEffect(() => {
    if (!open || !job?.id) return;

    let cancelled = false;
    setScale(100);
    setRotation(0);
    setIsDirty(false);
    setImageReady(false);
    loadedImageRef.current = null;

    const loadExisting = async () => {
      if (job.site_layout_image) {
        setImageSrc(job.site_layout_image);
        setHasExistingSaved(true);
        return;
      }

      if (job.has_site_layout === false) {
        setImageSrc(null);
        setHasExistingSaved(false);
        return;
      }

      setLoadingExisting(true);
      try {
        const { data, error } = await apiClient
          .from('jobs')
          .select('*')
          .eq('id', job.id)
          .maybeSingle();
        if (error) throw error;
        if (!cancelled) {
          const savedImg = data?.site_layout_image || null;
          setImageSrc(savedImg);
          setHasExistingSaved(Boolean(savedImg));
        }
      } catch (err) {
        console.error('Failed to load existing site layout:', err);
        if (!cancelled) {
          setImageSrc(null);
          setHasExistingSaved(false);
        }
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    };

    loadExisting();
    return () => {
      cancelled = true;
    };
  }, [open, job?.id, job?.site_layout_image, job?.has_site_layout]);

  // Decode selected/existing image into an HTMLImageElement for canvas drawing
  useEffect(() => {
    if (!imageSrc) {
      loadedImageRef.current = null;
      setImageReady(false);
      return;
    }

    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (!cancelled) {
        loadedImageRef.current = img;
        setImageReady(true);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        loadedImageRef.current = null;
        setImageReady(false);
        toast({
          title: 'Invalid Image',
          description: 'Could not load the selected image. Please try another file.',
          variant: 'destructive',
        });
      }
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc, toast]);

  // Draw the transformed image centered horizontally and vertically onto a target canvas
  const renderToCanvas = useCallback(
    (targetCanvas, img, currentScale, currentRotation) => {
      if (!targetCanvas || !img) return;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      const cw = targetCanvas.width;
      const ch = targetCanvas.height;

      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);

      const rad = (currentRotation * Math.PI) / 180;
      const absCos = Math.abs(Math.cos(rad));
      const absSin = Math.abs(Math.sin(rad));

      // Bounding box of rotated image at native pixel size
      const rotW = img.naturalWidth * absCos + img.naturalHeight * absSin;
      const rotH = img.naturalWidth * absSin + img.naturalHeight * absCos;

      // Contain-fit inside canvas with subtle breathing padding at 100% scale
      const pad = Math.round(cw * 0.02);
      const fitScale = Math.min((cw - pad * 2) / rotW, (ch - pad * 2) / rotH);
      const finalScale = fitScale * (currentScale / 100);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate(rad);
      ctx.scale(finalScale, finalScale);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      ctx.restore();
    },
    []
  );

  // Re-render live preview canvas whenever image, scale, or rotation changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img || !imageReady) return;
    renderToCanvas(canvas, img, scale, rotation);
  }, [imageReady, scale, rotation, renderToCanvas]);

  const handleFile = (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      toast({
        title: 'Unsupported File',
        description: 'Please upload an image file (PNG, JPG, WEBP, etc.).',
        variant: 'destructive',
      });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast({
        title: 'File Too Large',
        description: 'Please choose an image smaller than 15 MB.',
        variant: 'destructive',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result;
      if (typeof result === 'string') {
        setImageSrc(result);
        setScale(100);
        setRotation(0);
        setIsDirty(true);
      }
    };
    reader.onerror = () => {
      toast({
        title: 'Read Error',
        description: 'Failed to read the selected image file.',
        variant: 'destructive',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  const normalizeAngle = (deg) => {
    let a = ((deg + 180) % 360 + 360) % 360 - 180;
    if (a === -180 && deg > 0) a = 180;
    return a;
  };

  const adjustRotation = (delta) => {
    setRotation((prev) => normalizeAngle(prev + delta));
    setIsDirty(true);
  };

  const adjustScale = (delta) => {
    setScale((prev) => Math.min(250, Math.max(25, prev + delta)));
    setIsDirty(true);
  };

  const handleResetTransform = () => {
    setScale(100);
    setRotation(0);
    setIsDirty(true);
  };

  const handleClearImage = () => {
    setImageSrc(null);
    setImageReady(false);
    loadedImageRef.current = null;
    setScale(100);
    setRotation(0);
    setIsDirty(true);
  };

  const exportTransformedBase64 = () => {
    const img = loadedImageRef.current;
    if (!img) return null;

    // If existing saved image wasn't modified at all, keep original base64 as-is
    if (!isDirty && hasExistingSaved && scale === 100 && rotation === 0 && imageSrc) {
      return imageSrc;
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = EXPORT_WIDTH;
    exportCanvas.height = EXPORT_HEIGHT;
    renderToCanvas(exportCanvas, img, scale, rotation);

    // Prefer lossless PNG for crisp CAD/layout drawings; fall back to high-quality JPEG if large
    const pngDataUrl = exportCanvas.toDataURL('image/png');
    if (pngDataUrl.length <= 2_500_000) {
      return pngDataUrl;
    }
    return exportCanvas.toDataURL('image/jpeg', 0.92);
  };

  const handleSave = async () => {
    if (!job?.id) return;
    setIsSaving(true);
    try {
      const base64Payload = imageSrc ? exportTransformedBase64() : '';

      const { data, error } = await apiClient
        .from('jobs')
        .update({ site_layout_image: base64Payload })
        .eq('id', job.id);

      if (error) throw error;

      const savedValue = base64Payload || null;
      toast({
        title: savedValue ? 'Site Layout Saved' : 'Site Layout Removed',
        description: savedValue
          ? `Site layout image has been saved for ${job.job_code || `Job #${job.id}`} and will appear centered in the report.`
          : `Site layout image has been removed from ${job.job_code || `Job #${job.id}`}.`,
      });

      if (onSaved) {
        onSaved(savedValue, data);
      }
      onOpenChange(false);
    } catch (err) {
      console.error('Error saving site layout:', err);
      toast({
        title: 'Save Failed',
        description: err.message || 'Could not save site layout image.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[900px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <ImageIcon className="w-5 h-5 text-primary" />
            Upload Site Layout
            {job?.job_code && (
              <span className="ml-1 font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 dark:bg-muted dark:text-foreground">
                {job.job_code}
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Upload, scale, and rotate the site layout image. It will be centered horizontally and
            vertically on the Annexure-I site layout page of the PDF report.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileInputChange}
          className="hidden"
        />

        {loadingExisting ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading existing site layout…</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2">
            {/* Left: A4 Report Page Preview */}
            <div className="md:col-span-7 flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  Report Page Preview (A4 Portrait)
                </span>
                {imageSrc && (
                  <button
                    type="button"
                    onClick={() => setShowGuides((v) => !v)}
                    className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border transition-colors ${
                      showGuides
                        ? 'bg-primary/10 text-primary border-primary/30'
                        : 'bg-gray-50 text-gray-500 border-gray-200'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                    Center Guides
                  </button>
                )}
              </div>

              {!imageSrc ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(true);
                  }}
                  onDragLeave={() => setIsDraggingOver(false)}
                  onDrop={handleDrop}
                  className={`w-full max-w-[360px] aspect-[990/1464] rounded-xl border-2 border-dashed flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all ${
                    isDraggingOver
                      ? 'border-primary bg-primary/5'
                      : 'border-gray-300 hover:border-primary/60 bg-gray-50/70 dark:bg-muted/20'
                  }`}
                >
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-gray-800 dark:text-foreground">
                    Click to upload or drag &amp; drop
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    PNG, JPG, JPEG or WEBP (up to 15 MB)
                  </p>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(true);
                  }}
                  onDragLeave={() => setIsDraggingOver(false)}
                  onDrop={handleDrop}
                  className={`relative w-full max-w-[360px] bg-white rounded-lg shadow-md border p-3 transition-all ${
                    isDraggingOver ? 'border-primary ring-2 ring-primary/30' : 'border-gray-200'
                  }`}
                >
                  {/* Simulated report running header bar */}
                  <div className="h-2 border-b border-blue-900/40 mb-1.5 flex items-center justify-between">
                    <span className="text-[7px] font-bold text-blue-900/60 tracking-wide">
                      EDGE2 REPORT HEADER
                    </span>
                  </div>

                  {/* WYSIWYG A4 printable frame canvas */}
                  <div className="relative w-full aspect-[990/1464] bg-white border border-dashed border-gray-200 overflow-hidden">
                    <canvas
                      ref={canvasRef}
                      width={EXPORT_WIDTH}
                      height={EXPORT_HEIGHT}
                      className="w-full h-full block"
                    />
                    {showGuides && (
                      <div className="pointer-events-none absolute inset-0">
                        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-blue-500/35 border-l border-dashed border-blue-500/50" />
                        <div className="absolute top-1/2 left-0 right-0 h-px bg-blue-500/35 border-t border-dashed border-blue-500/50" />
                      </div>
                    )}
                  </div>

                  {/* Simulated report running footer bar */}
                  <div className="h-2 border-t border-blue-900/40 mt-1.5 flex items-center justify-end">
                    <span className="text-[7px] font-semibold text-gray-400">
                      Centered Site Layout Page
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Upload, Scale & Rotate Controls */}
            <div className="md:col-span-5 flex flex-col justify-between space-y-5">
              <div className="space-y-5">
                {/* File actions */}
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Image File
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1"
                    >
                      <Upload className="w-4 h-4 mr-2" />
                      {imageSrc ? 'Change Image' : 'Choose Image'}
                    </Button>
                    {imageSrc && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleClearImage}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                      >
                        <Trash2 className="w-4 h-4 mr-1.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>

                {/* Scale Controls */}
                <div className="space-y-2.5 p-3.5 rounded-xl bg-gray-50 dark:bg-muted/30 border border-gray-200/80 dark:border-border">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-gray-700 dark:text-foreground">
                      Scale
                    </Label>
                    <span className="text-xs font-mono font-bold text-primary">{scale}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      disabled={!imageSrc || scale <= 25}
                      onClick={() => adjustScale(-10)}
                      title="Scale Down 10%"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </Button>
                    <input
                      type="range"
                      min={25}
                      max={250}
                      step={1}
                      value={scale}
                      disabled={!imageSrc}
                      onChange={(e) => {
                        setScale(Number(e.target.value));
                        setIsDirty(true);
                      }}
                      className="w-full accent-primary cursor-pointer disabled:opacity-50"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      disabled={!imageSrc || scale >= 250}
                      onClick={() => adjustScale(10)}
                      title="Scale Up 10%"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  <div className="flex justify-between text-[10px] text-gray-400">
                    <span>25%</span>
                    <span>100% (Fit)</span>
                    <span>250%</span>
                  </div>
                </div>

                {/* Rotation Controls */}
                <div className="space-y-2.5 p-3.5 rounded-xl bg-gray-50 dark:bg-muted/30 border border-gray-200/80 dark:border-border">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-gray-700 dark:text-foreground">
                      Rotation
                    </Label>
                    <span className="text-xs font-mono font-bold text-primary">{rotation}°</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!imageSrc}
                      onClick={() => adjustRotation(-90)}
                      className="h-8 text-xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5 mr-1" />
                      -90°
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!imageSrc}
                      onClick={() => adjustRotation(90)}
                      className="h-8 text-xs"
                    >
                      <RotateCw className="w-3.5 h-3.5 mr-1" />
                      +90°
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!imageSrc}
                      onClick={() => adjustRotation(180)}
                      className="h-8 text-xs"
                    >
                      180°
                    </Button>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={rotation}
                    disabled={!imageSrc}
                    onChange={(e) => {
                      setRotation(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="w-full accent-primary cursor-pointer disabled:opacity-50"
                  />
                  <div className="flex justify-between text-[10px] text-gray-400">
                    <span>-180°</span>
                    <span>0°</span>
                    <span>+180°</span>
                  </div>
                </div>

                {imageSrc && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResetTransform}
                    className="w-full text-xs text-gray-600 hover:text-gray-900"
                  >
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                    Reset Scale &amp; Rotation
                  </Button>
                )}
              </div>

              {/* Footer Save / Cancel */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || (!imageSrc && !hasExistingSaved)}
                  className="bg-primary hover:bg-primary-dark text-white"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      Save Site Layout
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default SiteLayoutUploadModal;
