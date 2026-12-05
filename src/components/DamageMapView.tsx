import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AssetType,
  DEFECT_TAXONOMY,
  InfrastructureAsset,
  InspectionRecord,
  NavSection,
  SeverityLevel,
  getSeverityMarkerColor,
  getSeverityTextColor,
} from '../types';

interface DamageMapViewProps {
  assets: InfrastructureAsset[];
  inspections: InspectionRecord[];
  onNavigate: (section: NavSection, context?: { inspectionId?: string; assetId?: string }) => void;
}

interface AssetMapPoint {
  asset: InfrastructureAsset;
  latestInspection?: InspectionRecord;
  severity: SeverityLevel;
  inspectionDate: string;
}

export const DamageMapView: React.FC<DamageMapViewProps> = ({
  assets,
  inspections,
  onNavigate,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);

  const [typeFilter, setTypeFilter] = useState<'All' | AssetType>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | SeverityLevel>('All');
  const [dateFilter, setDateFilter] = useState<string>(''); // YYYY-MM or empty for all
  const [selectedPoint, setSelectedPoint] = useState<AssetMapPoint | null>(null);

  const mapPoints = useMemo<AssetMapPoint[]>(() => {
    return assets.map((asset) => {
      const assetInsps = inspections
        .filter((i) => i.assetId === asset.id)
        .sort((a, b) =>
          (b.completedDate || b.scheduledDate).localeCompare(a.completedDate || a.scheduledDate)
        );
      // Prefer most recent analyzed inspection so severity reflects known condition
      const latestAnalyzed = assetInsps.find((i) => Boolean(i.severity)) || assetInsps[0];
      const severity: SeverityLevel = latestAnalyzed?.severity || 'No Visible Damage';
      const inspectionDate =
        latestAnalyzed?.completedDate || latestAnalyzed?.scheduledDate || asset.createdAt;
      return {
        asset,
        latestInspection: latestAnalyzed,
        severity,
        inspectionDate,
      };
    });
  }, [assets, inspections]);

  const filteredPoints = useMemo(() => {
    return mapPoints.filter((pt) => {
      if (typeFilter !== 'All' && pt.asset.type !== typeFilter) return false;
      if (severityFilter !== 'All' && pt.severity !== severityFilter) return false;
      if (dateFilter && !pt.inspectionDate.startsWith(dateFilter)) return false;
      return true;
    });
  }, [mapPoints, typeFilter, severityFilter, dateFilter]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    mapPoints.forEach((p) => {
      if (p.inspectionDate.length >= 7) {
        set.add(p.inspectionDate.slice(0, 7));
      }
    });
    return Array.from(set).sort().reverse();
  }, [mapPoints]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [13.02, 77.61],
      zoom: 11,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  // Sync markers whenever filters or data change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const bounds: L.LatLngExpression[] = [];

    const escapeHtml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    filteredPoints.forEach((pt) => {
      const color = getSeverityMarkerColor(pt.severity);
      const defectLabel = pt.latestInspection?.defectCategory
        ? DEFECT_TAXONOMY[pt.latestInspection.defectCategory].label
        : 'No Visible Damage';

      const marker = L.circleMarker([pt.asset.latitude, pt.asset.longitude], {
        radius: pt.severity === 'Critical' || pt.severity === 'Severe' ? 11 : 9,
        fillColor: color,
        color: '#FFFFFF',
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const popupHtml = `
        <div style="padding: 12px 14px; min-width: 220px; font-family: 'DM Sans', sans-serif;">
          <div style="font-size: 11px; color: #64748b; font-family: 'JetBrains Mono', monospace;">
            ${escapeHtml(pt.asset.code)} · ${escapeHtml(pt.asset.type)}
          </div>
          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">
            ${escapeHtml(pt.asset.name)}
          </div>
          <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #334155; display: flex; flex-direction: column; gap: 4px;">
            <div><strong>Defect:</strong> ${escapeHtml(defectLabel)}</div>
            <div><strong>Severity:</strong> <span style="color: ${color}; font-weight: 700;">${escapeHtml(pt.severity)}</span></div>
            <div><strong>Inspection Date:</strong> <span style="font-family: 'JetBrains Mono', monospace;">${escapeHtml(pt.inspectionDate)}</span></div>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        setSelectedPoint(pt);
      });

      marker.addTo(layer);
      bounds.push([pt.asset.latitude, pt.asset.longitude]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds as L.LatLngBoundsExpression, { padding: [48, 48], maxZoom: 13 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }
  }, [filteredPoints]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Damage Map</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Geospatial overview of civil infrastructure assets and latest defect severity via
            Leaflet & OpenStreetMap
          </p>
        </div>
        <div className="text-xs font-mono-num text-slate-500">
          Showing {filteredPoints.length} of {assets.length} mapped assets
        </div>
      </div>

      {/* Simple Filter Bar + Severity Legend */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Infrastructure Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'All' | AssetType)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              <option value="All">All Types</option>
              <option value="Bridge">Bridge</option>
              <option value="Road">Road</option>
              <option value="Building">Building</option>
              <option value="Tunnel">Tunnel</option>
              <option value="Dam">Dam</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Defect Severity
            </label>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'All' | SeverityLevel)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              <option value="All">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="Severe">Severe</option>
              <option value="Moderate">Moderate</option>
              <option value="Minor">Minor</option>
              <option value="No Visible Damage">No Visible Damage</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Inspection Month
            </label>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              <option value="">All Dates</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {(typeFilter !== 'All' || severityFilter !== 'All' || dateFilter !== '') && (
            <button
              onClick={() => {
                setTypeFilter('All');
                setSeverityFilter('All');
                setDateFilter('');
              }}
              className="mt-4 text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Clean Accessible Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-red-600 inline-block border border-white shadow-xs" />
            Critical / Severe
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-orange-600 inline-block border border-white shadow-xs" />
            Moderate
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-yellow-600 inline-block border border-white shadow-xs" />
            Minor
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block border border-white shadow-xs" />
            Healthy / No Damage
          </span>
        </div>
      </div>

      {/* Map Canvas + Selected Marker Details Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div ref={mapContainerRef} className="w-full h-[500px]" />
        </div>

        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Mapped Infrastructure Summary
          </h2>

          {selectedPoint && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="text-xs font-mono-num text-slate-500">
                Selected Marker · {selectedPoint.asset.code}
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {selectedPoint.asset.name}
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  Defect:{' '}
                  <strong className="text-slate-900">
                    {selectedPoint.latestInspection?.defectCategory
                      ? DEFECT_TAXONOMY[selectedPoint.latestInspection.defectCategory].label
                      : 'No Visible Damage'}
                  </strong>
                </div>
                <div>
                  Severity:{' '}
                  <strong className={getSeverityTextColor(selectedPoint.severity)}>
                    {selectedPoint.severity}
                  </strong>
                </div>
                <div>
                  Inspection Date:{' '}
                  <span className="font-mono-num">{selectedPoint.inspectionDate}</span>
                </div>
                <div>
                  GPS:{' '}
                  <span className="font-mono-num">
                    {selectedPoint.asset.latitude.toFixed(4)}° N,{' '}
                    {selectedPoint.asset.longitude.toFixed(4)}° E
                  </span>
                </div>
              </div>
              {selectedPoint.latestInspection && (
                <button
                  onClick={() =>
                    onNavigate('reports', { inspectionId: selectedPoint.latestInspection!.id })
                  }
                  className="mt-2 w-full py-1.5 px-3 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors cursor-pointer"
                >
                  Open Inspection Report
                </button>
              )}
            </div>
          )}

          <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
            {filteredPoints.map((pt) => (
              <button
                key={pt.asset.id}
                type="button"
                onClick={() => {
                  setSelectedPoint(pt);
                  mapInstanceRef.current?.setView(
                    [pt.asset.latitude, pt.asset.longitude],
                    13,
                    { animate: true }
                  );
                }}
                className="w-full py-3 text-left hover:bg-slate-50 transition-colors flex items-start justify-between gap-3 px-1 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {pt.asset.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {pt.asset.type} · <span className="font-mono-num">{pt.inspectionDate}</span>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap shrink-0 ${getSeverityTextColor(
                    pt.severity
                  )}`}
                >
                  {pt.severity}
                </span>
              </button>
            ))}
            {filteredPoints.length === 0 && (
              <p className="py-6 text-xs text-slate-500 text-center">
                No mapped assets match these filters.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
