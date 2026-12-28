import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  Camera,
  Crosshair,
  ChevronUp,
  ChevronDown,
  Plus,
} from 'lucide-react';

// Matches the 420 x 280 pt photo slot ratio in server/report_generator.py (2x crisp canvas)
const PHOTO_EXPORT_WIDTH = 840;
const PHOTO_EXPORT_HEIGHT = 560;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB per file

const loadImageElement = (src) =>
  new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });

const drawTransformedPhoto = (targetCanvas, img, currentScale, currentRotation) => {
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

  const rotW = img.naturalWidth * absCos + img.naturalHeight * absSin;
  const rotH = img.naturalWidth * absSin + img.naturalHeight * absCos;

  const fitScale = Math.min(cw / rotW, ch / rotH);
  const finalScale = fitScale * (currentScale / 100);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate(rad);
  ctx.scale(finalScale, finalScale);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
};

const normalizeIncomingPhotos = (rawList) => {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item, idx) => {
      if (typeof item === 'string' && item.trim()) {
        return {
          id: `saved-${idx}-${Date.now()}`,
          sourceImage: item.trim(),
          previewImage: item.trim(),
          caption: '',
          scale: 100,
          rotation: 0,
          modifiedTransform: false,
        };
      }
      if (item && typeof item === 'object') {
        const src = item.image || item.dataUrl || item.url || item.src || '';
        if (!src) return null;
        return {
          id: item.id || `saved-${idx}-${Date.now()}`,
          sourceImage: src,
          previewImage: src,
          caption: item.caption || item.description || item.details || '',
          scale: 100,
          rotation: 0,
          modifiedTransform: false,
        };
      }
      return null;
    })
    .filter(Boolean);
};

const SitePhotosUploadModal = ({ open, onOpenChange, job, initialPhotos = null, onSaved }) => {
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const imageCacheRef = useRef(new Map());

  const [loadingExisting, setLoadingExisting] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [showGuides, setShowGuides] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const selectedIndex = photos.findIndex((p) => p.id === selectedId);
  const selectedPhoto = selectedIndex >= 0 ? photos[selectedIndex] : null;

  // Load existing photos when modal opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    imageCacheRef.current.clear();

    const loadExisting = async () => {
      // Job creation mode (no DB id yet) or explicit initialPhotos passed
      if (!job?.id) {
        const normalized = normalizeIncomingPhotos(initialPhotos || job?.site_photos || []);
        setPhotos(normalized);
        setSelectedId(normalized[0]?.id || null);
        return;
      }

      if (Array.isArray(job.site_photos)) {
        const normalized = normalizeIncomingPhotos(job.site_photos);
        setPhotos(normalized);
        setSelectedId(normalized[0]?.id || null);
        return;
      }

      if (job.site_photos_count === 0) {
        setPhotos([]);
        setSelectedId(null);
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
          const normalized = normalizeIncomingPhotos(data?.site_photos || []);
          setPhotos(normalized);
          setSelectedId(normalized[0]?.id || null);
        }
      } catch (err) {
        console.error('Failed to load existing site photos:', err);
        if (!cancelled) {
          setPhotos([]);
          setSelectedId(null);
        }
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    };

    loadExisting();
    return () => {
      cancelled = true;
    };
  }, [open, job?.id, job?.site_photos, job?.site_photos_count, initialPhotos]);

  // Render the active photo onto the live preview canvas
  const renderActiveCanvas = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedPhoto?.sourceImage) return;

    let img = imageCacheRef.current.get(selectedPhoto.sourceImage);
    if (!img) {
      try {
        img = await loadImageElement(selectedPhoto.sourceImage);
        imageCacheRef.current.set(selectedPhoto.sourceImage, img);
      } catch {
        return;
      }
    }
    drawTransformedPhoto(canvas, img, selectedPhoto.scale, selectedPhoto.rotation);
  }, [selectedPhoto?.sourceImage, selectedPhoto?.scale, selectedPhoto?.rotation]);

  useEffect(() => {
    renderActiveCanvas();
  }, [renderActiveCanvas]);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const validFiles = [];
    for (const file of files) {
      if (!file.type || !file.type.startsWith('image/')) {
        toast({
          title: 'Unsupported File Skipped',
          description: `"${file.name}" is not a supported image file.`,
          variant: 'destructive',
        });
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        toast({
          title: 'File Too Large Skipped',
          description: `"${file.name}" exceeds 15 MB.`,
          variant: 'destructive',
        });
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    const newEntries = await Promise.all(
      validFiles.map(
        (file, idx) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => {
              const dataUrl = e.target?.result;
              if (typeof dataUrl === 'string') {
                resolve({
                  id: `photo-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
                  sourceImage: dataUrl,
                  previewImage: dataUrl,
                  caption: '',
                  scale: 100,
                  rotation: 0,
                  modifiedTransform: true,
                });
              } else {
                resolve(null);
              }
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    );

    const added = newEntries.filter(Boolean);
    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added]);
      setSelectedId(added[0].id);
    }
  };

  const handleFileInputChange = (e) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    handleFiles(e.dataTransfer.files);
  };

  const updateSelectedPhoto = (updater) => {
    if (!selectedId) return;
    setPhotos((prev) =>
      prev.map((p) => (p.id === selectedId ? { ...p, ...updater(p) } : p))
    );
  };

  const normalizeAngle = (deg) => {
    let a = (((deg + 180) % 360) + 360) % 360 - 180;
    if (a === -180 && deg > 0) a = 180;
    return a;
  };

  const adjustScale = (delta) => {
    updateSelectedPhoto((p) => ({
      scale: Math.min(250, Math.max(25, p.scale + delta)),
      modifiedTransform: true,
    }));
  };

  const adjustRotation = (delta) => {
    updateSelectedPhoto((p) => ({
      rotation: normalizeAngle(p.rotation + delta),
      modifiedTransform: true,
    }));
  };

  const handleResetTransform = () => {
    updateSelectedPhoto(() => ({
      scale: 100,
      rotation: 0,
      modifiedTransform: true,
    }));
  };

  const handleDeletePhoto = (idToDelete) => {
    setPhotos((prev) => {
      const idx = prev.findIndex((p) => p.id === idToDelete);
      const next = prev.filter((p) => p.id !== idToDelete);
      if (selectedId === idToDelete) {
        const nextSelected = next[Math.min(idx, next.length - 1)] || null;
        setSelectedId(nextSelected?.id || null);
      }
      return next;
    });
  };

  const handleMovePhoto = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= photos.length) return;
    setPhotos((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const renderPhotoToBase64 = async (photo) => {
    if (!photo.modifiedTransform && photo.scale === 100 && photo.rotation === 0) {
      return photo.sourceImage;
    }
    let img = imageCacheRef.current.get(photo.sourceImage);
    if (!img) {
      img = await loadImageElement(photo.sourceImage);
      imageCacheRef.current.set(photo.sourceImage, img);
    }
    const offscreen = document.createElement('canvas');
    offscreen.width = PHOTO_EXPORT_WIDTH;
    offscreen.height = PHOTO_EXPORT_HEIGHT;
    drawTransformedPhoto(offscreen, img, photo.scale, photo.rotation);
    return offscreen.toDataURL('image/jpeg', 0.88);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const exportedPhotos = [];
      for (const p of photos) {
        const base64Img = await renderPhotoToBase64(p);
        exportedPhotos.push({
          id: p.id,
          image: base64Img,
          caption: (p.caption || '').trim(),
        });
      }

      if (job?.id) {
        const { data, error } = await apiClient
          .from('jobs')
          .update({ site_photos: exportedPhotos })
          .eq('id', job.id);
        if (error) throw error;

        toast({
          title: 'Site Photos Saved',
          description:
            exportedPhotos.length > 0
              ? `Saved ${exportedPhotos.length} site photo${exportedPhotos.length === 1 ? '' : 's'} for ${job.job_code || `Job #${job.id}`}.`
              : `Cleared site photos for ${job.job_code || `Job #${job.id}`}.`,
        });

        if (onSaved) onSaved(exportedPhotos, data);
      } else {
        toast({
          title: 'Site Photos Ready',
          description: `${exportedPhotos.length} site photo${exportedPhotos.length === 1 ? '' : 's'} staged. Click "Save Job Details" to store with the new job.`,
        });
        if (onSaved) onSaved(exportedPhotos, null);
      }

      onOpenChange(false);
    } catch (err) {
      console.error('Error saving site photos:', err);
      toast({
        title: 'Save Failed',
        description: err.message || 'Could not save site photos.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1040px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Camera className="w-5 h-5 text-primary" />
            Upload Site Photos (Annexure IV)
            {job?.job_code && (
              <span className="ml-1 font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 dark:bg-muted dark:text-foreground">
                {job.job_code}
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Upload sample/core and site photographs, scale or rotate each image, and enter custom
            details below each photo. In the PDF report, exactly 2 photos are centered per page under
            Annexure IV.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileInputChange}
          className="hidden"
        />

        {loadingExisting ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading existing site photos…</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
            {/* Left: Uploaded Photos List & Add Button */}
            <div className="lg:col-span-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  Uploaded Photos ({photos.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 px-2.5 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Photos
                </Button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={handleDrop}
                className={`rounded-xl border p-2 space-y-2 max-h-[470px] overflow-y-auto transition-all ${
                  isDraggingOver
                    ? 'border-primary bg-primary/5 border-dashed'
                    : 'border-gray-200 bg-gray-50/60 dark:bg-muted/20'
                }`}
              >
                {photos.length === 0 ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="py-12 px-4 text-center cursor-pointer flex flex-col items-center justify-center"
                  >
                    <div className="w-11 h-11 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold text-gray-800 dark:text-foreground">
                      Click or drag &amp; drop photos here
                    </p>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Select multiple PNG / JPG / WEBP images
                    </p>
                  </div>
                ) : (
                  photos.map((photo, idx) => {
                    const isSelected = photo.id === selectedId;
                    const pageNum = Math.floor(idx / 2) + 1;
                    const slotLabel = idx % 2 === 0 ? 'Top' : 'Bottom';
                    return (
                      <div
                        key={photo.id}
                        onClick={() => setSelectedId(photo.id)}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-primary bg-white dark:bg-card ring-2 ring-primary/20 shadow-sm'
                            : 'border-gray-200/80 bg-white/80 dark:bg-card/60 hover:border-gray-300'
                        }`}
                      >
                        <img
                          src={photo.sourceImage}
                          alt={`Image ${idx + 1}`}
                          className="w-14 h-10 object-cover rounded border border-gray-200 shrink-0 bg-white"
                          style={{
                            transform: `rotate(${photo.rotation}deg)`,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-primary">
                              Image {idx + 1}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-gray-100 text-gray-500 font-medium">
                              Pg {pageNum} · {slotLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-600 dark:text-muted-foreground truncate mt-0.5">
                            {photo.caption?.trim() || (
                              <span className="italic text-gray-400">No details entered yet</span>
                            )}
                          </p>
                        </div>
                        <div
                          className="flex flex-col gap-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMovePhoto(idx, -1)}
                            className="p-0.5 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-30"
                            title="Move up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === photos.length - 1}
                            onClick={() => handleMovePhoto(idx, 1)}
                            className="p-0.5 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-30"
                            title="Move down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePhoto(photo.id);
                          }}
                          className="p-1 rounded text-red-500 hover:bg-red-50 shrink-0"
                          title="Remove photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right: Selected Photo WYSIWYG Preview, Scale/Rotate & Custom Caption */}
            <div className="lg:col-span-8 flex flex-col justify-between gap-4">
              {!selectedPhoto ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(true);
                  }}
                  onDragLeave={() => setIsDraggingOver(false)}
                  onDrop={handleDrop}
                  className="flex-1 min-h-[380px] rounded-xl border-2 border-dashed border-gray-300 hover:border-primary/60 bg-gray-50/60 flex flex-col items-center justify-center p-8 text-center cursor-pointer transition-all"
                >
                  <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                    <Upload className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-semibold text-gray-800 dark:text-foreground">
                    Upload Site &amp; Sample Photographs
                  </p>
                  <p className="text-xs text-gray-500 mt-1 max-w-sm">
                    Drop one or more images here, or click to browse. You can scale, rotate, and add
                    custom caption details for each photo.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Editing Image {selectedIndex + 1} (Report Slot Preview)
                    </span>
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
                  </div>

                  {/* Centered Report Slot Preview */}
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-col items-center">
                    <div className="relative w-full max-w-[450px] aspect-[840/560] bg-white border border-dashed border-gray-200 overflow-hidden">
                      <canvas
                        ref={canvasRef}
                        width={PHOTO_EXPORT_WIDTH}
                        height={PHOTO_EXPORT_HEIGHT}
                        className="w-full h-full block"
                      />
                      {showGuides && (
                        <div className="pointer-events-none absolute inset-0">
                          <div className="absolute left-1/2 top-0 bottom-0 w-px border-l border-dashed border-blue-500/50" />
                          <div className="absolute top-1/2 left-0 right-0 h-px border-t border-dashed border-blue-500/50" />
                        </div>
                      )}
                    </div>
                    <p className="mt-2.5 text-xs font-bold text-center text-gray-900 font-serif max-w-[450px] break-words">
                      Image {selectedIndex + 1}
                      {selectedPhoto.caption?.trim() ? `: ${selectedPhoto.caption.trim()}` : ''}
                    </p>
                  </div>

                  {/* Custom Details / Caption Input */}
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="site-photo-caption"
                      className="text-xs font-bold text-gray-700 dark:text-foreground"
                    >
                      Photo Details / Caption (shown centered below image in report)
                    </Label>
                    <Input
                      id="site-photo-caption"
                      type="text"
                      placeholder="e.g. Sample retrieved from BH-01 at a depth of 1.5 m"
                      value={selectedPhoto.caption || ''}
                      onChange={(e) =>
                        updateSelectedPhoto(() => ({ caption: e.target.value }))
                      }
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Scale & Rotation Controls side-by-side */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Scale */}
                    <div className="space-y-2 p-3 rounded-xl bg-gray-50 dark:bg-muted/30 border border-gray-200/80 dark:border-border">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold text-gray-700 dark:text-foreground">
                          Scale
                        </Label>
                        <span className="text-xs font-mono font-bold text-primary">
                          {selectedPhoto.scale}%
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          disabled={selectedPhoto.scale <= 25}
                          onClick={() => adjustScale(-10)}
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </Button>
                        <input
                          type="range"
                          min={25}
                          max={250}
                          step={1}
                          value={selectedPhoto.scale}
                          onChange={(e) =>
                            updateSelectedPhoto(() => ({
                              scale: Number(e.target.value),
                              modifiedTransform: true,
                            }))
                          }
                          className="w-full accent-primary cursor-pointer"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          disabled={selectedPhoto.scale >= 250}
                          onClick={() => adjustScale(10)}
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Rotate */}
                    <div className="space-y-2 p-3 rounded-xl bg-gray-50 dark:bg-muted/30 border border-gray-200/80 dark:border-border">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold text-gray-700 dark:text-foreground">
                          Rotation
                        </Label>
                        <span className="text-xs font-mono font-bold text-primary">
                          {selectedPhoto.rotation}°
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => adjustRotation(-90)}
                          className="h-7 text-[11px] px-1.5"
                        >
                          <RotateCcw className="w-3 h-3 mr-1" />
                          -90°
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => adjustRotation(90)}
                          className="h-7 text-[11px] px-1.5"
                        >
                          <RotateCw className="w-3 h-3 mr-1" />
                          +90°
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => adjustRotation(180)}
                          className="h-7 text-[11px] px-1.5"
                        >
                          180°
                        </Button>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={selectedPhoto.rotation}
                        onChange={(e) =>
                          updateSelectedPhoto(() => ({
                            rotation: Number(e.target.value),
                            modifiedTransform: true,
                          }))
                        }
                        className="w-full accent-primary cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleResetTransform}
                      className="h-7 text-xs text-gray-600 hover:text-gray-900"
                    >
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                      Reset Scale &amp; Rotation
                    </Button>
                  </div>
                </div>
              )}

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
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
                  disabled={isSaving}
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
                      {job?.id ? 'Save Site Photos' : 'Apply Site Photos'}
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

export default SitePhotosUploadModal;
