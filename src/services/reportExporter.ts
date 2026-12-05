import { jsPDF } from 'jspdf';
import { DEFECT_TAXONOMY, InfrastructureAsset, InspectionRecord } from '../types';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportReportAsJSON(
  inspection: InspectionRecord,
  asset?: InfrastructureAsset
): void {
  const payload = {
    schemaVersion: 'infrascan-report-1.0',
    exportedAt: new Date().toISOString(),
    dataOrigin: inspection.isDemo ? 'Demonstration Sample Record' : 'Live Inspection Record',
    analysisMode: inspection.analysisMode,
    asset: asset
      ? {
          id: asset.id,
          code: asset.code,
          name: asset.name,
          type: asset.type,
          location: asset.location,
          region: asset.region,
          coordinates: { latitude: asset.latitude, longitude: asset.longitude },
          material: asset.material,
          criticalityScore: asset.criticalityScore,
        }
      : null,
    inspection: {
      id: inspection.id,
      scheduledDate: inspection.scheduledDate,
      completedDate: inspection.completedDate || null,
      status: inspection.status,
      inspectorName: inspection.inspectorName,
      fieldObservations: inspection.fieldObservations,
      imageFileName: inspection.imageFileName || null,
      imageQuality: inspection.imageQuality || null,
      defectCategory: inspection.defectCategory
        ? DEFECT_TAXONOMY[inspection.defectCategory].label
        : 'Not Analyzed',
      confidence: inspection.confidence ?? null,
      measurements: inspection.measurements || null,
      severity: inspection.severity || null,
      priority: inspection.priority || null,
      engineerReview: inspection.engineerReview || null,
      maintenance: inspection.maintenance || null,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerDownload(blob, `${inspection.id}_report.json`);
}

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportReportsAsCSV(
  inspections: InspectionRecord[],
  assetsMap: Map<string, InfrastructureAsset>,
  filename = 'infrascan_inspection_reports.csv'
): void {
  const headers = [
    'Inspection ID',
    'Record Origin',
    'Asset Code',
    'Asset Name',
    'Asset Type',
    'Location',
    'Scheduled Date',
    'Completed Date',
    'Inspector',
    'Status',
    'Analysis Mode',
    'Defect Category',
    'Confidence',
    'Calibrated',
    'Crack Length',
    'Mean Width',
    'Max Width',
    'Defect Area',
    'Crack Density Index (%)',
    'Severity',
    'Priority Score',
    'Priority Band',
    'Engineer Review Action',
    'Engineer Comments',
    'Maintenance Status',
  ];

  const rows = inspections.map((insp) => {
    const asset = assetsMap.get(insp.assetId);
    const m = insp.measurements;
    const isCal = Boolean(m?.calibrated);
    return [
      insp.id,
      insp.isDemo ? 'Demo Sample' : 'Live Entry',
      asset?.code || '',
      asset?.name || '',
      asset?.type || '',
      asset?.location || '',
      insp.scheduledDate,
      insp.completedDate || '',
      insp.inspectorName,
      insp.status,
      insp.analysisMode,
      insp.defectCategory ? DEFECT_TAXONOMY[insp.defectCategory].label : 'Not Analyzed',
      insp.confidence !== undefined ? `${Math.round(insp.confidence * 100)}%` : '',
      m ? (isCal ? `Yes (${m.mmPerPixel} mm/px)` : 'No (Pixel Mode)') : '',
      m ? (isCal ? `${m.crackLengthMm} mm` : `${m.crackLengthPx} px`) : '',
      m ? (isCal ? `${m.meanWidthMm} mm` : `${m.meanWidthPx} px`) : '',
      m ? (isCal ? `${m.maxWidthMm} mm` : `${m.maxWidthPx} px`) : '',
      m ? (isCal ? `${m.defectAreaMm2} mm2` : `${m.defectAreaPx2} px2`) : '',
      m ? m.crackDensityIndex : '',
      insp.severity || '',
      insp.priority ? insp.priority.priorityScore : '',
      insp.priority ? insp.priority.band : '',
      insp.engineerReview?.action || 'Pending',
      insp.engineerReview?.comments || '',
      insp.maintenance?.status || '',
    ]
      .map(csvEscape)
      .join(',');
  });

  const csvContent = [headers.map(csvEscape).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

export function exportReportAsPDF(
  inspection: InspectionRecord,
  asset?: InfrastructureAsset
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const margin = 16;
  let y = 18;

  // Header band
  doc.setFillColor(15, 23, 42); // Navy #0F172A
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('InfraScan — Structural Inspection Report', margin, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `AI-Powered Crack & Damage Assessment for Civil Infrastructure  |  Report ID: ${inspection.id}`,
    margin,
    21
  );

  y = 38;
  doc.setTextColor(15, 23, 42);

  // Origin notice
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Record Type: ${inspection.isDemo ? 'Demonstration Sample' : 'Live Entry'}  |  Analysis Mode: ${inspection.analysisMode}  |  Generated: ${new Date().toLocaleDateString()}`,
    margin,
    y
  );
  y += 8;

  const sectionHeading = (title: string) => {
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, 210 - margin, y);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
  };

  const kvRow = (label: string, value: string, xOffset = margin) => {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, xOffset, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value || '—', xOffset + 42, y);
    y += 5.5;
  };

  // 1. Asset Information
  sectionHeading('1. Infrastructure Asset Information');
  kvRow('Asset Name', asset?.name || inspection.assetId);
  kvRow('Asset Code / Type', `${asset?.code || 'N/A'} (${asset?.type || 'N/A'})`);
  kvRow('Location', asset?.location || 'N/A');
  kvRow(
    'GPS Coordinates',
    asset ? `${asset.latitude.toFixed(4)}° N, ${asset.longitude.toFixed(4)}° E` : 'N/A'
  );
  kvRow('Material', asset?.material || 'N/A');
  y += 2;

  // 2. Inspection Details
  sectionHeading('2. Inspection & Field Information');
  kvRow('Inspection ID', inspection.id);
  kvRow('Inspection Status', inspection.status);
  kvRow('Scheduled / Completed', `${inspection.scheduledDate} / ${inspection.completedDate || 'Pending'}`);
  kvRow('Assigned Inspector', inspection.inspectorName);
  const obsLines = doc.splitTextToSize(
    `Field Observations: ${inspection.fieldObservations || 'None recorded.'}`,
    178
  );
  doc.text(obsLines, margin, y);
  y += obsLines.length * 5 + 3;

  // 3. AI Defect Assessment & Measurements
  sectionHeading('3. Defect Detection, Measurements & Severity');
  kvRow(
    'Detected Defect',
    inspection.defectCategory ? DEFECT_TAXONOMY[inspection.defectCategory].label : 'Not Analyzed'
  );
  kvRow(
    'Confidence Score',
    inspection.confidence !== undefined ? `${Math.round(inspection.confidence * 100)}%` : 'N/A'
  );
  kvRow('Severity Level', inspection.severity || 'Pending Assessment');

  if (inspection.measurements) {
    const m = inspection.measurements;
    if (m.calibrated) {
      kvRow('Calibration', `Calibrated (${m.mmPerPixel} mm/pixel)`);
      kvRow('Crack Length', `${m.crackLengthMm} mm (${m.crackLengthPx} px)`);
      kvRow('Mean / Max Width', `${m.meanWidthMm} mm / ${m.maxWidthMm} mm`);
      kvRow('Defect Area', `${m.defectAreaMm2} mm²`);
    } else {
      kvRow('Calibration', 'Uncalibrated — Pixel Measurements Only');
      kvRow('Crack Length', `${m.crackLengthPx} px`);
      kvRow('Mean / Max Width', `${m.meanWidthPx} px / ${m.maxWidthPx} px`);
      kvRow('Defect Area', `${m.defectAreaPx2} px²`);
    }
    kvRow('Crack Density Index', `${m.crackDensityIndex}%`);
  }
  y += 2;

  // 4. Maintenance Priority
  sectionHeading('4. Maintenance Priority Assessment');
  if (inspection.priority) {
    const p = inspection.priority;
    kvRow(
      'Formula Breakdown',
      `0.5×S(${p.severityIndexS}) + 0.3×G(${p.annualGrowthG}) + 0.2×C(${p.assetCriticalityC})`
    );
    kvRow('Priority Score', p.priorityScore.toFixed(2));
    kvRow(
      'Priority Classification',
      `${p.band}${p.autoEscalatedCritical ? ' (Auto-Escalated: Critical Defect)' : ''}`
    );
  } else {
    kvRow('Priority', 'Pending defect analysis');
  }
  y += 2;

  // 5. Engineer Review & Maintenance
  sectionHeading('5. Engineering Review & Maintenance Sign-Off');
  kvRow('Approval Status', inspection.engineerReview?.action || 'Pending Review');
  kvRow('Reviewing Engineer', inspection.engineerReview?.reviewerName || 'Unassigned');
  kvRow('Review Date', inspection.engineerReview?.reviewedAt || '—');
  const commentLines = doc.splitTextToSize(
    `Engineer Comments: ${inspection.engineerReview?.comments || 'No comments entered.'}`,
    178
  );
  doc.text(commentLines, margin, y);
  y += commentLines.length * 5 + 3;

  if (inspection.maintenance) {
    kvRow('Maintenance Status', inspection.maintenance.status);
    kvRow('Maintenance Engineer', inspection.maintenance.assignedEngineer);
    const noteLines = doc.splitTextToSize(
      `Repair Notes: ${inspection.maintenance.repairNotes || 'None.'}`,
      178
    );
    doc.text(noteLines, margin, y);
  }

  doc.save(`${inspection.id}_InfraScan_Report.pdf`);
}
