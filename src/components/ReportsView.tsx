import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileJson, FileText, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import {
  DEFECT_TAXONOMY,
  InfrastructureAsset,
  InspectionRecord,
  ROLE_PERMISSIONS,
  SeverityLevel,
  UserAccount,
  getSeverityTextColor,
} from '../types';
import {
  exportReportAsJSON,
  exportReportAsPDF,
  exportReportsAsCSV,
} from '../services/reportExporter';

interface ReportsViewProps {
  currentUser: UserAccount;
  assets: InfrastructureAsset[];
  inspections: InspectionRecord[];
  initialInspectionId?: string;
  onSubmitEngineerReview: (
    inspectionId: string,
    payload: {
      action: 'Approved' | 'Severity Overridden' | 'Re-inspection Requested';
      overriddenSeverity?: SeverityLevel;
      comments: string;
    }
  ) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  currentUser,
  assets,
  inspections,
  initialInspectionId,
  onSubmitEngineerReview,
}) => {
  const perms = ROLE_PERMISSIONS[currentUser.role];
  const [activeTab, setActiveTab] = useState<'reports' | 'history'>('reports');

  const completedReports = useMemo(
    () =>
      inspections
        .filter((i) => i.defectCategory !== undefined)
        .sort((a, b) =>
          (b.completedDate || b.scheduledDate).localeCompare(a.completedDate || a.scheduledDate)
        ),
    [inspections]
  );

  const [selectedId, setSelectedId] = useState<string>(
    initialInspectionId || completedReports[0]?.id || ''
  );

  useEffect(() => {
    if (initialInspectionId) {
      setSelectedId(initialInspectionId);
      setActiveTab('reports');
    }
  }, [initialInspectionId]);

  const assetsMap = useMemo(() => {
    const map = new Map<string, InfrastructureAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  const selectedReport = useMemo(
    () => completedReports.find((r) => r.id === selectedId) || completedReports[0] || null,
    [completedReports, selectedId]
  );

  // Engineer review inputs inside Reports view
  const [reviewComments, setReviewComments] = useState('');
  const [overrideSeverity, setOverrideSeverity] = useState<SeverityLevel>('Severe');
  const [showOverride, setShowOverride] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  useEffect(() => {
    if (selectedReport) {
      setReviewComments(selectedReport.engineerReview?.comments || '');
      setOverrideSeverity(selectedReport.severity || 'Moderate');
      setShowOverride(false);
    }
  }, [selectedReport]);

  // Historical comparison asset list (assets that have 2+ analyzed inspections)
  const comparableAssets = useMemo(() => {
    return assets.filter(
      (a) => completedReports.filter((r) => r.assetId === a.id).length >= 2
    );
  }, [assets, completedReports]);

  const [compareAssetId, setCompareAssetId] = useState<string>(comparableAssets[0]?.id || '');

  const assetHistory = useMemo(() => {
    return completedReports
      .filter((r) => r.assetId === compareAssetId)
      .sort((a, b) =>
        (a.completedDate || a.scheduledDate).localeCompare(b.completedDate || b.scheduledDate)
      );
  }, [completedReports, compareAssetId]);

  const baselineRecord = assetHistory[0] || null;
  const currentRecord = assetHistory[assetHistory.length - 1] || null;

  const validCalibratedDelta = useMemo(() => {
    if (!baselineRecord?.measurements || !currentRecord?.measurements) return null;
    const m1 = baselineRecord.measurements;
    const m2 = currentRecord.measurements;
    if (
      !m1.calibrated ||
      !m2.calibrated ||
      m1.crackLengthMm === null ||
      m2.crackLengthMm === null ||
      m1.maxWidthMm === null ||
      m2.maxWidthMm === null ||
      m1.meanWidthMm === null ||
      m2.meanWidthMm === null
    ) {
      return null;
    }
    return {
      lengthDiffMm: Number((m2.crackLengthMm - m1.crackLengthMm).toFixed(1)),
      lengthPct:
        m1.crackLengthMm > 0
          ? Number((((m2.crackLengthMm - m1.crackLengthMm) / m1.crackLengthMm) * 100).toFixed(1))
          : 0,
      maxWidthDiffMm: Number((m2.maxWidthMm - m1.maxWidthMm).toFixed(2)),
      maxWidthPct:
        m1.maxWidthMm > 0
          ? Number((((m2.maxWidthMm - m1.maxWidthMm) / m1.maxWidthMm) * 100).toFixed(1))
          : 0,
      meanWidthDiffMm: Number((m2.meanWidthMm - m1.meanWidthMm).toFixed(2)),
    };
  }, [baselineRecord, currentRecord]);

  const handleReviewAction = (
    action: 'Approved' | 'Severity Overridden' | 'Re-inspection Requested'
  ) => {
    if (!selectedReport) return;
    onSubmitEngineerReview(selectedReport.id, {
      action,
      overriddenSeverity: action === 'Severity Overridden' ? overrideSeverity : undefined,
      comments:
        reviewComments.trim() ||
        `Report marked ${action} by ${currentUser.name}.`,
    });
    setShowOverride(false);
    setStatusNotice(`Report ${selectedReport.id} updated: ${action}.`);
    setTimeout(() => setStatusNotice(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Reports & Historical Comparison
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Review inspection reports, approve engineering findings, export PDF/CSV/JSON, and track
            crack progression over time
          </p>
        </div>

        {perms.canExportReports && (
          <button
            onClick={() =>
              exportReportsAsCSV(completedReports, assetsMap, 'infrascan_all_reports.csv')
            }
            className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export All CSV</span>
          </button>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'reports'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Inspection Reports ({completedReports.length})
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'history'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Historical Inspection Comparison ({comparableAssets.length} Assets)
        </button>
      </div>

      {/* TAB 1: INSPECTION REPORTS */}
      {activeTab === 'reports' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Report Selector List */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-700">
              Generated Inspection Reports
            </div>
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {completedReports.map((rep) => {
                const asset = assetsMap.get(rep.assetId);
                const active = selectedReport?.id === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedId(rep.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-num font-semibold">{rep.id}</span>
                      <span
                        className={`font-semibold ${
                          active ? 'text-slate-200' : getSeverityTextColor(rep.severity)
                        }`}
                      >
                        {rep.severity}
                      </span>
                    </div>
                    <div className="text-sm font-medium mt-1 truncate">
                      {asset?.name || rep.assetId}
                    </div>
                    <div
                      className={`text-[11px] mt-1 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {rep.completedDate || rep.scheduledDate} ·{' '}
                      {rep.engineerReview?.action || 'Pending Review'} ·{' '}
                      {rep.isDemo ? 'Demo Sample' : 'Live Entry'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Report Detail Sheet */}
          <div className="xl:col-span-8">
            {selectedReport ? (
              (() => {
                const asset = assetsMap.get(selectedReport.assetId);
                const m = selectedReport.measurements;
                return (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                    {/* Report Title + Export Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                      <div>
                        <div className="text-xs font-mono-num text-slate-500">
                          {selectedReport.id} · {selectedReport.isDemo ? 'Demo Sample' : 'Live Entry'}{' '}
                          · {selectedReport.analysisMode}
                        </div>
                        <h2 className="text-xl font-bold text-slate-900 mt-1">
                          {asset?.name || selectedReport.assetId}
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {asset?.code} · {asset?.type} · {asset?.location}
                        </p>
                      </div>

                      {perms.canExportReports && (
                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <button
                            onClick={() => exportReportAsPDF(selectedReport, asset)}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            onClick={() =>
                              exportReportsAsCSV(
                                [selectedReport],
                                assetsMap,
                                `${selectedReport.id}_report.csv`
                              )
                            }
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>CSV</span>
                          </button>
                          <button
                            onClick={() => exportReportAsJSON(selectedReport, asset)}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileJson className="w-3.5 h-3.5" />
                            <span>JSON</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Metadata + Uploaded Image */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                      <div className="md:col-span-5">
                        {selectedReport.imageUrl ? (
                          <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-950 aspect-[4/3]">
                            <img
                              src={selectedReport.imageUrl}
                              alt={`Inspection photograph for ${asset?.name || selectedReport.id}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="border border-slate-200 rounded-lg bg-slate-50 aspect-[4/3] flex items-center justify-center text-xs text-slate-500 p-4 text-center">
                            No defect photograph required (Healthy / No Visible Damage record)
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-7 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                        <div>
                          <span className="text-slate-500 block">Inspector</span>
                          <span className="font-medium text-slate-900">
                            {selectedReport.inspectorName}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Inspection Date</span>
                          <span className="font-mono-num text-slate-900">
                            {selectedReport.completedDate || selectedReport.scheduledDate}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Detected Defect</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.defectCategory
                              ? DEFECT_TAXONOMY[selectedReport.defectCategory].label
                              : 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Severity Assessment</span>
                          <span
                            className={`font-bold ${getSeverityTextColor(selectedReport.severity)}`}
                          >
                            {selectedReport.severity}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Confidence</span>
                          <span className="font-mono-num text-slate-900">
                            {selectedReport.confidence !== undefined
                              ? `${Math.round(selectedReport.confidence * 100)}%`
                              : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Approval Status</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.engineerReview?.action || 'Pending Review'}
                          </span>
                        </div>
                        <div className="col-span-2 pt-2 border-t border-slate-100">
                          <span className="text-slate-500 block mb-0.5">Field Observations</span>
                          <p className="text-slate-700 leading-relaxed">
                            {selectedReport.fieldObservations || 'None recorded.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Quantitative Measurements & Maintenance Priority */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-slate-200">
                      <div className="space-y-2 text-xs">
                        <h3 className="text-sm font-semibold text-slate-900">
                          AI Measurements ({m?.calibrated ? 'Calibrated mm' : 'Uncalibrated px'})
                        </h3>
                        {m ? (
                          <div className="divide-y divide-slate-100">
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Crack Length</span>
                              <span className="font-mono-num font-medium text-slate-900">
                                {m.calibrated ? `${m.crackLengthMm} mm` : `${m.crackLengthPx} px`}
                              </span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Mean Width</span>
                              <span className="font-mono-num font-medium text-slate-900">
                                {m.calibrated ? `${m.meanWidthMm} mm` : `${m.meanWidthPx} px`}
                              </span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Maximum Width</span>
                              <span className="font-mono-num font-semibold text-slate-900">
                                {m.calibrated ? `${m.maxWidthMm} mm` : `${m.maxWidthPx} px`}
                              </span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Defect Area</span>
                              <span className="font-mono-num font-medium text-slate-900">
                                {m.calibrated ? `${m.defectAreaMm2} mm²` : `${m.defectAreaPx2} px²`}
                              </span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Crack Density Index</span>
                              <span className="font-mono-num font-medium text-slate-900">
                                {m.crackDensityIndex}%
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-slate-500">No measurements stored.</p>
                        )}
                      </div>

                      <div className="space-y-2 text-xs">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Maintenance Priority & Repair Status
                        </h3>
                        {selectedReport.priority ? (
                          <div className="divide-y divide-slate-100">
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Priority Score</span>
                              <span className="font-mono-num font-bold text-slate-900">
                                {selectedReport.priority.priorityScore.toFixed(2)}
                              </span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Priority Classification</span>
                              <span className="font-semibold text-slate-900">
                                {selectedReport.priority.band}
                              </span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Formula (S / G / C)</span>
                              <span className="font-mono-num text-slate-700">
                                {selectedReport.priority.severityIndexS} /{' '}
                                {selectedReport.priority.annualGrowthG} /{' '}
                                {selectedReport.priority.assetCriticalityC}
                              </span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span className="text-slate-500">Repair Status</span>
                              <span className="font-medium text-slate-900">
                                {selectedReport.maintenance?.status || 'Not Required'}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-slate-500">Priority not calculated.</p>
                        )}
                      </div>
                    </div>

                    {/* Engineer Review Comments & Action Bar */}
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Engineer Review & Approval
                        </h3>
                        {selectedReport.engineerReview?.reviewerName && (
                          <span className="text-xs text-slate-500">
                            Reviewed by {selectedReport.engineerReview.reviewerName} on{' '}
                            <span className="font-mono-num">
                              {selectedReport.engineerReview.reviewedAt}
                            </span>
                          </span>
                        )}
                      </div>

                      {perms.canApproveOrOverride ? (
                        <div className="space-y-3">
                          <textarea
                            rows={2}
                            value={reviewComments}
                            onChange={(e) => setReviewComments(e.target.value)}
                            placeholder="Add structural review comments..."
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900"
                          />

                          {showOverride && (
                            <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg flex-wrap">
                              <span className="text-xs font-medium text-slate-700">
                                Override Severity to:
                              </span>
                              <select
                                value={overrideSeverity}
                                onChange={(e) =>
                                  setOverrideSeverity(e.target.value as SeverityLevel)
                                }
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                              >
                                <option value="Critical">Critical</option>
                                <option value="Severe">Severe</option>
                                <option value="Moderate">Moderate</option>
                                <option value="Minor">Minor</option>
                                <option value="No Visible Damage">No Visible Damage</option>
                              </select>
                              <button
                                onClick={() => handleReviewAction('Severity Overridden')}
                                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md cursor-pointer"
                              >
                                Save Override
                              </button>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              onClick={() => handleReviewAction('Approved')}
                              className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg transition-colors cursor-pointer"
                            >
                              Approve Report
                            </button>
                            <button
                              onClick={() => setShowOverride(!showOverride)}
                              className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg transition-colors cursor-pointer"
                            >
                              Override Severity
                            </button>
                            <button
                              onClick={() => handleReviewAction('Re-inspection Requested')}
                              className="px-4 py-2 text-xs font-medium bg-white border border-red-300 hover:bg-red-50 text-red-700 rounded-lg transition-colors cursor-pointer"
                            >
                              Request Re-inspection
                            </button>
                          </div>

                          {statusNotice && (
                            <p className="text-xs font-medium text-emerald-700">{statusNotice}</p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                          {selectedReport.engineerReview?.comments ||
                            'Pending Civil Engineer review comments.'}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                No completed inspection reports available yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: HISTORICAL INSPECTION COMPARISON */}
      {activeTab === 'history' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Multi-Date Structural Progression
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare previous baseline and current inspection records for the same infrastructure
                asset
              </p>
            </div>
            <select
              value={compareAssetId}
              onChange={(e) => setCompareAssetId(e.target.value)}
              className="px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              {comparableAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name} ({a.type})
                </option>
              ))}
            </select>
          </div>

          {baselineRecord && currentRecord && (
            <>
              {/* Valid Matching Measurement Delta Summary */}
              {validCalibratedDelta ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <span className="text-xs text-slate-500">Crack Length Change</span>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span
                        className={`text-2xl font-bold font-mono-num ${
                          validCalibratedDelta.lengthDiffMm > 0
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {validCalibratedDelta.lengthDiffMm >= 0 ? '+' : ''}
                        {validCalibratedDelta.lengthDiffMm} mm
                      </span>
                      <span className="text-xs font-mono-num text-slate-500 flex items-center">
                        {validCalibratedDelta.lengthDiffMm >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5 text-red-600" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        {validCalibratedDelta.lengthPct >= 0 ? '+' : ''}
                        {validCalibratedDelta.lengthPct}%
                      </span>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <span className="text-xs text-slate-500">Maximum Crack Width Change</span>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span
                        className={`text-2xl font-bold font-mono-num ${
                          validCalibratedDelta.maxWidthDiffMm > 0
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {validCalibratedDelta.maxWidthDiffMm >= 0 ? '+' : ''}
                        {validCalibratedDelta.maxWidthDiffMm} mm
                      </span>
                      <span className="text-xs font-mono-num text-slate-500">
                        ({validCalibratedDelta.maxWidthPct >= 0 ? '+' : ''}
                        {validCalibratedDelta.maxWidthPct}%)
                      </span>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <span className="text-xs text-slate-500">Severity Progression</span>
                    <div className="mt-2 text-sm font-semibold text-slate-900">
                      <span className={getSeverityTextColor(baselineRecord.severity)}>
                        {baselineRecord.severity}
                      </span>
                      <span className="mx-2 text-slate-400">→</span>
                      <span className={getSeverityTextColor(currentRecord.severity)}>
                        {currentRecord.severity}
                      </span>
                    </div>
                    <p className="text-xs font-mono-num text-slate-500 mt-1">
                      {baselineRecord.completedDate || baselineRecord.scheduledDate} to{' '}
                      {currentRecord.completedDate || currentRecord.scheduledDate}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-4 py-3 rounded-xl">
                  Millimeter growth deltas are hidden because at least one inspection lacks valid
                  calibrated metric measurements.
                </div>
              )}

              {/* Side-by-side Baseline vs Current Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {[
                  { heading: 'Previous Baseline Inspection', record: baselineRecord },
                  { heading: 'Latest Current Inspection', record: currentRecord },
                ].map(({ heading, record }) => (
                  <div
                    key={record.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs text-slate-500">{heading}</span>
                        <h3 className="text-base font-semibold text-slate-900 font-mono-num">
                          {record.id} · {record.completedDate || record.scheduledDate}
                        </h3>
                      </div>
                      <span className={`text-xs font-bold ${getSeverityTextColor(record.severity)}`}>
                        {record.severity}
                      </span>
                    </div>

                    {record.imageUrl && (
                      <div className="aspect-[4/3] bg-slate-950 rounded-lg overflow-hidden border border-slate-200">
                        <img
                          src={record.imageUrl}
                          alt={heading}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 text-xs">
                      <div className="py-2 flex justify-between">
                        <span className="text-slate-500">Defect Class</span>
                        <span className="font-medium text-slate-900">
                          {record.defectCategory
                            ? DEFECT_TAXONOMY[record.defectCategory].label
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="py-2 flex justify-between">
                        <span className="text-slate-500">Crack Length</span>
                        <span className="font-mono-num font-medium text-slate-900">
                          {record.measurements?.calibrated
                            ? `${record.measurements.crackLengthMm} mm`
                            : `${record.measurements?.crackLengthPx ?? '—'} px`}
                        </span>
                      </div>
                      <div className="py-2 flex justify-between">
                        <span className="text-slate-500">Mean / Max Width</span>
                        <span className="font-mono-num font-medium text-slate-900">
                          {record.measurements?.calibrated
                            ? `${record.measurements.meanWidthMm} mm / ${record.measurements.maxWidthMm} mm`
                            : `${record.measurements?.meanWidthPx ?? '—'} px / ${
                                record.measurements?.maxWidthPx ?? '—'
                              } px`}
                        </span>
                      </div>
                      <div className="py-2 flex justify-between">
                        <span className="text-slate-500">Maintenance Priority</span>
                        <span className="font-mono-num font-medium text-slate-900">
                          {record.priority
                            ? `${record.priority.priorityScore.toFixed(2)} (${record.priority.band})`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
