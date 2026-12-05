import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Play,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Info,
  Save,
  ShieldAlert,
  ImagePlus,
} from 'lucide-react';
import {
  DEFECT_TAXONOMY,
  DefectCategory,
  ImageQualityValidation,
  InfrastructureAsset,
  InspectionRecord,
  QUALITY_THRESHOLDS,
  ROLE_PERMISSIONS,
  SeverityLevel,
  UserAccount,
  getSeverityTextColor,
} from '../types';
import { SAMPLE_IMAGES } from '../data/seedData';
import {
  AnalysisOutput,
  PreprocessingMode,
  createCompressedAssetImage,
  renderPreprocessedPreview,
  runModularCrackAnalysis,
  validateImageQuality,
} from '../services/imageAnalysisEngine';

interface AIAnalysisViewProps {
  currentUser: UserAccount;
  assets: InfrastructureAsset[];
  inspections: InspectionRecord[];
  initialAssetId?: string;
  initialInspectionId?: string;
  onAttachImageToAsset: (
    assetId: string,
    payload: {
      url: string;
      fileName: string;
      inspectionId?: string;
      defectCategory?: DefectCategory;
      severity?: SeverityLevel;
      qualityPassed?: boolean;
    }
  ) => void;
  onSaveAnalysis: (
    inspectionId: string,
    payload: {
      imageUrl: string;
      imageFileName: string;
      imageQuality: ImageQualityValidation;
      analysisMode: 'Demonstration Mode' | 'Trained Model Endpoint';
      modelStackLabel: string;
      defectCategory: AnalysisOutput['defectCategory'];
      confidence: number;
      boundingBoxes: AnalysisOutput['boundingBoxes'];
      measurements: AnalysisOutput['measurements'];
      severity: SeverityLevel;
      priority: AnalysisOutput['priority'];
      fieldObservations?: string;
    }
  ) => void;
  onSubmitEngineerReview: (
    inspectionId: string,
    payload: {
      action: 'Approved' | 'Severity Overridden' | 'Re-inspection Requested';
      overriddenSeverity?: SeverityLevel;
      comments: string;
    }
  ) => void;
}

const SAMPLE_PRESETS = [
  {
    label: 'Bridge Deck (D00)',
    fileName: 'bridge_deck_longitudinal_demo.jpg',
    url: SAMPLE_IMAGES.bridgeCrack,
    sizeKB: 438,
    suggestedMmPerPx: 0.15,
  },
  {
    label: 'Highway Fatigue (D20)',
    fileName: 'road_alligator_fatigue_demo.jpg',
    url: SAMPLE_IMAGES.alligatorCrack,
    sizeKB: 520,
    suggestedMmPerPx: 0.18,
  },
  {
    label: 'Asphalt Pothole (D40)',
    fileName: 'road_pothole_cavity_demo.jpg',
    url: SAMPLE_IMAGES.potholeDamage,
    sizeKB: 486,
    suggestedMmPerPx: 0.22,
  },
  {
    label: 'Tunnel Lining (D10)',
    fileName: 'tunnel_transverse_lining_demo.jpg',
    url: SAMPLE_IMAGES.tunnelCrack,
    sizeKB: 442,
    suggestedMmPerPx: 0.12,
  },
];

const PREPROCESSING_OPTIONS: { id: PreprocessingMode; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'clahe', label: 'CLAHE' },
  { id: 'gaussian', label: 'Gaussian' },
  { id: 'bilateral', label: 'Bilateral' },
  { id: 'tiling', label: 'Image Tiling' },
  { id: 'normalized', label: 'Normalized' },
];

export const AIAnalysisView: React.FC<AIAnalysisViewProps> = ({
  currentUser,
  assets,
  inspections,
  initialAssetId,
  initialInspectionId,
  onAttachImageToAsset,
  onSaveAnalysis,
  onSubmitEngineerReview,
}) => {
  const perms = ROLE_PERMISSIONS[currentUser.role];
  const isEngineerReviewOnly = !perms.canUploadAndAnalyze && perms.canApproveOrOverride;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedAssetId, setSelectedAssetId] = useState<string>(
    initialAssetId || assets[0]?.id || ''
  );

  const assetInspections = useMemo(
    () => inspections.filter((i) => i.assetId === selectedAssetId),
    [inspections, selectedAssetId]
  );

  const [selectedInspectionId, setSelectedInspectionId] = useState<string>(
    initialInspectionId || assetInspections[0]?.id || ''
  );

  useEffect(() => {
    if (initialAssetId) setSelectedAssetId(initialAssetId);
  }, [initialAssetId]);

  useEffect(() => {
    if (initialInspectionId) {
      setSelectedInspectionId(initialInspectionId);
    } else if (
      assetInspections.length > 0 &&
      !assetInspections.some((i) => i.id === selectedInspectionId)
    ) {
      setSelectedInspectionId(assetInspections[0].id);
    }
  }, [assetInspections, initialInspectionId, selectedInspectionId]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId),
    [assets, selectedAssetId]
  );
  const selectedInspection = useMemo(
    () => inspections.find((i) => i.id === selectedInspectionId),
    [inspections, selectedInspectionId]
  );

  // Image upload & quality state
  const [imageSrc, setImageSrc] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [quality, setQuality] = useState<ImageQualityValidation | null>(null);
  const [validating, setValidating] = useState(false);
  const [assetAttachNotice, setAssetAttachNotice] = useState('');

  // Preprocessing preview
  const [preprocessMode, setPreprocessMode] = useState<PreprocessingMode>('original');
  const [preprocessedUrl, setPreprocessedUrl] = useState<string>('');

  // Calibration & growth parameters
  const [isCalibrated, setIsCalibrated] = useState<boolean>(true);
  const [mmPerPixel, setMmPerPixel] = useState<string>('0.15');
  const [annualGrowthG, setAnnualGrowthG] = useState<string>('0.45');
  const [fieldObs, setFieldObs] = useState<string>('');

  // AI Result state
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisOutput | null>(null);
  const [resultView, setResultView] = useState<
    'original' | 'detection' | 'segmentation' | 'gradcam'
  >('detection');
  const [savedNotice, setSavedNotice] = useState('');

  // Engineer Review state
  const [overrideMode, setOverrideMode] = useState(false);
  const [overrideSeverity, setOverrideSeverity] = useState<SeverityLevel>('Severe');
  const [engineerComment, setEngineerComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');

  useEffect(() => {
    if (selectedInspection) {
      setFieldObs(selectedInspection.fieldObservations || '');
    }
  }, [selectedInspection]);

  // For Civil Engineers reviewing an existing submitted inspection, auto-load its submitted photo
  useEffect(() => {
    if (
      isEngineerReviewOnly &&
      selectedInspection?.imageUrl &&
      selectedInspection.imageUrl !== imageSrc
    ) {
      loadAndValidateImage(
        selectedInspection.imageUrl,
        selectedInspection.imageFileName || `${selectedInspection.id}.jpg`,
        selectedInspection.imageQuality?.fileSizeKB || 420,
        selectedInspection.measurements?.mmPerPixel || 0.15,
        false
      );
    }
  }, [isEngineerReviewOnly, selectedInspection]);

  // Update preprocessed preview when mode or source image changes
  useEffect(() => {
    let active = true;
    if (!imageSrc) {
      setPreprocessedUrl('');
      return;
    }
    renderPreprocessedPreview(imageSrc, preprocessMode)
      .then((url) => {
        if (active) setPreprocessedUrl(url);
      })
      .catch(() => {
        if (active) setPreprocessedUrl(imageSrc);
      });
    return () => {
      active = false;
    };
  }, [imageSrc, preprocessMode]);

  const loadAndValidateImage = async (
    src: string,
    name: string,
    sizeKB: number,
    suggestedScale?: number,
    attachToSelectedAsset = true
  ) => {
    setPreprocessMode('original');
    setResult(null);
    setSavedNotice('');
    setReviewNotice('');
    setAssetAttachNotice('');
    if (suggestedScale) setMmPerPixel(String(suggestedScale));

    setValidating(true);
    try {
      const q = await validateImageQuality(src, name, sizeKB);
      const storableUrl = await createCompressedAssetImage(src);
      setImageSrc(storableUrl);
      setFileName(name);
      setQuality(q);

      if (attachToSelectedAsset && selectedAssetId) {
        onAttachImageToAsset(selectedAssetId, {
          url: storableUrl,
          fileName: name,
          inspectionId: selectedInspectionId || undefined,
          qualityPassed: q.passed,
        });
        setAssetAttachNotice(
          `Image "${name}" added to ${selectedAsset?.name || selectedAssetId} in Assets.`
        );
      }
    } finally {
      setValidating(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        loadAndValidateImage(dataUrl, file.name, file.size / 1024, undefined, true);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleStartAnalysis = async () => {
    if (!imageSrc) return;
    setAnalyzing(true);
    setSavedNotice('');
    try {
      const scaleNum = isCalibrated ? parseFloat(mmPerPixel) || null : null;
      const growthNum = Math.max(0, Math.min(1, parseFloat(annualGrowthG) || 0.4));
      const critC = selectedAsset?.criticalityScore ?? 0.75;

      const output = await runModularCrackAnalysis({
        imageSrc,
        fileName,
        calibrated: isCalibrated && scaleNum !== null && scaleNum > 0,
        mmPerPixel: scaleNum,
        assetCriticalityC: critC,
        annualGrowthG: growthNum,
      });

      setResult(output);
      setResultView('detection');
      setOverrideSeverity(output.severity);

      // Update attached asset image with detected defect & severity immediately
      if (selectedAssetId && quality) {
        onAttachImageToAsset(selectedAssetId, {
          url: imageSrc,
          fileName,
          inspectionId: selectedInspectionId || undefined,
          defectCategory: output.defectCategory,
          severity: output.severity,
          qualityPassed: quality.passed,
        });
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveToInspection = () => {
    if (!result || !selectedInspectionId || !quality) return;
    onSaveAnalysis(selectedInspectionId, {
      imageUrl: imageSrc,
      imageFileName: fileName,
      imageQuality: quality,
      analysisMode: result.mode,
      modelStackLabel: result.modelStackLabel,
      defectCategory: result.defectCategory,
      confidence: result.confidence,
      boundingBoxes: result.boundingBoxes,
      measurements: result.measurements,
      severity: result.severity,
      priority: result.priority,
      fieldObservations: fieldObs,
    });
    setSavedNotice(
      `Analysis findings saved to inspection ${selectedInspectionId} and linked to ${
        selectedAsset?.name || 'asset'
      }.`
    );
    setTimeout(() => setSavedNotice(''), 4000);
  };

  const handleEngineerDecision = (
    action: 'Approved' | 'Severity Overridden' | 'Re-inspection Requested'
  ) => {
    if (!selectedInspectionId) return;
    if (result && quality) {
      onSaveAnalysis(selectedInspectionId, {
        imageUrl: imageSrc,
        imageFileName: fileName,
        imageQuality: quality,
        analysisMode: result.mode,
        modelStackLabel: result.modelStackLabel,
        defectCategory: result.defectCategory,
        confidence: result.confidence,
        boundingBoxes: result.boundingBoxes,
        measurements: result.measurements,
        severity: result.severity,
        priority: result.priority,
        fieldObservations: fieldObs,
      });
    }
    onSubmitEngineerReview(selectedInspectionId, {
      action,
      overriddenSeverity: action === 'Severity Overridden' ? overrideSeverity : undefined,
      comments:
        engineerComment.trim() ||
        (action === 'Approved'
          ? 'Findings verified against visual segmentation and measurement thresholds.'
          : action === 'Severity Overridden'
          ? `Severity updated to ${overrideSeverity} after structural review.`
          : 'Re-inspection requested for calibrated follow-up capture.'),
    });
    setOverrideMode(false);
    setReviewNotice(`Engineer action "${action}" saved for ${selectedInspectionId}.`);
    setTimeout(() => setReviewNotice(''), 4000);
  };

  const activeVisualUrl = useMemo(() => {
    if (!result) return preprocessedUrl || imageSrc;
    switch (resultView) {
      case 'original':
        return imageSrc;
      case 'detection':
        return result.detectionCanvasUrl;
      case 'segmentation':
        return result.segmentationCanvasUrl;
      case 'gradcam':
        return result.gradCamCanvasUrl;
    }
  }, [result, resultView, preprocessedUrl, imageSrc]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {isEngineerReviewOnly ? 'AI Damage Review & Sign-Off' : 'AI Damage Analysis'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {isEngineerReviewOnly
              ? 'Inspect submitted structural imagery, verify crack detection, segmentation, Grad-CAM attribution, and approve or override severity'
              : 'Upload structural photographs directly to an asset, validate image quality, run crack detection & segmentation, and calculate priority'}
          </p>
        </div>
      </div>

      {/* Transparent Demonstration Mode Banner */}
      <div className="bg-slate-900 text-slate-100 rounded-xl px-5 py-3.5 flex items-start gap-3">
        <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <strong className="text-white font-semibold">
            Demonstration Mode (Trained Model Weights Not Connected):
          </strong>{' '}
          Image quality checks (Laplacian blur variance, brightness, resolution) and OpenCV-style
          preprocessing filters execute live in your browser. Defect bounding boxes, pixel
          segmentation masks, and Grad-CAM heatmaps run via a modular heuristic CV demonstration
          adapter ready for drop-in FastAPI + ResNet-18 / YOLOv8 / U-Net model integration.
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-5 space-y-5">
          {/* Step 1: Asset & Inspection Selection */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              1. Select Asset & Inspection
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Infrastructure Asset
                </label>
                <select
                  value={selectedAssetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name} ({a.type}) · {(a.images || []).length} photos
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Inspection Record
                </label>
                <select
                  value={selectedInspectionId}
                  onChange={(e) => setSelectedInspectionId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  {assetInspections.map((insp) => (
                    <option key={insp.id} value={insp.id}>
                      {insp.id} · {insp.scheduledDate} · {insp.status}
                    </option>
                  ))}
                  {assetInspections.length === 0 && (
                    <option value="">No inspections scheduled for this asset</option>
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* Step 2: Upload Image (Inspector & Admin) OR Load Submitted Image (Civil Engineer) */}
          {perms.canUploadAndAnalyze ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  2. Upload Photograph to Asset
                </h2>
                <span className="text-xs text-slate-500">JPG, JPEG, PNG</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                onChange={handleFileUpload}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full border border-dashed border-slate-300 hover:border-slate-900 hover:bg-slate-50 rounded-xl p-6 text-center transition-colors cursor-pointer"
              >
                <Upload className="w-6 h-6 text-slate-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-900">
                  {fileName ? `Uploaded: ${fileName}` : 'Click to upload structural photograph'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Uploaded photos are automatically added to the selected asset&apos;s photo library
                </p>
              </button>

              {assetAttachNotice && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3 py-2 rounded-lg flex items-start gap-2">
                  <ImagePlus className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{assetAttachNotice}</span>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-slate-600 mb-2">
                  Or load a sample field photograph (also attaches to selected asset):
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLE_PRESETS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() =>
                        loadAndValidateImage(
                          sample.url,
                          sample.fileName,
                          sample.sizeKB,
                          sample.suggestedMmPerPx,
                          true
                        )
                      }
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                        imageSrc === sample.url
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">
                2. Submitted Inspection Photograph
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                As a <strong>Civil Engineer</strong>, you review photographs uploaded by field
                inspectors. Select any asset and inspection above to inspect its image, run visual
                overlay verification (Detection, Segmentation, Grad-CAM), and record your approval
                or severity override.
              </p>
              {selectedInspection?.imageUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    loadAndValidateImage(
                      selectedInspection.imageUrl!,
                      selectedInspection.imageFileName || `${selectedInspection.id}.jpg`,
                      selectedInspection.imageQuality?.fileSizeKB || 420,
                      selectedInspection.measurements?.mmPerPixel || 0.15,
                      false
                    )
                  }
                  className="px-3.5 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg transition-colors cursor-pointer"
                >
                  Reload Submitted Photo ({selectedInspection.imageFileName || selectedInspection.id})
                </button>
              ) : (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  This inspection does not have an uploaded photograph yet. Select another
                  completed inspection above.
                </p>
              )}
            </div>
          )}

          {/* Step 3: Image Quality Validation Results */}
          {quality && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  3. Image Quality Validation
                </h2>
                <span
                  className={`text-xs font-semibold flex items-center gap-1 ${
                    quality.passed ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {quality.passed ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Passed All Checks
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Quality Warning
                    </>
                  )}
                </span>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Format (JPG/JPEG/PNG)</span>
                  <span
                    className={`font-mono-num font-medium ${
                      quality.formatValid ? 'text-slate-900' : 'text-red-700'
                    }`}
                  >
                    {quality.format} · {quality.formatValid ? 'Valid' : 'Unsupported'}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">
                    Resolution (≥ {QUALITY_THRESHOLDS.minWidth}×{QUALITY_THRESHOLDS.minHeight})
                  </span>
                  <span
                    className={`font-mono-num font-medium ${
                      quality.resolutionValid ? 'text-slate-900' : 'text-red-700'
                    }`}
                  >
                    {quality.width}×{quality.height} px · {quality.resolutionValid ? 'Pass' : 'Low'}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">File Size (≤ 15 MB)</span>
                  <span
                    className={`font-mono-num font-medium ${
                      quality.sizeValid ? 'text-slate-900' : 'text-red-700'
                    }`}
                  >
                    {quality.fileSizeKB} KB · {quality.sizeValid ? 'Pass' : 'Invalid'}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">
                    Sharpness (Laplacian Var ≥ {QUALITY_THRESHOLDS.minLaplacianVariance})
                  </span>
                  <span
                    className={`font-mono-num font-medium ${
                      quality.blurValid ? 'text-slate-900' : 'text-amber-700'
                    }`}
                  >
                    {quality.laplacianVariance} · {quality.blurValid ? 'Sharp' : 'Blurry'}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">
                    Mean Brightness ({QUALITY_THRESHOLDS.minBrightness}–
                    {QUALITY_THRESHOLDS.maxBrightness})
                  </span>
                  <span
                    className={`font-mono-num font-medium ${
                      quality.brightnessValid ? 'text-slate-900' : 'text-amber-700'
                    }`}
                  >
                    {quality.meanBrightness} · {quality.brightnessValid ? 'Balanced' : 'Poor Light'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Calibration & Run Analysis */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                4. Calibration & Priority Parameters
              </h2>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isCalibrated}
                onChange={(e) => setIsCalibrated(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>
                <strong className="text-slate-900">Camera Calibration Available</strong> — Uncheck
                to output pixel measurements only and flag result as Uncalibrated.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Scale (mm / pixel)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="5"
                  disabled={!isCalibrated}
                  value={mmPerPixel}
                  onChange={(e) => setMmPerPixel(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Annual Growth G (0–1)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={annualGrowthG}
                  onChange={(e) => setAnnualGrowthG(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {perms.canUploadAndAnalyze && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Field Observations
                </label>
                <input
                  type="text"
                  value={fieldObs}
                  onChange={(e) => setFieldObs(e.target.value)}
                  placeholder="Surface moisture, traffic lane, or span notes..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleStartAnalysis}
              disabled={!imageSrc || analyzing || validating}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <Play className="w-4 h-4" />
              <span>
                {analyzing
                  ? 'Running AI & Pixel Analysis...'
                  : validating
                  ? 'Validating Image Quality...'
                  : isEngineerReviewOnly
                  ? 'Run Visual Verification Overlays'
                  : 'Start AI Damage Analysis'}
              </span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Visual Stage + Measurements + Priority + Engineer Review */}
        <div className="xl:col-span-7 space-y-5">
          {/* Image & Visualization Viewport */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {result ? 'AI Inspection Visualization' : 'Image & Preprocessing Preview'}
                </h2>
                <p className="text-xs text-slate-500">
                  {result
                    ? result.modelStackLabel
                    : 'Inspect OpenCV preprocessing filters before running analysis'}
                </p>
              </div>

              {result ? (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                  {(
                    [
                      { id: 'original', label: 'Original' },
                      { id: 'detection', label: 'Detection' },
                      { id: 'segmentation', label: 'Segmentation' },
                      { id: 'gradcam', label: 'Grad-CAM' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setResultView(tab.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        resultView === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : (
                imageSrc && (
                  <div className="inline-flex items-center gap-1 flex-wrap">
                    {PREPROCESSING_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setPreprocessMode(opt.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                          preprocessMode === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>

            <div className="bg-slate-950 aspect-[4/3] w-full flex items-center justify-center relative overflow-hidden">
              {activeVisualUrl ? (
                <img
                  src={activeVisualUrl}
                  alt="Infrastructure inspection visual analysis"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center px-6 py-12 max-w-md">
                  <p className="text-sm font-medium text-slate-200">
                    No inspection photograph loaded
                  </p>
                  <p className="text-xs text-slate-400 mt-1.5">
                    {perms.canUploadAndAnalyze
                      ? 'Upload a JPG/PNG structural photograph or pick a sample on the left — it will be attached to the selected asset automatically.'
                      : 'Select an inspection with an uploaded photograph on the left to review AI visual overlays.'}
                  </p>
                </div>
              )}

              {result && resultView === 'gradcam' && (
                <div className="absolute bottom-3 left-3 right-3 bg-slate-900/85 text-slate-100 text-[11px] px-3 py-2 rounded-lg">
                  Grad-CAM Explainable AI Preview (Demonstration Mode): Highlights high-contrast
                  crack pixel gradients. Connect trained ResNet-18/U-Net checkpoint for true feature
                  map back-propagation.
                </div>
              )}
            </div>
          </div>

          {/* Measurements & Severity Assessment + Priority Calculator */}
          {result && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Defect Measurements & Severity
                      </h3>
                      <p className="text-xs text-slate-500">
                        {result.measurements.calibrated
                          ? `Calibrated (${result.measurements.mmPerPixel} mm/px)`
                          : 'Uncalibrated — Pixel Measurements Only'}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-bold ${getSeverityTextColor(result.severity)}`}
                    >
                      {result.severity}
                    </span>
                  </div>

                  {!result.measurements.calibrated && (
                    <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-2 rounded-lg">
                      Image is uncalibrated. Showing pixel dimensions only; enable calibration
                      (mm/px) for standard millimeter severity grading.
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-500">Defect Type</span>
                      <span className="font-semibold text-slate-900">
                        {DEFECT_TAXONOMY[result.defectCategory].label}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-500">Confidence Score</span>
                      <span className="font-mono-num font-medium text-slate-900">
                        {(result.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-500">Crack Length</span>
                      <span className="font-mono-num font-medium text-slate-900">
                        {result.measurements.calibrated
                          ? `${result.measurements.crackLengthMm} mm`
                          : `${result.measurements.crackLengthPx} px (uncalibrated)`}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-500">Mean Crack Width</span>
                      <span className="font-mono-num font-medium text-slate-900">
                        {result.measurements.calibrated
                          ? `${result.measurements.meanWidthMm} mm`
                          : `${result.measurements.meanWidthPx} px (uncalibrated)`}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-500">Maximum Crack Width</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {result.measurements.calibrated
                          ? `${result.measurements.maxWidthMm} mm`
                          : `${result.measurements.maxWidthPx} px (uncalibrated)`}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-500">Defect Area</span>
                      <span className="font-mono-num font-medium text-slate-900">
                        {result.measurements.calibrated
                          ? `${result.measurements.defectAreaMm2} mm²`
                          : `${result.measurements.defectAreaPx2} px² (uncalibrated)`}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-500">Crack Density Index</span>
                      <span className="font-mono-num font-medium text-slate-900">
                        {result.measurements.crackDensityIndex}%
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 pt-1">
                    Thresholds: &lt;0.3 mm Minor · 0.3–&lt;1.0 mm Moderate · 1.0–3.0 mm Severe ·
                    &gt;3.0 mm Critical
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Maintenance Priority Assessment
                    </h3>
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-500">Weighted Priority Score</span>
                        <span className="text-2xl font-bold font-mono-num text-slate-900">
                          {result.priority.priorityScore.toFixed(2)}
                        </span>
                      </div>
                      <p
                        className={`text-sm font-semibold mt-1 ${
                          result.priority.band === 'Urgent Engineering Review'
                            ? 'text-red-700'
                            : result.priority.band === 'High Priority'
                            ? 'text-amber-700'
                            : 'text-slate-800'
                        }`}
                      >
                        {result.priority.band}
                      </p>
                      {result.severity === 'Critical' && (
                        <p className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          Critical defects are automatically escalated to Urgent Engineering Review.
                        </p>
                      )}
                    </div>

                    <div className="text-xs space-y-1.5">
                      <p className="font-mono-num text-slate-700 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
                        Score = (0.5 × S) + (0.3 × G) + (0.2 × C)
                      </p>
                      <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                        <div className="p-2 border border-slate-200 rounded-lg">
                          <span className="block text-[11px] text-slate-500">Severity (S)</span>
                          <span className="font-mono-num font-semibold text-slate-900">
                            {result.priority.severityIndexS.toFixed(2)}
                          </span>
                        </div>
                        <div className="p-2 border border-slate-200 rounded-lg">
                          <span className="block text-[11px] text-slate-500">Growth (G)</span>
                          <span className="font-mono-num font-semibold text-slate-900">
                            {result.priority.annualGrowthG.toFixed(2)}
                          </span>
                        </div>
                        <div className="p-2 border border-slate-200 rounded-lg">
                          <span className="block text-[11px] text-slate-500">Criticality (C)</span>
                          <span className="font-mono-num font-semibold text-slate-900">
                            {result.priority.assetCriticalityC.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {perms.canUploadAndAnalyze && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <button
                        type="button"
                        onClick={handleSaveToInspection}
                        disabled={!selectedInspectionId}
                        className="w-full py-2 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Findings to {selectedInspectionId || 'Inspection'}</span>
                      </button>
                      {savedNotice && (
                        <p className="text-xs text-emerald-700 font-medium">{savedNotice}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Civil Engineer Review Section — strictly rendered only for Civil Engineer & Administrator */}
              {perms.canApproveOrOverride && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Civil Engineer Review & Sign-Off
                    </h3>
                    <p className="text-xs text-slate-500">
                      Approve AI findings, override severity classification, or request field
                      re-inspection.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <textarea
                      rows={2}
                      value={engineerComment}
                      onChange={(e) => setEngineerComment(e.target.value)}
                      placeholder="Enter structural engineering assessment comments and repair recommendation..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900"
                    />

                    {overrideMode && (
                      <div className="flex flex-wrap items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <label className="text-xs font-medium text-slate-700">
                          New Severity Level:
                        </label>
                        <select
                          value={overrideSeverity}
                          onChange={(e) => setOverrideSeverity(e.target.value as SeverityLevel)}
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="Critical">Critical</option>
                          <option value="Severe">Severe</option>
                          <option value="Moderate">Moderate</option>
                          <option value="Minor">Minor</option>
                          <option value="No Visible Damage">No Visible Damage</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleEngineerDecision('Severity Overridden')}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md cursor-pointer"
                        >
                          Confirm Override
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleEngineerDecision('Approved')}
                        className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg transition-colors cursor-pointer"
                      >
                        Approve Findings
                      </button>
                      <button
                        type="button"
                        onClick={() => setOverrideMode(!overrideMode)}
                        className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg transition-colors cursor-pointer"
                      >
                        Override Severity
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEngineerDecision('Re-inspection Requested')}
                        className="px-4 py-2 text-xs font-medium bg-white border border-red-300 hover:bg-red-50 text-red-700 rounded-lg transition-colors cursor-pointer"
                      >
                        Request Re-inspection
                      </button>
                    </div>

                    {reviewNotice && (
                      <p className="text-xs font-medium text-emerald-700">{reviewNotice}</p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
