import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Calendar, Wrench, Eye, X, Check, Image as ImageIcon, Upload } from 'lucide-react';
import {
  AssetType,
  AssetsSubTab,
  DEFECT_TAXONOMY,
  InfrastructureAsset,
  InspectionRecord,
  InspectionStatus,
  MaintenanceStatus,
  NavSection,
  ROLE_PERMISSIONS,
  UserAccount,
  getSeverityTextColor,
} from '../types';
import { createCompressedAssetImage } from '../services/imageAnalysisEngine';

interface AssetsInspectionsViewProps {
  currentUser: UserAccount;
  users: UserAccount[];
  assets: InfrastructureAsset[];
  inspections: InspectionRecord[];
  onAddAsset: (payload: Omit<InfrastructureAsset, 'id' | 'createdAt' | 'isDemo'>) => void;
  onAttachImageToAsset: (
    assetId: string,
    payload: {
      url: string;
      fileName: string;
      qualityPassed?: boolean;
    }
  ) => void;
  onScheduleInspection: (payload: {
    assetId: string;
    inspectorId: string;
    scheduledDate: string;
    fieldObservations: string;
  }) => void;
  onUpdateInspectionStatus: (
    inspectionId: string,
    status: InspectionStatus,
    fieldObservations?: string
  ) => void;
  onUpdateMaintenance: (
    inspectionId: string,
    payload: { status: MaintenanceStatus; repairNotes: string }
  ) => void;
  onNavigate: (section: NavSection, context?: { inspectionId?: string; assetId?: string }) => void;
}

const ASSET_TYPES: AssetType[] = ['Bridge', 'Road', 'Building', 'Tunnel', 'Dam'];
const STATUS_FILTERS: ('All' | InspectionStatus)[] = [
  'All',
  'Scheduled',
  'In Progress',
  'Completed',
  'Reviewed and Approved',
];

export const AssetsInspectionsView: React.FC<AssetsInspectionsViewProps> = ({
  currentUser,
  users,
  assets,
  inspections,
  onAddAsset,
  onAttachImageToAsset,
  onScheduleInspection,
  onUpdateInspectionStatus,
  onUpdateMaintenance,
  onNavigate,
}) => {
  const perms = ROLE_PERMISSIONS[currentUser.role];
  const allowedTabs = perms.allowedAssetTabs;
  const assetPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<AssetsSubTab>(allowedTabs[0] || 'assets');

  // Keep activeTab strictly within the current role's allowed tabs (important on Admin Override)
  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  const [typeFilter, setTypeFilter] = useState<'All' | AssetType>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | InspectionStatus>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Asset Details Drawer
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const selectedAsset = useMemo(
    () => (selectedAssetId ? assets.find((a) => a.id === selectedAssetId) || null : null),
    [assets, selectedAssetId]
  );

  // Add Asset Modal
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [assetForm, setAssetForm] = useState({
    name: '',
    code: '',
    type: 'Bridge' as AssetType,
    location: '',
    region: 'Bengaluru Metropolitan',
    latitude: '12.9716',
    longitude: '77.5946',
    material: 'Reinforced Concrete',
    criticalityScore: '0.80',
    constructedYear: '2018',
    description: '',
  });

  // Schedule Inspection Modal
  const [showSchedule, setShowSchedule] = useState(false);
  const inspectors = useMemo(() => {
    const dedicated = users.filter(
      (u) =>
        u.active &&
        (u.role === 'Infrastructure Inspector' || u.role === 'Civil Engineer')
    );
    return dedicated.length > 0 ? dedicated : users.filter((u) => u.active);
  }, [users]);

  const [scheduleForm, setScheduleForm] = useState({
    assetId: assets[0]?.id || '',
    inspectorId: inspectors[0]?.id || currentUser.id,
    scheduledDate: new Date().toISOString().slice(0, 10),
    fieldObservations: '',
  });

  // Inline observation edit for Inspector
  const [editingObsId, setEditingObsId] = useState<string | null>(null);
  const [obsDraft, setObsDraft] = useState('');

  // Maintenance edit state
  const [editingMaintId, setEditingMaintId] = useState<string | null>(null);
  const [maintStatusDraft, setMaintStatusDraft] = useState<MaintenanceStatus>('Scheduled');
  const [maintNotesDraft, setMaintNotesDraft] = useState('');

  const [feedbackMsg, setFeedbackMsg] = useState('');

  const assetsMap = useMemo(() => {
    const map = new Map<string, InfrastructureAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (typeFilter !== 'All' && a.type !== typeFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          a.name.toLowerCase().includes(q) ||
          a.code.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assets, typeFilter, searchTerm]);

  const filteredInspections = useMemo(() => {
    return inspections.filter((insp) => {
      if (
        currentUser.role === 'Infrastructure Inspector' &&
        !insp.isDemo &&
        insp.inspectorId !== currentUser.id
      ) {
        return false;
      }
      if (statusFilter !== 'All' && insp.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const asset = assetsMap.get(insp.assetId);
        const q = searchTerm.toLowerCase();
        return (
          insp.id.toLowerCase().includes(q) ||
          (asset?.name.toLowerCase().includes(q) ?? false) ||
          insp.inspectorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inspections, currentUser, statusFilter, searchTerm, assetsMap]);

  const maintenanceCases = useMemo(() => {
    return inspections
      .filter((i) => i.defectCategory && i.defectCategory !== 'NONE')
      .sort((a, b) => (b.priority?.priorityScore ?? 0) - (a.priority?.priorityScore ?? 0));
  }, [inspections]);

  const handleCreateAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetForm.name.trim() || !assetForm.code.trim()) return;
    onAddAsset({
      name: assetForm.name.trim(),
      code: assetForm.code.trim().toUpperCase(),
      type: assetForm.type,
      location: assetForm.location.trim() || 'Bengaluru Corridor',
      region: assetForm.region.trim() || 'Bengaluru Metropolitan',
      latitude: Number(assetForm.latitude) || 12.9716,
      longitude: Number(assetForm.longitude) || 77.5946,
      material: assetForm.material.trim() || 'Reinforced Concrete',
      criticalityScore: Math.max(0.1, Math.min(1, Number(assetForm.criticalityScore) || 0.75)),
      constructedYear: Number(assetForm.constructedYear) || 2018,
      description: assetForm.description.trim() || 'Registered civil infrastructure asset.',
      images: [],
    });
    setShowAddAsset(false);
    setAssetForm({
      name: '',
      code: '',
      type: 'Bridge',
      location: '',
      region: 'Bengaluru Metropolitan',
      latitude: '12.9716',
      longitude: '77.5946',
      material: 'Reinforced Concrete',
      criticalityScore: '0.80',
      constructedYear: '2018',
      description: '',
    });
    setFeedbackMsg('Infrastructure asset registered and saved.');
    setTimeout(() => setFeedbackMsg(''), 3500);
  };

  const handleDirectAssetPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedAsset) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) return;
      const compressed = await createCompressedAssetImage(raw);
      onAttachImageToAsset(selectedAsset.id, {
        url: compressed,
        fileName: file.name,
      });
      setFeedbackMsg(`Added "${file.name}" to ${selectedAsset.name}.`);
      setTimeout(() => setFeedbackMsg(''), 3500);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleForm.assetId || !scheduleForm.inspectorId) return;
    onScheduleInspection(scheduleForm);
    setShowSchedule(false);
    if (allowedTabs.includes('inspections')) setActiveTab('inspections');
    setFeedbackMsg('Inspection scheduled and assigned to inspector.');
    setTimeout(() => setFeedbackMsg(''), 3500);
  };

  const openScheduleForAsset = (assetId: string) => {
    setScheduleForm((prev) => ({
      ...prev,
      assetId,
      inspectorId: inspectors[0]?.id || currentUser.id,
    }));
    setSelectedAssetId(null);
    setShowSchedule(true);
  };

  const sectionHeading =
    currentUser.role === 'Maintenance Engineer'
      ? 'Maintenance Queue'
      : currentUser.role === 'Infrastructure Inspector'
      ? 'Assigned Inspections'
      : 'Assets & Inspections';

  const sectionSubheading =
    currentUser.role === 'Maintenance Engineer'
      ? 'Review prioritized structural defects, log repair notes, and mark maintenance work completed'
      : currentUser.role === 'Infrastructure Inspector'
      ? 'Manage assigned field inspections, record observations, and launch AI photo analysis'
      : 'Register civil structures, inspect attached asset photos, schedule inspections, and oversee workflows';

  return (
    <div className="space-y-6">
      {/* Header & Role-Aware Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{sectionHeading}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{sectionSubheading}</p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {perms.canRegisterAssets && (
            <button
              onClick={() => setShowAddAsset(true)}
              className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Asset</span>
            </button>
          )}
          {perms.canScheduleInspections && (
            <button
              onClick={() => {
                setScheduleForm((prev) => ({
                  ...prev,
                  assetId: prev.assetId || assets[0]?.id || '',
                  inspectorId: prev.inspectorId || inspectors[0]?.id || currentUser.id,
                }));
                setShowSchedule(true);
              }}
              className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule Inspection</span>
            </button>
          )}
        </div>
      </div>

      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Role-Scoped Segmented Navigation + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {allowedTabs.length > 1 ? (
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
            {allowedTabs.includes('assets') && (
              <button
                onClick={() => setActiveTab('assets')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'assets'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Registered Assets ({assets.length})
              </button>
            )}
            {allowedTabs.includes('inspections') && (
              <button
                onClick={() => setActiveTab('inspections')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'inspections'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Inspections ({filteredInspections.length})
              </button>
            )}
            {allowedTabs.includes('maintenance') && (
              <button
                onClick={() => setActiveTab('maintenance')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'maintenance'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Maintenance Queue ({maintenanceCases.length})
              </button>
            )}
          </div>
        ) : (
          <div className="text-xs font-medium text-slate-500">
            Role workspace: {currentUser.role}
          </div>
        )}

        {activeTab !== 'maintenance' && (
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by asset name, ID, location, or inspector..."
            className="w-full md:w-72 px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
          />
        )}
      </div>

      {/* TAB 1: REGISTERED ASSETS */}
      {activeTab === 'assets' && allowedTabs.includes('assets') && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['All', ...ASSET_TYPES] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === t
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Asset Code</th>
                    <th className="py-3 px-4">Asset Name & Location</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Attached Photos</th>
                    <th className="py-3 px-4 text-right">Criticality (C)</th>
                    <th className="py-3 px-4 text-right">Inspections</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredAssets.map((asset) => {
                    const count = inspections.filter((i) => i.assetId === asset.id).length;
                    const photos = asset.images || [];
                    return (
                      <tr key={asset.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-6 font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {asset.code}
                          <span className="block text-[11px] font-sans font-normal text-slate-400">
                            {asset.isDemo ? 'Demo Sample' : 'Live Entry'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-900">{asset.name}</div>
                          <div className="text-xs text-slate-500">{asset.location}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {asset.type}
                        </td>
                        <td className="py-3.5 px-4">
                          {photos.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setSelectedAssetId(asset.id)}
                              className="flex items-center gap-2 text-xs text-slate-700 hover:text-slate-900 cursor-pointer"
                            >
                              <img
                                src={photos[0].url}
                                alt={photos[0].fileName}
                                referrerPolicy="no-referrer"
                                className="w-10 h-8 object-cover rounded border border-slate-200 bg-slate-100 shrink-0"
                              />
                              <span className="font-mono-num whitespace-nowrap">
                                {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
                              </span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">No photos yet</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-xs font-medium text-slate-800">
                          {asset.criticalityScore.toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-xs text-slate-700">
                          {count}
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap space-x-3">
                          <button
                            onClick={() => setSelectedAssetId(asset.id)}
                            className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                          >
                            Details & Photos
                          </button>
                          {perms.canScheduleInspections && (
                            <button
                              onClick={() => openScheduleForAsset(asset.id)}
                              className="text-xs font-medium text-slate-900 hover:underline cursor-pointer"
                            >
                              Schedule
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredAssets.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        No registered assets match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INSPECTION SCHEDULE & WORKFLOW */}
      {activeTab === 'inspections' && allowedTabs.includes('inspections') && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Inspection ID</th>
                    <th className="py-3 px-4">Asset & Observations</th>
                    <th className="py-3 px-4">Inspector</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Workflow Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredInspections.map((insp) => {
                    const asset = assetsMap.get(insp.assetId);
                    const isEditing = editingObsId === insp.id;
                    return (
                      <tr key={insp.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-6 font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {insp.id}
                          <span className="block text-[11px] font-sans font-normal text-slate-400">
                            {insp.isDemo ? 'Demo Sample' : 'Live Entry'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 max-w-md">
                          <div className="font-medium text-slate-900">
                            {asset?.name || insp.assetId}
                            {insp.severity && (
                              <span
                                className={`ml-2 text-xs font-semibold ${getSeverityTextColor(
                                  insp.severity
                                )}`}
                              >
                                · {insp.severity}
                              </span>
                            )}
                          </div>
                          {isEditing ? (
                            <div className="mt-2 flex items-center gap-2">
                              <input
                                type="text"
                                value={obsDraft}
                                onChange={(e) => setObsDraft(e.target.value)}
                                className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                              />
                              <button
                                onClick={() => {
                                  onUpdateInspectionStatus(insp.id, insp.status, obsDraft);
                                  setEditingObsId(null);
                                }}
                                className="px-2.5 py-1 text-xs font-medium bg-slate-900 text-white rounded-md cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingObsId(null)}
                                className="px-2 py-1 text-xs text-slate-500 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                              {insp.fieldObservations || 'No field notes entered yet.'}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {insp.inspectorName}
                        </td>
                        <td className="py-3.5 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                          {insp.scheduledDate}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          {perms.canEditFieldObservations || perms.canScheduleInspections ? (
                            <select
                              value={insp.status}
                              onChange={(e) =>
                                onUpdateInspectionStatus(
                                  insp.id,
                                  e.target.value as InspectionStatus
                                )
                              }
                              className="text-xs bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-800 focus:outline-none focus:border-slate-900"
                            >
                              <option value="Scheduled">Scheduled</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                              {(perms.canApproveOrOverride ||
                                insp.status === 'Reviewed and Approved') && (
                                <option value="Reviewed and Approved">Reviewed and Approved</option>
                              )}
                            </select>
                          ) : (
                            <span className="font-medium text-slate-800">{insp.status}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap space-x-3">
                          {perms.canEditFieldObservations && !isEditing && (
                            <button
                              onClick={() => {
                                setEditingObsId(insp.id);
                                setObsDraft(insp.fieldObservations || '');
                              }}
                              className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                            >
                              Field Notes
                            </button>
                          )}
                          {perms.canUploadAndAnalyze && (
                            <button
                              onClick={() =>
                                onNavigate('analysis', {
                                  assetId: insp.assetId,
                                  inspectionId: insp.id,
                                })
                              }
                              className="text-xs font-medium text-slate-900 hover:underline cursor-pointer"
                            >
                              {insp.defectCategory ? 'Re-Analyze' : 'AI Analysis'}
                            </button>
                          )}
                          {insp.defectCategory && (
                            <button
                              onClick={() => onNavigate('reports', { inspectionId: insp.id })}
                              className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                            >
                              Report
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredInspections.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                        No inspection records found for the selected criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MAINTENANCE QUEUE (Maintenance Engineer & Administrator) */}
      {activeTab === 'maintenance' && allowedTabs.includes('maintenance') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Prioritized Maintenance Cases
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by weighted priority score. Update repair progress, log notes, and mark
                repairs completed.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {maintenanceCases.map((insp) => {
              const asset = assetsMap.get(insp.assetId);
              const isEditing = editingMaintId === insp.id;
              return (
                <div
                  key={insp.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-mono-num font-semibold text-slate-900">{insp.id}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-900">
                        {asset?.name || insp.assetId}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className={`font-semibold ${getSeverityTextColor(insp.severity)}`}>
                        {insp.severity}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono-num text-slate-700">
                        Priority {insp.priority?.priorityScore.toFixed(2)} ({insp.priority?.band})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Defect:{' '}
                      {insp.defectCategory ? DEFECT_TAXONOMY[insp.defectCategory].label : 'N/A'} ·
                      Repair Status:{' '}
                      <strong className="text-slate-900">
                        {insp.maintenance?.status || 'Pending Assignment'}
                      </strong>
                    </p>
                    <p className="text-xs text-slate-500">
                      Notes: {insp.maintenance?.repairNotes || 'No repair notes logged yet.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {perms.canUpdateMaintenance && !isEditing && (
                      <button
                        onClick={() => {
                          setEditingMaintId(insp.id);
                          setMaintStatusDraft(insp.maintenance?.status || 'Scheduled');
                          setMaintNotesDraft(insp.maintenance?.repairNotes || '');
                        }}
                        className="px-3.5 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Update Repair</span>
                      </button>
                    )}
                    <button
                      onClick={() => onNavigate('reports', { inspectionId: insp.id })}
                      className="px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Report</span>
                    </button>
                  </div>

                  {isEditing && (
                    <div className="w-full lg:col-span-2 pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-3">
                      <select
                        value={maintStatusDraft}
                        onChange={(e) =>
                          setMaintStatusDraft(e.target.value as MaintenanceStatus)
                        }
                        className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        <option value="Pending Assignment">Pending Assignment</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="In Repair">In Repair</option>
                        <option value="Completed">Completed</option>
                      </select>
                      <input
                        type="text"
                        value={maintNotesDraft}
                        onChange={(e) => setMaintNotesDraft(e.target.value)}
                        placeholder="Enter repair work notes, materials, or crew update..."
                        className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                      <button
                        onClick={() => {
                          onUpdateMaintenance(insp.id, {
                            status: maintStatusDraft,
                            repairNotes: maintNotesDraft,
                          });
                          setEditingMaintId(null);
                          setFeedbackMsg(
                            `Maintenance status for ${insp.id} updated to ${maintStatusDraft}.`
                          );
                          setTimeout(() => setFeedbackMsg(''), 3500);
                        }}
                        className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
                      >
                        Save Update
                      </button>
                      <button
                        onClick={() => setEditingMaintId(null)}
                        className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL: ADD INFRASTRUCTURE ASSET */}
      {showAddAsset && perms.canRegisterAssets && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">
                Register New Infrastructure Asset
              </h2>
              <button
                onClick={() => setShowAddAsset(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAsset} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Asset Name *
                  </label>
                  <input
                    required
                    value={assetForm.name}
                    onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                    placeholder="e.g., Silk Board Flyover Ramp B"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Asset ID / Code *
                  </label>
                  <input
                    required
                    value={assetForm.code}
                    onChange={(e) => setAssetForm({ ...assetForm, code: e.target.value })}
                    placeholder="e.g., BRG-SB-07"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Asset Type *
                  </label>
                  <select
                    value={assetForm.type}
                    onChange={(e) =>
                      setAssetForm({ ...assetForm, type: e.target.value as AssetType })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {ASSET_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Structural Material *
                  </label>
                  <input
                    required
                    value={assetForm.material}
                    onChange={(e) => setAssetForm({ ...assetForm, material: e.target.value })}
                    placeholder="Reinforced Concrete / Asphalt"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location Address / Corridor *
                </label>
                <input
                  required
                  value={assetForm.location}
                  onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })}
                  placeholder="City, highway corridor, or landmark"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={assetForm.latitude}
                    onChange={(e) => setAssetForm({ ...assetForm, latitude: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={assetForm.longitude}
                    onChange={(e) => setAssetForm({ ...assetForm, longitude: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Criticality C (0.1–1.0)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    max="1.0"
                    value={assetForm.criticalityScore}
                    onChange={(e) =>
                      setAssetForm({ ...assetForm, criticalityScore: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={assetForm.description}
                  onChange={(e) => setAssetForm({ ...assetForm, description: e.target.value })}
                  placeholder="Structural span details, traffic class, or inspection notes..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddAsset(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer"
                >
                  Register Asset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE INSPECTION */}
      {showSchedule && perms.canScheduleInspections && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Schedule New Inspection</h2>
              <button
                onClick={() => setShowSchedule(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSchedule} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Select Infrastructure Asset *
                </label>
                <select
                  required
                  value={scheduleForm.assetId}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, assetId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assign Inspector *
                  </label>
                  <select
                    required
                    value={scheduleForm.inspectorId}
                    onChange={(e) =>
                      setScheduleForm({ ...scheduleForm, inspectorId: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {inspectors.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Scheduled Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={scheduleForm.scheduledDate}
                    onChange={(e) =>
                      setScheduleForm({ ...scheduleForm, scheduledDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Inspection Scope / Field Instructions
                </label>
                <textarea
                  rows={3}
                  value={scheduleForm.fieldObservations}
                  onChange={(e) =>
                    setScheduleForm({ ...scheduleForm, fieldObservations: e.target.value })
                  }
                  placeholder="Specify structural zone, span numbers, or required calibration scale..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowSchedule(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer"
                >
                  Schedule Inspection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSET DETAILS + ATTACHED PHOTOS GALLERY */}
      {selectedAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-mono-num text-slate-500">
                  {selectedAsset.code} · {selectedAsset.type}
                </p>
                <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {selectedAsset.name}
                </h2>
              </div>
              <button
                onClick={() => setSelectedAssetId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-5 text-sm">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Location</span>
                  <span className="font-medium text-slate-900">{selectedAsset.location}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Material</span>
                  <span className="font-medium text-slate-900">{selectedAsset.material}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">GPS Coordinates</span>
                  <span className="font-mono-num text-slate-900">
                    {selectedAsset.latitude.toFixed(4)}° N, {selectedAsset.longitude.toFixed(4)}° E
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Criticality Index (C)</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {selectedAsset.criticalityScore.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-xs text-slate-500 block mb-1">Structural Description</span>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {selectedAsset.description}
                </p>
              </div>

              {/* Attached Asset Photographs Gallery */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-slate-600" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Attached Asset Photographs ({(selectedAsset.images || []).length})
                    </h3>
                  </div>

                  {perms.canRegisterAssets && (
                    <>
                      <input
                        ref={assetPhotoInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                        onChange={handleDirectAssetPhotoUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => assetPhotoInputRef.current?.click()}
                        className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Add Photo</span>
                      </button>
                    </>
                  )}
                </div>

                {(selectedAsset.images || []).length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(selectedAsset.images || []).map((img) => (
                      <div
                        key={img.id}
                        className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50"
                      >
                        <div className="aspect-[4/3] bg-slate-950 overflow-hidden">
                          <img
                            src={img.url}
                            alt={img.fileName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2.5 text-xs space-y-0.5">
                          <div className="font-medium text-slate-900 truncate">{img.fileName}</div>
                          <div className="text-[11px] text-slate-500">
                            {img.uploadedAt} · {img.uploadedBy}
                          </div>
                          {img.defectCategory && (
                            <div className="text-[11px]">
                              <span className="font-medium text-slate-700">
                                {DEFECT_TAXONOMY[img.defectCategory].label}
                              </span>
                              {img.severity && (
                                <>
                                  <span className="text-slate-400 mx-1">·</span>
                                  <span
                                    className={`font-semibold ${getSeverityTextColor(
                                      img.severity
                                    )}`}
                                  >
                                    {img.severity}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                    No photographs attached yet. Upload a photo in AI Damage Analysis or click Add
                    Photo above.
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 mt-6 pt-4 border-t border-slate-200">
              {perms.canScheduleInspections && (
                <button
                  onClick={() => openScheduleForAsset(selectedAsset.id)}
                  className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Schedule Inspection
                </button>
              )}
              <button
                onClick={() => setSelectedAssetId(null)}
                className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
