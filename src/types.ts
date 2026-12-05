export type UserRole =
  | 'Administrator'
  | 'Infrastructure Manager'
  | 'Infrastructure Inspector'
  | 'Civil Engineer'
  | 'Maintenance Engineer';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  region: string;
  department: string;
  active: boolean;
  createdAt?: string;
}

export type AssetType = 'Bridge' | 'Road' | 'Building' | 'Tunnel' | 'Dam';

export interface AssetImageEntry {
  id: string;
  url: string;
  fileName: string;
  uploadedAt: string;
  uploadedBy: string;
  inspectionId?: string;
  defectCategory?: DefectCategory;
  severity?: SeverityLevel;
  qualityPassed?: boolean;
  isDemo?: boolean;
}

export interface InfrastructureAsset {
  id: string;
  code: string;
  name: string;
  type: AssetType;
  location: string;
  region: string;
  latitude: number;
  longitude: number;
  material: string;
  criticalityScore: number; // 0.0 - 1.0 (C in Priority formula)
  constructedYear: number;
  description: string;
  createdAt: string;
  images?: AssetImageEntry[];
  isDemo: boolean;
}

export type InspectionStatus =
  | 'Scheduled'
  | 'In Progress'
  | 'Completed'
  | 'Reviewed and Approved';

export type DefectCategory = 'D00' | 'D10' | 'D20' | 'D40' | 'NONE';

export const DEFECT_TAXONOMY: Record<
  DefectCategory,
  { code: DefectCategory; label: string; fullName: string; description: string }
> = {
  D00: {
    code: 'D00',
    label: 'D00 – Longitudinal Crack',
    fullName: 'Longitudinal Crack',
    description: 'Linear crack running parallel to the traffic flow or primary structural axis.',
  },
  D10: {
    code: 'D10',
    label: 'D10 – Transverse Crack',
    fullName: 'Transverse Crack',
    description: 'Linear crack oriented perpendicular to the span or pavement centerline.',
  },
  D20: {
    code: 'D20',
    label: 'D20 – Alligator Crack',
    fullName: 'Alligator Crack',
    description: 'Interconnected fatigue cracking forming polygonal mesh patterns under repeated load.',
  },
  D40: {
    code: 'D40',
    label: 'D40 – Pothole',
    fullName: 'Pothole',
    description: 'Bowl-shaped localized surface cavity exposing weakened base or sub-base layers.',
  },
  NONE: {
    code: 'NONE',
    label: 'No Visible Damage',
    fullName: 'No Visible Damage',
    description: 'No structural cracks, spalling, or surface potholes detected in inspected frame.',
  },
};

export type SeverityLevel =
  | 'Critical'
  | 'Severe'
  | 'Moderate'
  | 'Minor'
  | 'No Visible Damage';

export type PriorityBand =
  | 'Urgent Engineering Review'
  | 'High Priority'
  | 'Medium Priority'
  | 'Low Priority'
  | 'Routine Monitoring';

export type MaintenanceStatus =
  | 'Pending Assignment'
  | 'Scheduled'
  | 'In Repair'
  | 'Completed';

export interface ImageQualityValidation {
  format: string;
  formatValid: boolean;
  width: number;
  height: number;
  resolutionValid: boolean;
  fileSizeKB: number;
  sizeValid: boolean;
  laplacianVariance: number;
  blurValid: boolean;
  meanBrightness: number;
  brightnessValid: boolean;
  passed: boolean;
}

export const QUALITY_THRESHOLDS = {
  allowedFormats: ['JPG', 'JPEG', 'PNG'],
  minWidth: 640,
  minHeight: 480,
  minSizeKB: 10,
  maxSizeKB: 15360, // 15 MB
  minLaplacianVariance: 80,
  minBrightness: 40,
  maxBrightness: 220,
} as const;

export interface BoundingBox {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
  category: DefectCategory;
  label: string;
  confidence: number; // 0..1
}

export interface DefectMeasurement {
  calibrated: boolean;
  mmPerPixel: number | null;
  crackLengthPx: number;
  meanWidthPx: number;
  maxWidthPx: number;
  defectAreaPx2: number;
  crackLengthMm: number | null;
  meanWidthMm: number | null;
  maxWidthMm: number | null;
  defectAreaMm2: number | null;
  crackDensityIndex: number; // percentage of ROI occupied by defect pixels
}

export interface PriorityResult {
  severityIndexS: number; // 0..1
  annualGrowthG: number; // 0..1
  assetCriticalityC: number; // 0..1
  priorityScore: number; // (0.5 * S) + (0.3 * G) + (0.2 * C)
  band: PriorityBand;
  autoEscalatedCritical: boolean;
}

export interface EngineerReview {
  action: 'Pending' | 'Approved' | 'Severity Overridden' | 'Re-inspection Requested';
  reviewerName: string;
  reviewedAt: string;
  originalSeverity?: SeverityLevel;
  overriddenSeverity?: SeverityLevel;
  comments: string;
}

export interface MaintenanceRecord {
  status: MaintenanceStatus;
  assignedEngineer: string;
  updatedAt: string;
  repairNotes: string;
}

export interface InspectionRecord {
  id: string;
  assetId: string;
  scheduledDate: string;
  completedDate?: string;
  inspectorId: string;
  inspectorName: string;
  status: InspectionStatus;
  fieldObservations: string;
  imageUrl?: string;
  imageFileName?: string;
  imageQuality?: ImageQualityValidation;
  analysisMode: 'Demonstration Mode' | 'Trained Model Endpoint';
  modelStackLabel?: string;
  defectCategory?: DefectCategory;
  confidence?: number;
  boundingBoxes?: BoundingBox[];
  measurements?: DefectMeasurement;
  severity?: SeverityLevel;
  priority?: PriorityResult;
  engineerReview?: EngineerReview;
  maintenance?: MaintenanceRecord;
  isDemo: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  details: string;
}

export type NavSection =
  | 'dashboard'
  | 'assets'
  | 'analysis'
  | 'map'
  | 'reports'
  | 'admin';

export type AssetsSubTab = 'assets' | 'inspections' | 'maintenance';

export interface RolePermissions {
  allowedSections: NavSection[];
  allowedAssetTabs: AssetsSubTab[];
  canManageUsers: boolean;
  canViewAuditLogs: boolean;
  canRegisterAssets: boolean;
  canScheduleInspections: boolean;
  canUploadAndAnalyze: boolean;
  canEditFieldObservations: boolean;
  canApproveOrOverride: boolean;
  canUpdateMaintenance: boolean;
  canExportReports: boolean;
}

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  Administrator: {
    allowedSections: ['dashboard', 'assets', 'analysis', 'map', 'reports', 'admin'],
    allowedAssetTabs: ['assets', 'inspections', 'maintenance'],
    canManageUsers: true,
    canViewAuditLogs: true,
    canRegisterAssets: true,
    canScheduleInspections: true,
    canUploadAndAnalyze: true,
    canEditFieldObservations: true,
    canApproveOrOverride: true,
    canUpdateMaintenance: true,
    canExportReports: true,
  },
  'Infrastructure Manager': {
    allowedSections: ['dashboard', 'assets', 'map', 'reports'],
    allowedAssetTabs: ['assets', 'inspections'],
    canManageUsers: false,
    canViewAuditLogs: false,
    canRegisterAssets: true,
    canScheduleInspections: true,
    canUploadAndAnalyze: false,
    canEditFieldObservations: false,
    canApproveOrOverride: false,
    canUpdateMaintenance: false,
    canExportReports: true,
  },
  'Infrastructure Inspector': {
    allowedSections: ['dashboard', 'assets', 'analysis', 'reports'],
    allowedAssetTabs: ['inspections'],
    canManageUsers: false,
    canViewAuditLogs: false,
    canRegisterAssets: false,
    canScheduleInspections: false,
    canUploadAndAnalyze: true,
    canEditFieldObservations: true,
    canApproveOrOverride: false,
    canUpdateMaintenance: false,
    canExportReports: false,
  },
  'Civil Engineer': {
    allowedSections: ['dashboard', 'analysis', 'map', 'reports'],
    allowedAssetTabs: [],
    canManageUsers: false,
    canViewAuditLogs: false,
    canRegisterAssets: false,
    canScheduleInspections: false,
    canUploadAndAnalyze: false,
    canEditFieldObservations: false,
    canApproveOrOverride: true,
    canUpdateMaintenance: false,
    canExportReports: true,
  },
  'Maintenance Engineer': {
    allowedSections: ['dashboard', 'assets', 'map', 'reports'],
    allowedAssetTabs: ['maintenance'],
    canManageUsers: false,
    canViewAuditLogs: false,
    canRegisterAssets: false,
    canScheduleInspections: false,
    canUploadAndAnalyze: false,
    canEditFieldObservations: false,
    canApproveOrOverride: false,
    canUpdateMaintenance: true,
    canExportReports: true,
  },
};

/**
 * Presentation severity assessment thresholds (calibrated mm):
 * - Below 0.3 mm: Minor
 * - 0.3 mm to below 1.0 mm: Moderate
 * - 1.0 mm to 3.0 mm: Severe
 * - Above 3.0 mm: Critical
 * - No defect: No Visible Damage
 */
export function assessSeverityFromMm(
  defectCategory: DefectCategory,
  maxWidthMm: number | null
): SeverityLevel {
  if (defectCategory === 'NONE' || maxWidthMm === null) {
    return defectCategory === 'NONE' ? 'No Visible Damage' : 'Moderate';
  }
  if (maxWidthMm > 3.0) return 'Critical';
  if (maxWidthMm >= 1.0) return 'Severe';
  if (maxWidthMm >= 0.3) return 'Moderate';
  return 'Minor';
}

export function severityToNormalizedIndex(severity: SeverityLevel): number {
  switch (severity) {
    case 'Critical':
      return 1.0;
    case 'Severe':
      return 0.78;
    case 'Moderate':
      return 0.52;
    case 'Minor':
      return 0.25;
    case 'No Visible Damage':
      return 0.0;
  }
}

/**
 * Exact project priority formula:
 * Priority Score = (0.5 * S) + (0.3 * G) + (0.2 * C)
 * Critical defects are automatically escalated to Urgent Engineering Review.
 */
export function calculateMaintenancePriority(
  severity: SeverityLevel,
  annualGrowthG: number,
  assetCriticalityC: number
): PriorityResult {
  const S = severityToNormalizedIndex(severity);
  const G = Math.max(0, Math.min(1, Number(annualGrowthG.toFixed(2))));
  const C = Math.max(0, Math.min(1, Number(assetCriticalityC.toFixed(2))));

  const rawScore = 0.5 * S + 0.3 * G + 0.2 * C;
  const priorityScore = Number(rawScore.toFixed(2));

  let band: PriorityBand;
  let autoEscalatedCritical = false;

  if (severity === 'Critical') {
    band = 'Urgent Engineering Review';
    autoEscalatedCritical = priorityScore < 0.8;
  } else if (priorityScore >= 0.8) {
    band = 'Urgent Engineering Review';
  } else if (priorityScore >= 0.55) {
    band = 'High Priority';
  } else if (priorityScore >= 0.35) {
    band = 'Medium Priority';
  } else if (priorityScore >= 0.2) {
    band = 'Low Priority';
  } else {
    band = 'Routine Monitoring';
  }

  return {
    severityIndexS: S,
    annualGrowthG: G,
    assetCriticalityC: C,
    priorityScore,
    band,
    autoEscalatedCritical,
  };
}

export function getSeverityTextColor(severity?: SeverityLevel): string {
  switch (severity) {
    case 'Critical':
      return 'text-red-700';
    case 'Severe':
      return 'text-red-600';
    case 'Moderate':
      return 'text-amber-700';
    case 'Minor':
      return 'text-yellow-700';
    case 'No Visible Damage':
      return 'text-emerald-700';
    default:
      return 'text-slate-600';
  }
}

export function getSeverityMarkerColor(severity?: SeverityLevel): string {
  switch (severity) {
    case 'Critical':
    case 'Severe':
      return '#DC2626'; // Red
    case 'Moderate':
      return '#EA580C'; // Orange
    case 'Minor':
      return '#CA8A04'; // Yellow
    case 'No Visible Damage':
      return '#16A34A'; // Green
    default:
      return '#475569';
  }
}
