import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AssetImageEntry,
  AuditLogEntry,
  BoundingBox,
  DefectCategory,
  DefectMeasurement,
  ImageQualityValidation,
  InfrastructureAsset,
  InspectionRecord,
  InspectionStatus,
  MaintenanceStatus,
  PriorityResult,
  SeverityLevel,
  UserAccount,
  UserRole,
  calculateMaintenancePriority,
} from '../types';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_DEMO_ASSETS,
  INITIAL_DEMO_INSPECTIONS,
} from '../data/seedData';
import {
  AuthSession,
  adminCreateUser,
  adminToggleUserActive,
  adminUpdateUserRole,
  clearAuthToken,
  fetchRegisteredUsers,
  setAdminRoleOverride,
} from '../services/authApi';

const STORAGE_KEY = 'infrascan_records_state_v2';

interface PersistedRecordsState {
  assets: InfrastructureAsset[];
  inspections: InspectionRecord[];
  auditLogs: AuditLogEntry[];
}

function formatNowTimestamp(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadInitialRecords(): PersistedRecordsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedRecordsState>;
      if (Array.isArray(parsed.assets) && Array.isArray(parsed.inspections)) {
        return {
          assets: parsed.assets,
          inspections: parsed.inspections,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : INITIAL_AUDIT_LOGS,
        };
      }
    }
  } catch {
    // Fallback cleanly to sample engineering records
  }
  return {
    assets: INITIAL_DEMO_ASSETS,
    inspections: INITIAL_DEMO_INSPECTIONS,
    auditLogs: INITIAL_AUDIT_LOGS,
  };
}

export function useInfraScanStore() {
  const [records, setRecords] = useState<PersistedRecordsState>(loadInitialRecords);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [users, setUsers] = useState<UserAccount[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore quota errors if user uploads huge images
    }
  }, [records]);

  const appendAudit = useCallback(
    (
      actorName: string,
      actorRole: UserRole,
      action: string,
      target: string,
      details: string
    ) => {
      setRecords((prev) => {
        const entry: AuditLogEntry = {
          id: `LOG-${String(prev.auditLogs.length + 1).padStart(3, '0')}`,
          timestamp: formatNowTimestamp(),
          actorName,
          actorRole,
          action,
          target,
          details,
        };
        return {
          ...prev,
          auditLogs: [entry, ...prev.auditLogs].slice(0, 120),
        };
      });
    },
    []
  );

  const refreshUsers = useCallback(async () => {
    try {
      const list = await fetchRegisteredUsers();
      setUsers(list);
    } catch {
      // Keep current list on transient error
    }
  }, []);

  const handleAuthenticated = useCallback(
    (session: AuthSession) => {
      setAuthSession(session);
      appendAudit(
        session.user.name,
        session.user.role,
        'Signed In',
        session.user.email,
        `Authenticated session started (${session.user.role}).`
      );
      refreshUsers();
    },
    [appendAudit, refreshUsers]
  );

  const signOut = useCallback(() => {
    if (authSession) {
      appendAudit(
        authSession.user.name,
        authSession.user.role,
        'Signed Out',
        authSession.user.email,
        'User ended authenticated session.'
      );
    }
    clearAuthToken();
    setAuthSession(null);
    setUsers([]);
  }, [authSession, appendAudit]);

  const trueUser = authSession?.user || null;
  const isTrueAdmin = trueUser?.role === 'Administrator';
  const overrideRole = isTrueAdmin ? authSession?.overrideRole || null : null;
  const overrideUserId = isTrueAdmin ? authSession?.overrideUserId || null : null;
  const isAdminOverrideActive = Boolean(isTrueAdmin && overrideRole);

  // Effective user seen by workspace views (reflects Administrator Override when active)
  const effectiveUser = useMemo<UserAccount | null>(() => {
    if (!trueUser) return null;
    if (!isAdminOverrideActive || !overrideRole) return trueUser;
    const matchedTarget = overrideUserId
      ? users.find((u) => u.id === overrideUserId)
      : undefined;
    if (matchedTarget) {
      return {
        ...matchedTarget,
        role: overrideRole,
      };
    }
    return {
      ...trueUser,
      role: overrideRole,
    };
  }, [trueUser, isAdminOverrideActive, overrideRole, overrideUserId, users]);

  const applyAdminOverride = useCallback(
    async (targetRole: UserRole | null, targetUserId?: string | null) => {
      if (!trueUser || trueUser.role !== 'Administrator') return;
      const updated = await setAdminRoleOverride(targetRole, targetUserId || null);
      setAuthSession(updated);
      const targetUser = targetUserId ? users.find((u) => u.id === targetUserId) : null;
      appendAudit(
        trueUser.name,
        'Administrator',
        updated.overrideRole ? 'Administrator Override Enabled' : 'Administrator Override Exited',
        updated.overrideRole || 'Administrator',
        updated.overrideRole
          ? `Switched workspace preview to ${updated.overrideRole}${
              targetUser ? ` (${targetUser.name})` : ''
            }.`
          : 'Returned to native Administrator view.'
      );
    },
    [trueUser, users, appendAudit]
  );

  const addAsset = useCallback(
    (payload: Omit<InfrastructureAsset, 'id' | 'createdAt' | 'isDemo'>) => {
      const newAsset: InfrastructureAsset = {
        ...payload,
        id: `AST-${String(Date.now()).slice(-4)}`,
        createdAt: todayISO(),
        images: payload.images || [],
        isDemo: false,
      };
      setRecords((prev) => ({
        ...prev,
        assets: [newAsset, ...prev.assets],
      }));
      if (trueUser) {
        appendAudit(
          trueUser.name,
          effectiveUser?.role || trueUser.role,
          'Registered Infrastructure Asset',
          newAsset.code,
          `Added ${newAsset.type}: ${newAsset.name} (${newAsset.location}).`
        );
      }
      return newAsset;
    },
    [trueUser, effectiveUser, appendAudit]
  );

  const attachImageToAsset = useCallback(
    (
      assetId: string,
      payload: {
        url: string;
        fileName: string;
        inspectionId?: string;
        defectCategory?: DefectCategory;
        severity?: SeverityLevel;
        qualityPassed?: boolean;
      }
    ) => {
      const uploaderName = effectiveUser?.name || trueUser?.name || 'Inspector';
      const entry: AssetImageEntry = {
        id: `IMG-${Date.now().toString(36).toUpperCase()}`,
        url: payload.url,
        fileName: payload.fileName,
        uploadedAt: todayISO(),
        uploadedBy: uploaderName,
        inspectionId: payload.inspectionId,
        defectCategory: payload.defectCategory,
        severity: payload.severity,
        qualityPassed: payload.qualityPassed,
        isDemo: false,
      };

      setRecords((prev) => ({
        ...prev,
        assets: prev.assets.map((asset) => {
          if (asset.id !== assetId) return asset;
          const existing = asset.images || [];
          // Avoid duplicating the exact same filename + inspection combo; update it instead
          const idx = existing.findIndex(
            (img) =>
              img.fileName === payload.fileName &&
              img.inspectionId === payload.inspectionId
          );
          const nextImages =
            idx >= 0
              ? existing.map((img, i) => (i === idx ? { ...img, ...entry, id: img.id } : img))
              : [entry, ...existing];
          return {
            ...asset,
            images: nextImages,
          };
        }),
      }));

      if (trueUser) {
        appendAudit(
          trueUser.name,
          effectiveUser?.role || trueUser.role,
          'Added Image to Asset',
          assetId,
          `Attached photograph "${payload.fileName}" to asset ${assetId}.`
        );
      }
    },
    [trueUser, effectiveUser, appendAudit]
  );

  const scheduleInspection = useCallback(
    (payload: {
      assetId: string;
      inspectorId: string;
      scheduledDate: string;
      fieldObservations: string;
    }) => {
      let createdId = '';
      const inspector = users.find((u) => u.id === payload.inspectorId);
      const asset = records.assets.find((a) => a.id === payload.assetId);

      setRecords((prev) => {
        const nextNum = prev.inspections.length + 62;
        createdId = `INSP-2026-${String(nextNum).padStart(3, '0')}`;
        const newInspection: InspectionRecord = {
          id: createdId,
          assetId: payload.assetId,
          scheduledDate: payload.scheduledDate,
          inspectorId: payload.inspectorId,
          inspectorName: inspector?.name || trueUser?.name || 'Assigned Inspector',
          status: 'Scheduled',
          fieldObservations: payload.fieldObservations,
          analysisMode: 'Demonstration Mode',
          isDemo: false,
        };
        return {
          ...prev,
          inspections: [newInspection, ...prev.inspections],
        };
      });

      if (trueUser) {
        appendAudit(
          trueUser.name,
          effectiveUser?.role || trueUser.role,
          'Scheduled Inspection',
          createdId || payload.assetId,
          `Assigned ${inspector?.name || trueUser.name} to ${asset?.name || payload.assetId} on ${payload.scheduledDate}.`
        );
      }
      return createdId;
    },
    [users, records.assets, trueUser, effectiveUser, appendAudit]
  );

  const updateInspectionStatus = useCallback(
    (inspectionId: string, status: InspectionStatus, fieldObservations?: string) => {
      setRecords((prev) => ({
        ...prev,
        inspections: prev.inspections.map((insp) =>
          insp.id === inspectionId
            ? {
                ...insp,
                status,
                completedDate:
                  status === 'Completed' || status === 'Reviewed and Approved'
                    ? insp.completedDate || todayISO()
                    : insp.completedDate,
                fieldObservations:
                  fieldObservations !== undefined ? fieldObservations : insp.fieldObservations,
              }
            : insp
        ),
      }));
      if (trueUser) {
        appendAudit(
          trueUser.name,
          effectiveUser?.role || trueUser.role,
          'Updated Inspection Status',
          inspectionId,
          `Changed status to ${status}.`
        );
      }
    },
    [trueUser, effectiveUser, appendAudit]
  );

  const saveAnalysisToInspection = useCallback(
    (
      inspectionId: string,
      data: {
        imageUrl: string;
        imageFileName: string;
        imageQuality: ImageQualityValidation;
        analysisMode: 'Demonstration Mode' | 'Trained Model Endpoint';
        modelStackLabel: string;
        defectCategory: DefectCategory;
        confidence: number;
        boundingBoxes: BoundingBox[];
        measurements: DefectMeasurement;
        severity: SeverityLevel;
        priority: PriorityResult;
        fieldObservations?: string;
      }
    ) => {
      setRecords((prev) => {
        const targetInsp = prev.inspections.find((i) => i.id === inspectionId);
        const targetAssetId = targetInsp?.assetId;
        const uploaderName = effectiveUser?.name || trueUser?.name || 'Inspector';

        return {
          ...prev,
          inspections: prev.inspections.map((insp) =>
            insp.id === inspectionId
              ? {
                  ...insp,
                  status: 'Completed',
                  completedDate: todayISO(),
                  imageUrl: data.imageUrl,
                  imageFileName: data.imageFileName,
                  imageQuality: data.imageQuality,
                  analysisMode: data.analysisMode,
                  modelStackLabel: data.modelStackLabel,
                  defectCategory: data.defectCategory,
                  confidence: data.confidence,
                  boundingBoxes: data.boundingBoxes,
                  measurements: data.measurements,
                  severity: data.severity,
                  priority: data.priority,
                  fieldObservations:
                    data.fieldObservations !== undefined
                      ? data.fieldObservations
                      : insp.fieldObservations,
                  engineerReview: {
                    action: 'Pending',
                    reviewerName: '',
                    reviewedAt: '',
                    comments: '',
                  },
                  maintenance:
                    data.defectCategory !== 'NONE'
                      ? insp.maintenance || {
                          status: 'Pending Assignment',
                          assignedEngineer: 'Maintenance Team',
                          updatedAt: todayISO(),
                          repairNotes: 'Created from AI Damage Analysis assessment.',
                        }
                      : undefined,
                  isDemo: false,
                }
              : insp
          ),
          assets: targetAssetId
            ? prev.assets.map((asset) => {
                if (asset.id !== targetAssetId) return asset;
                const existing = asset.images || [];
                const idx = existing.findIndex(
                  (img) =>
                    img.fileName === data.imageFileName &&
                    img.inspectionId === inspectionId
                );
                const updatedEntry: AssetImageEntry = {
                  id: idx >= 0 ? existing[idx].id : `IMG-${Date.now().toString(36).toUpperCase()}`,
                  url: data.imageUrl,
                  fileName: data.imageFileName,
                  uploadedAt: todayISO(),
                  uploadedBy: uploaderName,
                  inspectionId,
                  defectCategory: data.defectCategory,
                  severity: data.severity,
                  qualityPassed: data.imageQuality.passed,
                  isDemo: false,
                };
                const nextImages =
                  idx >= 0
                    ? existing.map((img, i) => (i === idx ? updatedEntry : img))
                    : [updatedEntry, ...existing];
                return { ...asset, images: nextImages };
              })
            : prev.assets,
        };
      });

      if (trueUser) {
        appendAudit(
          trueUser.name,
          effectiveUser?.role || trueUser.role,
          'Completed AI Damage Analysis',
          inspectionId,
          `Recorded ${data.defectCategory} (${data.severity}) — Priority ${data.priority.priorityScore.toFixed(2)} (${data.priority.band}).`
        );
      }
    },
    [trueUser, effectiveUser, appendAudit]
  );

  const submitEngineerReview = useCallback(
    (
      inspectionId: string,
      payload: {
        action: 'Approved' | 'Severity Overridden' | 'Re-inspection Requested';
        overriddenSeverity?: SeverityLevel;
        comments: string;
      }
    ) => {
      const reviewerName = effectiveUser?.name || trueUser?.name || 'Civil Engineer';

      setRecords((prev) => ({
        ...prev,
        inspections: prev.inspections.map((insp) => {
          if (insp.id !== inspectionId) return insp;
          const asset = prev.assets.find((a) => a.id === insp.assetId);
          const finalSeverity =
            payload.action === 'Severity Overridden' && payload.overriddenSeverity
              ? payload.overriddenSeverity
              : insp.severity || 'Moderate';

          const recalculatedPriority =
            payload.action === 'Severity Overridden' && payload.overriddenSeverity
              ? calculateMaintenancePriority(
                  finalSeverity,
                  insp.priority?.annualGrowthG ?? 0.4,
                  asset?.criticalityScore ?? 0.75
                )
              : insp.priority;

          const nextStatus: InspectionStatus =
            payload.action === 'Re-inspection Requested'
              ? 'In Progress'
              : 'Reviewed and Approved';

          return {
            ...insp,
            status: nextStatus,
            severity: finalSeverity,
            priority: recalculatedPriority,
            engineerReview: {
              action: payload.action,
              reviewerName,
              reviewedAt: todayISO(),
              originalSeverity: insp.severity,
              overriddenSeverity:
                payload.action === 'Severity Overridden'
                  ? payload.overriddenSeverity
                  : undefined,
              comments: payload.comments,
            },
          };
        }),
      }));

      if (trueUser) {
        appendAudit(
          trueUser.name,
          effectiveUser?.role || trueUser.role,
          `Engineer Review: ${payload.action}`,
          inspectionId,
          payload.comments || `Action recorded by ${reviewerName}.`
        );
      }
    },
    [trueUser, effectiveUser, appendAudit]
  );

  const updateMaintenanceRecord = useCallback(
    (
      inspectionId: string,
      payload: { status: MaintenanceStatus; repairNotes: string }
    ) => {
      const maintainerName = effectiveUser?.name || trueUser?.name || 'Maintenance Engineer';
      setRecords((prev) => ({
        ...prev,
        inspections: prev.inspections.map((insp) =>
          insp.id === inspectionId
            ? {
                ...insp,
                maintenance: {
                  status: payload.status,
                  assignedEngineer: maintainerName,
                  updatedAt: todayISO(),
                  repairNotes: payload.repairNotes,
                },
              }
            : insp
        ),
      }));

      if (trueUser) {
        appendAudit(
          trueUser.name,
          effectiveUser?.role || trueUser.role,
          'Updated Maintenance Case',
          inspectionId,
          `Repair status set to ${payload.status}.`
        );
      }
    },
    [trueUser, effectiveUser, appendAudit]
  );

  const addUser = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      region: string;
      department: string;
    }) => {
      const created = await adminCreateUser(payload);
      setUsers((prev) => [...prev, created]);
      if (trueUser) {
        appendAudit(
          trueUser.name,
          'Administrator',
          'Created User Account',
          created.email,
          `Assigned role ${created.role} (${created.region}).`
        );
      }
      return created;
    },
    [trueUser, appendAudit]
  );

  const updateUserRole = useCallback(
    async (userId: string, role: UserRole) => {
      const updated = await adminUpdateUserRole(userId, role);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      if (trueUser) {
        appendAudit(
          trueUser.name,
          'Administrator',
          'Updated User Role',
          updated.email,
          `Reassigned role to ${role}.`
        );
      }
    },
    [trueUser, appendAudit]
  );

  const toggleUserActive = useCallback(
    async (userId: string) => {
      const updated = await adminToggleUserActive(userId);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      if (trueUser) {
        appendAudit(
          trueUser.name,
          'Administrator',
          updated.active ? 'Activated User' : 'Deactivated User',
          updated.email,
          `Account active status changed to ${updated.active}.`
        );
      }
    },
    [trueUser, appendAudit]
  );

  const resetSampleRecords = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setRecords({
      assets: INITIAL_DEMO_ASSETS,
      inspections: INITIAL_DEMO_INSPECTIONS,
      auditLogs: INITIAL_AUDIT_LOGS,
    });
  }, []);

  return {
    users,
    assets: records.assets,
    inspections: records.inspections,
    auditLogs: records.auditLogs,
    trueUser,
    effectiveUser,
    isTrueAdmin,
    isAdminOverrideActive,
    overrideRole,
    overrideUserId,
    handleAuthenticated,
    signOut,
    applyAdminOverride,
    addAsset,
    attachImageToAsset,
    scheduleInspection,
    updateInspectionStatus,
    saveAnalysisToInspection,
    submitEngineerReview,
    updateMaintenanceRecord,
    addUser,
    updateUserRole,
    toggleUserActive,
    resetSampleRecords,
  };
}
