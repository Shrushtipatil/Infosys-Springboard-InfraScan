import React, { useMemo } from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import { ArrowRight } from 'lucide-react';
import {
  DEFECT_TAXONOMY,
  InfrastructureAsset,
  InspectionRecord,
  NavSection,
  ROLE_PERMISSIONS,
  UserAccount,
  getSeverityTextColor,
} from '../types';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface DashboardViewProps {
  currentUser: UserAccount;
  assets: InfrastructureAsset[];
  inspections: InspectionRecord[];
  onNavigate: (section: NavSection, context?: { inspectionId?: string; assetId?: string }) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  assets,
  inspections,
  onNavigate,
}) => {
  const perms = ROLE_PERMISSIONS[currentUser.role];

  // Role-contextual view: Inspectors see all summary stats plus highlight of assigned work
  const metrics = useMemo(() => {
    const totalAssets = assets.length;
    const totalInspections = inspections.length;
    const completedInspections = inspections.filter(
      (i) => i.status === 'Completed' || i.status === 'Reviewed and Approved'
    ).length;
    const pendingInspections = inspections.filter(
      (i) => i.status === 'Scheduled' || i.status === 'In Progress'
    ).length;

    const withDefects = inspections.filter(
      (i) => i.defectCategory && i.defectCategory !== 'NONE'
    );
    const criticalOrSevere = withDefects.filter(
      (i) => i.severity === 'Critical' || i.severity === 'Severe'
    ).length;

    const severityCounts = {
      Critical: 0,
      Severe: 0,
      Moderate: 0,
      Minor: 0,
      'No Visible Damage': 0,
    };

    const categoryCounts = {
      D00: 0,
      D10: 0,
      D20: 0,
      D40: 0,
    };

    inspections.forEach((insp) => {
      if (insp.severity && insp.severity in severityCounts) {
        severityCounts[insp.severity]++;
      }
      if (insp.defectCategory && insp.defectCategory !== 'NONE') {
        categoryCounts[insp.defectCategory]++;
      }
    });

    return {
      totalAssets,
      totalInspections,
      completedInspections,
      pendingInspections,
      totalDefects: withDefects.length,
      criticalOrSevere,
      severityCounts,
      categoryCounts,
    };
  }, [assets, inspections]);

  const assetsMap = useMemo(() => {
    const map = new Map<string, InfrastructureAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  const recentInspections = useMemo(() => {
    return [...inspections]
      .sort((a, b) =>
        (b.completedDate || b.scheduledDate).localeCompare(a.completedDate || a.scheduledDate)
      )
      .slice(0, 6);
  }, [inspections]);

  const severityChartData = {
    labels: ['Critical', 'Severe', 'Moderate', 'Minor', 'No Visible Damage'],
    datasets: [
      {
        data: [
          metrics.severityCounts.Critical,
          metrics.severityCounts.Severe,
          metrics.severityCounts.Moderate,
          metrics.severityCounts.Minor,
          metrics.severityCounts['No Visible Damage'],
        ],
        backgroundColor: ['#991B1B', '#DC2626', '#EA580C', '#CA8A04', '#16A34A'],
        borderColor: '#FFFFFF',
        borderWidth: 2,
      },
    ],
  };

  const categoryChartData = {
    labels: [
      'D00 Longitudinal',
      'D10 Transverse',
      'D20 Alligator',
      'D40 Pothole',
    ],
    datasets: [
      {
        label: 'Detected Cases',
        data: [
          metrics.categoryCounts.D00,
          metrics.categoryCounts.D10,
          metrics.categoryCounts.D20,
          metrics.categoryCounts.D40,
        ],
        backgroundColor: '#1E3A5F',
        borderRadius: 4,
        barThickness: 24,
      },
    ],
  };

  const kpis = [
    {
      label: 'Total Infrastructure Assets',
      value: metrics.totalAssets,
      detail: 'Bridges, roads, tunnels & dams',
    },
    {
      label: 'Total Inspections',
      value: metrics.totalInspections,
      detail: 'All scheduled & logged records',
    },
    {
      label: 'Inspections Completed',
      value: metrics.completedInspections,
      detail: 'Completed or engineer approved',
    },
    {
      label: 'Total Detected Defects',
      value: metrics.totalDefects,
      detail: 'Across D00, D10, D20 & D40',
    },
    {
      label: 'Critical & Severe Defects',
      value: metrics.criticalOrSevere,
      detail: 'Priority engineering attention',
      alert: metrics.criticalOrSevere > 0,
    },
    {
      label: 'Pending Inspections',
      value: metrics.pendingInspections,
      detail: 'Scheduled or in progress',
    },
  ];

  const roleAction = () => {
    if (currentUser.role === 'Infrastructure Inspector') {
      return (
        <button
          onClick={() => onNavigate('analysis')}
          className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Upload & Analyze Photo
        </button>
      );
    }
    if (currentUser.role === 'Infrastructure Manager') {
      return (
        <button
          onClick={() => onNavigate('assets')}
          className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Manage Assets & Schedule
        </button>
      );
    }
    if (currentUser.role === 'Civil Engineer') {
      return (
        <button
          onClick={() => onNavigate('reports')}
          className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Review Pending Reports
        </button>
      );
    }
    if (currentUser.role === 'Maintenance Engineer') {
      return (
        <button
          onClick={() => onNavigate('assets')}
          className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open Maintenance Queue
        </button>
      );
    }
    return (
      <button
        onClick={() => onNavigate('analysis')}
        className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Start AI Damage Analysis
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Infrastructure Inspection Overview
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Signed in as {currentUser.name} · {currentUser.role} · {currentUser.region}
          </p>
        </div>
        {roleAction()}
      </div>

      {/* 6 Clean KPI Statistic Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <span className="text-xs font-medium text-slate-500">{item.label}</span>
            <div className="mt-2 flex items-baseline justify-between gap-3">
              <span
                className={`text-3xl font-bold font-mono-num tracking-tight ${
                  item.alert ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {item.value}
              </span>
              <span className="text-xs text-slate-500 text-right">{item.detail}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Two Minimal Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">
            Defect Severity Distribution
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Breakdown of analyzed inspections by structural severity level
          </p>
          <div className="h-60 flex items-center justify-center">
            <Doughnut
              data={severityChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                  legend: {
                    position: 'right',
                    labels: {
                      boxWidth: 10,
                      padding: 14,
                      color: '#334155',
                      font: { family: 'DM Sans, sans-serif', size: 12 },
                    },
                  },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">
            Detected Defects by Taxonomy Class
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Project defect classes: D00 Longitudinal, D10 Transverse, D20 Alligator, D40 Pothole
          </p>
          <div className="h-60">
            <Bar
              data={categoryChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { display: false },
                },
                scales: {
                  y: {
                    beginAtZero: true,
                    ticks: {
                      stepSize: 1,
                      color: '#64748b',
                      font: { family: 'JetBrains Mono, monospace', size: 11 },
                    },
                    grid: { color: '#f1f5f9' },
                  },
                  x: {
                    ticks: {
                      color: '#334155',
                      font: { family: 'DM Sans, sans-serif', size: 12 },
                    },
                    grid: { display: false },
                  },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Recent Inspection Activity Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Recent Inspection Activity
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest structural inspections, detected defects, and approval status
            </p>
          </div>
          <button
            onClick={() => onNavigate('reports')}
            className="text-xs font-medium text-slate-700 hover:text-slate-900 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>View All Reports</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Inspection ID</th>
                <th className="py-3 px-4">Infrastructure Asset</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Defect & Severity</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {recentInspections.map((insp) => {
                const asset = assetsMap.get(insp.assetId);
                return (
                  <tr key={insp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6 font-mono-num text-xs font-medium text-slate-900 whitespace-nowrap">
                      {insp.id}
                      <span className="block text-[11px] font-sans font-normal text-slate-400">
                        {insp.isDemo ? 'Demo Sample' : 'Live Entry'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">
                        {asset?.name || insp.assetId}
                      </div>
                      <div className="text-xs text-slate-500">
                        {asset?.type || 'Asset'} · {insp.inspectorName}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                      {insp.completedDate || insp.scheduledDate}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {insp.defectCategory ? (
                        <div>
                          <span className="font-medium text-slate-900">
                            {DEFECT_TAXONOMY[insp.defectCategory].label}
                          </span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className={`font-semibold ${getSeverityTextColor(insp.severity)}`}>
                            {insp.severity}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">Awaiting image analysis</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {insp.status}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      {!insp.defectCategory && perms.canUploadAndAnalyze ? (
                        <button
                          onClick={() =>
                            onNavigate('analysis', {
                              assetId: insp.assetId,
                              inspectionId: insp.id,
                            })
                          }
                          className="text-xs font-medium text-slate-900 hover:underline cursor-pointer"
                        >
                          Analyze
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            onNavigate('reports', {
                              inspectionId: insp.id,
                            })
                          }
                          className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                        >
                          Inspect Report
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
