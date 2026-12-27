import React, { useMemo, useState } from 'react';
import type { CaseRecord } from '../types/case';
import { CCPS_IOC_ROSTER } from './CaseFormModal';
import {
  X,
  Users,
  CheckCircle2,
  AlertCircle,
  Search,
  Copy,
  Check,
  Download,
  Calendar,
  ExternalLink,
} from 'lucide-react';

interface IocMonitoringModalProps {
  isOpen: boolean;
  onClose: () => void;
  cases: CaseRecord[];
  onSelectIoc: (iocName: string) => void;
  isAdmin?: boolean;
}

type FilterTab = 'all' | 'uploaded' | 'pending';
type PeriodPreset = 'all' | 'month' | 'today' | 'custom';

interface IocStat {
  name: string;
  isRoster: boolean;
  total: number;
  solved: number;
  cleared: number;
  underInvestigation: number;
  amicablySettled: number;
  latestDate: string;
}

const normalizeName = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

export const IocMonitoringModal: React.FC<IocMonitoringModalProps> = ({
  isOpen,
  onClose,
  cases,
  onSelectIoc,
  isAdmin = false,
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [period, setPeriod] = useState<PeriodPreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [copiedZeroList, setCopiedZeroList] = useState(false);

  const rosterNames = useMemo(
    () => CCPS_IOC_ROSTER.filter((name) => name !== 'Others') as string[],
    []
  );

  const { allStats, rosterUploadedCount, rosterPendingCount, totalFilteredCases, periodLabel } =
    useMemo(() => {
      const now = new Date();
      const todayIso = now.toISOString().split('T')[0];
      const monthPrefix = todayIso.slice(0, 7);

      let label = 'All Time';
      if (period === 'today') label = `Today (${todayIso})`;
      else if (period === 'month') label = `This Month (${monthPrefix})`;
      else if (period === 'custom') {
        label = `${customFrom || 'Start'} to ${customTo || 'Present'}`;
      }

      const activeCases = cases.filter((c) => {
        if (c.deleted_at) return false;
        if (period === 'today') return c.date_committed === todayIso;
        if (period === 'month') return (c.date_committed || '').startsWith(monthPrefix);
        if (period === 'custom') {
          if (customFrom && c.date_committed < customFrom) return false;
          if (customTo && c.date_committed > customTo) return false;
        }
        return true;
      });

      const rosterMap = new Map<string, IocStat>();
      const normalizedLookup = new Map<string, string>();

      for (const name of rosterNames) {
        rosterMap.set(name, {
          name,
          isRoster: true,
          total: 0,
          solved: 0,
          cleared: 0,
          underInvestigation: 0,
          amicablySettled: 0,
          latestDate: '',
        });
        normalizedLookup.set(normalizeName(name), name);
      }

      const customMap = new Map<string, IocStat>();

      for (const c of activeCases) {
        if (!c.ioc_name) continue;
        const parts = c.ioc_name
          .split(/[,;/]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const countedInCase = new Set<string>();

        for (const rawName of parts) {
          const norm = normalizeName(rawName);
          const rosterCanonical = normalizedLookup.get(norm);
          const key = rosterCanonical || rawName;
          if (countedInCase.has(key)) continue;
          countedInCase.add(key);

          let target: IocStat | undefined;
          if (rosterCanonical) {
            target = rosterMap.get(rosterCanonical);
          } else {
            target = customMap.get(key);
            if (!target) {
              target = {
                name: rawName,
                isRoster: false,
                total: 0,
                solved: 0,
                cleared: 0,
                underInvestigation: 0,
                amicablySettled: 0,
                latestDate: '',
              };
              customMap.set(key, target);
            }
          }

          if (target) {
            target.total += 1;
            if (c.status === 'Solved') target.solved += 1;
            else if (c.status === 'Cleared') target.cleared += 1;
            else if (c.status === 'Amicably Settled') target.amicablySettled += 1;
            else target.underInvestigation += 1;

            if (!target.latestDate || c.date_committed > target.latestDate) {
              target.latestDate = c.date_committed;
            }
          }
        }
      }

      const rosterStats = Array.from(rosterMap.values());
      const uploadedRoster = rosterStats.filter((s) => s.total > 0).length;
      const pendingRoster = rosterStats.length - uploadedRoster;

      const combined = [...rosterStats, ...Array.from(customMap.values())].sort((a, b) => {
        if (b.total !== a.total) return b.total - a.total;
        return a.name.localeCompare(b.name);
      });

      return {
        allStats: combined,
        rosterUploadedCount: uploadedRoster,
        rosterPendingCount: pendingRoster,
        totalFilteredCases: activeCases.length,
        periodLabel: label,
      };
    }, [cases, period, customFrom, customTo, rosterNames]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStats.filter((item) => {
      if (activeTab === 'uploaded' && item.total === 0) return false;
      if (activeTab === 'pending' && item.total > 0) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allStats, activeTab, searchQuery]);

  if (!isOpen) return null;

  const rosterTotal = rosterNames.length;
  const compliancePercent = rosterTotal > 0 ? Math.round((rosterUploadedCount / rosterTotal) * 100) : 0;

  const handleCopyPendingList = async () => {
    if (!isAdmin) return;
    const pendingIocs = allStats.filter((s) => s.isRoster && s.total === 0);
    const uploadedIocs = allStats.filter((s) => s.isRoster && s.total > 0);

    const lines = [
      `CCPS E-CASE FOLDER - IOC MONITORING (${periodLabel})`,
      `Uploaded: ${rosterUploadedCount}/${rosterTotal} IOCs (${compliancePercent}%) | No Uploads: ${rosterPendingCount}`,
      '',
      `NO UPLOADS YET (${pendingIocs.length}):`,
      ...(pendingIocs.length > 0
        ? pendingIocs.map((ioc, i) => `${i + 1}. ${ioc.name}`)
        : ['None - All IOCs have uploaded!']),
      '',
      `UPLOADED (${uploadedIocs.length}):`,
      ...(uploadedIocs.length > 0
        ? uploadedIocs.map((ioc, i) => `${i + 1}. ${ioc.name} - ${ioc.total} case folder${ioc.total > 1 ? 's' : ''}`)
        : ['None yet']),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedZeroList(true);
      setTimeout(() => setCopiedZeroList(false), 2500);
    } catch {
      // Fallback ignored if clipboard is blocked
    }
  };

  const handleExportCsv = () => {
    if (!isAdmin) return;
    const escapeCsv = (val: string | number) => {
      const s = String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const headers = [
      'No.',
      'IOC Name',
      'Roster Status',
      'Upload Status',
      'Total Case Folders',
      'Solved',
      'Cleared',
      'Under Investigation',
      'Amicably Settled',
      'Latest Incident Date',
    ];

    const rows = allStats.map((item, idx) => [
      idx + 1,
      item.name,
      item.isRoster ? 'CCPS Roster' : 'Custom / Other',
      item.total > 0 ? 'Uploaded' : 'No Upload Yet',
      item.total,
      item.solved,
      item.cleared,
      item.underInvestigation,
      item.amicablySettled,
      item.latestDate || '-',
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(','))
      .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CCPS_IOC_Monitoring_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 500);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="w-full sm:max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden animate-slide-up sm:animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-label="IOC Upload Monitoring Breakdown"
      >
        {/* Official PNP Navy & Gold Header */}
        <div className="relative px-5 sm:px-6 py-4 bg-gradient-to-br from-[#07173E] via-[#0B2A6F] to-[#113D99] text-white border-b-2 border-amber-400/80">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-400/15 border border-amber-300/35 text-amber-300 shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                  CCPS Compliance & Performance Monitor
                </p>
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                  IOC Case Folder Breakdown
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-blue-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close IOC Monitoring"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Compliance Progress Bar */}
          <div className="mt-3.5 bg-white/10 border border-white/15 rounded-xl p-3">
            <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
              <span className="font-semibold text-blue-100">
                Roster Compliance ({periodLabel})
              </span>
              <span className="font-mono font-bold text-amber-300">
                {rosterUploadedCount} / {rosterTotal} IOCs ({compliancePercent}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                style={{ width: `${compliancePercent}%` }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 transition-all duration-300"
              />
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600 ring-1 ring-blue-400/50'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                Total Roster IOCs
              </span>
              <span className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono">
                {rosterTotal}
              </span>
              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold block">
                {totalFilteredCases} total uploads
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('uploaded')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                activeTab === 'uploaded'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600 ring-1 ring-emerald-400/50'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                Uploaded
              </span>
              <span className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                {rosterUploadedCount}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                With case folders
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 dark:border-rose-600 ring-1 ring-rose-400/50'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 block">
                0 Uploads
              </span>
              <span className="text-lg sm:text-xl font-black text-rose-600 dark:text-rose-400 font-mono">
                {rosterPendingCount}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                No case folders yet
              </span>
            </button>
          </div>

          {/* Search & Period Filter */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search IOC name..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as PeriodPreset)}
                aria-label="Filter monitoring period"
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-slate-900">All Time</option>
                <option value="month" className="bg-white dark:bg-slate-900">This Month</option>
                <option value="today" className="bg-white dark:bg-slate-900">Today</option>
                <option value="custom" className="bg-white dark:bg-slate-900">Custom Date</option>
              </select>
            </div>
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
              />
              <span className="text-slate-400 font-bold">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
              />
            </div>
          )}
        </div>

        {/* IOC List Breakdown */}
        <div className="flex-1 overflow-y-auto p-4 sm:px-6 space-y-2">
          {filteredList.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400">
              No IOC found matching this filter.
            </div>
          ) : (
            filteredList.map((ioc, index) => {
              const hasUploads = ioc.total > 0;
              return (
                <div
                  key={`${ioc.isRoster ? 'r' : 'c'}-${ioc.name}`}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                    hasUploads
                      ? 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700'
                      : 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200/70 dark:border-rose-900/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-400 flex items-center justify-center shrink-0">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {ioc.name}
                        </span>
                        {!ioc.isRoster && (
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            Custom
                          </span>
                        )}
                      </div>

                      {hasUploads ? (
                        <div className="flex flex-wrap items-center gap-2 text-[10px] mt-0.5 font-medium">
                          {ioc.solved > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Solved: {ioc.solved}
                            </span>
                          )}
                          {ioc.cleared > 0 && (
                            <span className="text-sky-600 dark:text-sky-400">
                              Cleared: {ioc.cleared}
                            </span>
                          )}
                          {ioc.underInvestigation > 0 && (
                            <span className="text-amber-600 dark:text-amber-400">
                              Under Inv: {ioc.underInvestigation}
                            </span>
                          )}
                          {ioc.amicablySettled > 0 && (
                            <span className="text-violet-600 dark:text-violet-400">
                              Settled: {ioc.amicablySettled}
                            </span>
                          )}
                          {ioc.latestDate && (
                            <span className="text-slate-400 font-mono">
                              • Latest: {ioc.latestDate}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1 mt-0.5">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          No case folder uploaded yet
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {hasUploads ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectIoc(ioc.name);
                          onClose();
                        }}
                        title={`Filter dashboard to ${ioc.name}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-600 dark:text-emerald-300 dark:border-emerald-800 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span className="font-mono">{ioc.total}</span>
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </button>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-mono font-bold">
                        0
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Actions for Chief / Admin */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={!isAdmin}
              onClick={handleCopyPendingList}
              title={isAdmin ? 'Copy IOC breakdown summary for Group Chat' : 'Admin access required'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-sm transition-colors ${
                isAdmin
                  ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                  : 'bg-slate-200 text-slate-400 border border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-800 opacity-60 cursor-not-allowed shadow-none'
              }`}
            >
              {copiedZeroList ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedZeroList ? 'Copied Breakdown!' : 'Copy Report (for GC)'}</span>
            </button>

            <button
              type="button"
              disabled={!isAdmin}
              onClick={handleExportCsv}
              title={isAdmin ? 'Download IOC compliance breakdown as CSV (Excel)' : 'Admin access required'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                isAdmin
                  ? 'bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-800 opacity-60 cursor-not-allowed'
              }`}
            >
              <Download className={`w-3.5 h-3.5 ${isAdmin ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-600'}`} />
              <span>Export CSV (Excel)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-200/70 hover:bg-slate-200 dark:text-slate-300 dark:hover:text-white dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer ml-auto"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
