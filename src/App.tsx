import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  PNP_STANDARD_CRIMES,
  STANDARD_MODUS_OPTIONS,
  type CaseRecord,
  type CaseFilter,
  type ViewMode,
  type SortField,
  type SortOrder,
  type ToastMessage,
  type PdfAttachment
} from './types/case';
import { CaseService, type DriveQuotaInfo, type TransferProgress } from './services/caseService';
import { exportSingleCaseDocket } from './utils/exportUtils';
import { formatFileSize } from './utils/pdfGenerator';
import { Navbar } from './components/Navbar';
import { MetricsCards } from './components/MetricsCards';
import { FilterBar } from './components/FilterBar';
import { FilterDrawer } from './components/FilterDrawer';
import { CaseTable } from './components/CaseTable';
import { CaseGrid } from './components/CaseGrid';
import { Pagination } from './components/Pagination';
import { CaseFormModal, CCPS_IOC_ROSTER } from './components/CaseFormModal';
import { PdfViewerModal } from './components/PdfViewerModal';
import { DeleteModal } from './components/DeleteModal';
import { SupabaseModal } from './components/SupabaseModal';
import { AccountSecurityModal } from './components/AccountSecurityModal';
import { IocMonitoringModal } from './components/IocMonitoringModal';
import { ToastContainer } from './components/Toast';
import { LoginPage } from './components/LoginPage';
import { Footer } from './components/Footer';
import { supabase } from './lib/supabase';
import { AuthService, type AuthSecurityState } from './services/authService';
import {
  useIdleLogout,
  stampLastActivity,
  clearLastActivity,
} from './hooks/useIdleLogout';
import {
  Plus,
  FolderKanban,
  SlidersHorizontal,
  Database,
  Loader2,
  HardDrive,
  AlertTriangle,
  X,
  Download,
  Users
} from 'lucide-react';

export const App: React.FC = () => {
  // Auth State (requires verified Supabase session + Google Authenticator AAL2 + personal password)
  const [securityState, setSecurityState] = useState<AuthSecurityState | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const isAuthenticated = Boolean(securityState?.isFullyAuthenticated);
  const currentUserEmail = securityState?.user?.email || null;

  // Cases State
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(false);
  const [driveQuota, setDriveQuota] = useState<DriveQuotaInfo | null>(null);
  const [isQuotaBannerDismissed, setIsQuotaBannerDismissed] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    caseId: string;
    fileName: string;
    transfer: TransferProgress;
  } | null>(null);

  // Filter & Layout State
  const [filters, setFilters] = useState<CaseFilter>({
    searchQuery: '',
    status: 'All',
    category: 'All',
    classification: 'All',
    modus: 'All',
    ioc: 'All',
    barangay: 'All',
    dateFrom: '',
    dateTo: '',
  });
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Modal Triggers
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CaseRecord | null>(null);
  const [viewingPdfRecord, setViewingPdfRecord] = useState<CaseRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CaseRecord | null>(null);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [isIocMonitoringOpen, setIsIocMonitoringOpen] = useState(false);

  // Theme State (defaults to light mode)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('ccps_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  // Toast Notification System
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((title: string, message: string, type: 'success' | 'error' | 'info' | 'warning' = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshSecurityState = useCallback(async () => {
    const state = await AuthService.getAuthSecurityState();
    setSecurityState(state);
    return state;
  }, []);

  // Supabase Auth & MFA Session listener (no localStorage auth bypass)
  useEffect(() => {
    let isMounted = true;
    localStorage.removeItem('ccps_station_user_email');

    const checkSession = async () => {
      try {
        const state = await AuthService.getAuthSecurityState();
        if (isMounted) {
          setSecurityState(state);
        }
      } catch (err) {
        console.warn('Session check error:', err);
        if (isMounted) {
          setSecurityState(null);
        }
      } finally {
        if (isMounted) {
          setIsAuthChecking(false);
        }
      }
    };

    checkSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        if (!isMounted) return;
        AuthService.getAuthSecurityState(session)
          .then((state) => {
            if (isMounted) {
              setSecurityState(state);
              if (!state.isFullyAuthenticated) {
                setCases([]);
              }
            }
          })
          .catch(() => {
            if (isMounted) {
              setSecurityState(null);
              setCases([]);
            }
          });
      }, 0);
    });

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const performLogout = useCallback(async (isIdleTimeout = false) => {
    clearLastActivity();
    try {
      await AuthService.signOut();
    } catch {
      // ignore
    }
    localStorage.removeItem('ccps_station_user_email');
    if (isCloudConnected) {
      localStorage.removeItem('ccps_caloocan_case_dossiers_v2');
    }
    setIsFormOpen(false);
    setEditingRecord(null);
    setViewingPdfRecord(null);
    setDeleteTarget(null);
    setIsFilterDrawerOpen(false);
    setIsSupabaseModalOpen(false);
    setIsSecurityModalOpen(false);
    setIsIocMonitoringOpen(false);
    setSecurityState(null);
    setCases([]);

    if (isIdleTimeout) {
      showToast(
        'Session Timed Out',
        'Signed out automatically after 30 minutes of inactivity.',
        'warning'
      );
    } else {
      showToast('Signed Out', 'You have been signed out of the CCPS Terminal.', 'info');
    }
  }, [isCloudConnected, showToast]);

  const handleLogout = () => {
    void performLogout(false);
  };

  useIdleLogout({
    isAuthenticated,
    onIdleLogout: () => {
      void performLogout(true);
    },
    onIdleWarning: () => {
      showToast(
        'Session Expiring Soon',
        'No activity detected. You will be signed out in 1 minute.',
        'warning'
      );
    },
  });

  const isAdminUser = Boolean(securityState?.isAdmin);

  const refreshDriveQuota = useCallback(async () => {
    if (!isAdminUser) {
      setDriveQuota(null);
      return null;
    }
    const quota = await CaseService.getGoogleDriveQuota();
    setDriveQuota(quota);
    return quota;
  }, [isAdminUser]);

  // Initialize data and check connection
  const loadCases = useCallback(async () => {
    setIsLoading(true);
    try {
      // Clear legacy storage key if exists to ensure Caloocan CCPS data shows immediately
      if (localStorage.getItem('lexis_case_dossiers_v1')) {
        localStorage.removeItem('lexis_case_dossiers_v1');
      }

      const conn = await CaseService.initConnection();
      setIsCloudConnected(conn.isCloud);

      const [res, quota] = await Promise.all([
        CaseService.getCases(true),
        isAdminUser ? CaseService.getGoogleDriveQuota() : Promise.resolve(null),
      ]);
      setCases(res.cases);
      setDriveQuota(quota);
      if (isAdminUser && quota && quota.level !== 'ok') {
        const usedGb = (quota.usageBytes / 1024 ** 3).toFixed(2);
        const limitGb = (quota.limitBytes / 1024 ** 3).toFixed(2);
        showToast(
          quota.level === 'warning' ? 'Google Drive Storage Warning' : 'Google Drive Storage Critical',
          `${usedGb} GB of ${limitGb} GB used (${quota.percentUsed.toFixed(1)}%).`,
          quota.level === 'warning' ? 'warning' : 'error'
        );
      }
    } catch (err: unknown) {
      console.error(err);
      showToast('Data Error', 'Failed to load case records from Caloocan CPS storage.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast, isAdminUser]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    loadCases();

    // Cross-device Realtime Sync: reload docket automatically when any device creates or edits a case
    const unsubscribe = CaseService.subscribeToChanges(() => {
      loadCases();
    });

    return () => {
      unsubscribe();
    };
  }, [isAuthenticated, loadCases]);

  // Theme Toggle Effect with LocalStorage persistence
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    localStorage.setItem('ccps_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Keyboard shortcut: Press 'N' to open new CCPS case docket (only when authenticated)
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditingRecord(null);
        setIsFormOpen(true);
      }
      if (e.key === '/') {
        e.preventDefault();
        document.getElementById('case-search-input')?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthenticated]);

  // CRUD Operations Handlers
  const handleCreateOrUpdateCase = async (
    caseData: Partial<CaseRecord>,
    _newPdfs: PdfAttachment[]
  ) => {
    try {
      if (editingRecord) {
        const updated = await CaseService.updateCase(editingRecord.id, caseData);
        setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        showToast('Success', 'Case folder updated successfully.', 'success');
      } else {
        const created = await CaseService.createCase(
          caseData as Omit<CaseRecord, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>
        );
        setCases((prev) => [created, ...prev]);
        setSortField('created_at');
        setSortOrder('desc');
        setCurrentPage(1);
        showToast('Success', 'Case folder added successfully.', 'success');
      }
      setIsFormOpen(false);
      setEditingRecord(null);
      refreshDriveQuota();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast('Save Failed', msg, 'error');
      throw err;
    }
  };

  const canAccessCaseRecord = (c: CaseRecord) =>
    Boolean(securityState?.isAdmin || (securityState?.user?.id && c.created_by === securityState.user.id));

  const handleViewPdfRequest = (c: CaseRecord) => {
    if (!canAccessCaseRecord(c)) {
      showToast(
        'Permission Denied',
        'Only the user who uploaded this case folder or an Admin can view its PDF.',
        'error'
      );
      return;
    }
    setViewingPdfRecord(c);
  };

  const handleEditRequest = (c: CaseRecord) => {
    if (!canAccessCaseRecord(c)) {
      showToast(
        'Permission Denied',
        'Only the user who uploaded this case folder or an Admin can edit it.',
        'error'
      );
      return;
    }
    setEditingRecord(c);
    setIsFormOpen(true);
  };

  const handleDeleteRequest = (c: CaseRecord) => {
    if (!canAccessCaseRecord(c)) {
      showToast(
        'Permission Denied',
        'Only the user who uploaded this case folder or an Admin can delete it.',
        'error'
      );
      return;
    }
    setDeleteTarget(c);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      await CaseService.hardDeleteCase(deleteTarget.id);
      setCases((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      showToast('Success', 'Case folder deleted successfully.', 'success');
      refreshDriveQuota();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast('Deletion Failed', msg, 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleResetData = async () => {
    const initial = await CaseService.resetToSampleData();
    setCases(initial);
    showToast('CCPS Ledger Reset', 'Loaded official Caloocan City Police Station cases.', 'info');
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // Download single case folder uploaded PDF
  const handleExportCase = async (c: CaseRecord) => {
    if (!canAccessCaseRecord(c)) {
      showToast(
        'Permission Denied',
        'Only the user who uploaded this case folder or an Admin can download its PDF.',
        'error'
      );
      return;
    }

    const attachment = c.pdf_attachments?.[0];
    const fileName = attachment?.name || `${c.case_id}.pdf`;
    setDownloadProgress({
      caseId: c.case_id,
      fileName,
      transfer: {
        loadedBytes: 0,
        totalBytes: attachment?.size || 0,
        percent: 5,
        stage: 'preparing',
      },
    });

    try {
      const ok = await exportSingleCaseDocket(c, (transfer) => {
        setDownloadProgress({
          caseId: c.case_id,
          fileName,
          transfer,
        });
      });
      if (ok) {
        showToast('PDF Docket Downloaded', `Downloaded PDF Case Folder for ${c.case_id}.`, 'success');
      } else {
        showToast('Download Failed', 'Unable to download PDF file for this case.', 'error');
      }
    } finally {
      setDownloadProgress(null);
    }
  };

  const { iocOptions, iocCounts, rosterUploadedCount, rosterTotalCount, crimeOptions } = useMemo(() => {
    const counts: Record<string, number> = {};
    const rosterNames = CCPS_IOC_ROSTER.filter((name) => name !== 'Others');
    const optionSet = new Set<string>(rosterNames);
    const cirasBase = PNP_STANDARD_CRIMES.filter((name) => name !== 'OTHERS');
    const crimeSet = new Set<string>(cirasBase);

    for (const c of cases) {
      if (c.deleted_at) continue;

      if (c.title) {
        const titleParts = c.title
          .split(/\s*\|\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const rawTitle of titleParts) {
          const canonicalCrime =
            Array.from(crimeSet).find((opt) => opt.toLowerCase() === rawTitle.toLowerCase()) ||
            rawTitle;
          crimeSet.add(canonicalCrime);
        }
      }

      if (!c.ioc_name) continue;
      const parts = c.ioc_name
        .split(/[,;/]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const seenInCase = new Set<string>();

      for (const rawName of parts) {
        const canonical =
          Array.from(optionSet).find((opt) => opt.toLowerCase() === rawName.toLowerCase()) ||
          rawName;
        optionSet.add(canonical);
        if (!seenInCase.has(canonical)) {
          counts[canonical] = (counts[canonical] || 0) + 1;
          seenInCase.add(canonical);
        }
      }
    }

    const uploadedRosterCount = rosterNames.filter((name) => (counts[name] || 0) > 0).length;

    return {
      iocOptions: Array.from(optionSet),
      iocCounts: counts,
      rosterUploadedCount: uploadedRosterCount,
      rosterTotalCount: rosterNames.length,
      crimeOptions: [...Array.from(crimeSet), 'OTHERS'],
    };
  }, [cases]);

  const filteredCases = useMemo(() => {
    return cases
      .filter((c) => {
        if (c.deleted_at) return false;

        if (filters.searchQuery) {
          const q = filters.searchQuery.toLowerCase();
          const matches =
            c.case_id.toLowerCase().includes(q) ||
            (c.blotter_number && c.blotter_number.toLowerCase().includes(q)) ||
            c.title.toLowerCase().includes(q) ||
            c.victim_name.toLowerCase().includes(q) ||
            (c.suspect_name && c.suspect_name.toLowerCase().includes(q)) ||
            c.ioc_name.toLowerCase().includes(q) ||
            (c.case_stage && c.case_stage.toLowerCase().includes(q)) ||
            (c.crime_classification && c.crime_classification.toLowerCase().includes(q)) ||
            (c.modus && c.modus.toLowerCase().includes(q)) ||
            (c.barangay && c.barangay.toLowerCase().includes(q)) ||
            (c.summary && c.summary.toLowerCase().includes(q));
          if (!matches) return false;
        }

        if (filters.status !== 'All' && c.status !== filters.status) {
          return false;
        }

        if (filters.classification && filters.classification !== 'All') {
          if (c.crime_classification !== filters.classification) {
            return false;
          }
        }

        if (filters.modus && filters.modus !== 'All') {
          const caseModus = (c.modus || '').trim();
          if (!caseModus) return false;
          if (filters.modus === 'Others') {
            const isStandardModus = STANDARD_MODUS_OPTIONS.some(
              (m) => m.toLowerCase() === caseModus.toLowerCase()
            );
            if (isStandardModus) return false;
          } else if (caseModus.toLowerCase() !== filters.modus.trim().toLowerCase()) {
            return false;
          }
        }

        if (filters.ioc && filters.ioc !== 'All') {
          const targetIoc = filters.ioc.trim().toLowerCase();
          const caseIocs = (c.ioc_name || '')
            .split(/[,;/]+/)
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
          const matchesIoc =
            caseIocs.some((name) => name === targetIoc) ||
            (c.ioc_name || '').toLowerCase().includes(targetIoc);
          if (!matchesIoc) return false;
        }

        if (filters.category && filters.category !== 'All') {
          const titleUpper = (c.title || '').trim().toUpperCase();
          const categoryUpper = (c.category || '').trim().toUpperCase();
          const titleParts = titleUpper
            .split(/\s*\|\s*/)
            .map((s) => s.trim())
            .filter(Boolean);

          if (filters.category === 'OTHERS') {
            const hasOnlyStandard =
              titleParts.length > 0 &&
              titleParts.every((part) =>
                PNP_STANDARD_CRIMES.some(
                  (crime) => crime !== 'OTHERS' && crime.toUpperCase() === part
                )
              );
            if (hasOnlyStandard) return false;
          } else {
            const targetUpper = filters.category.trim().toUpperCase();
            const isTargetReckless = targetUpper.startsWith('RECKLESS IMPRUDENCE');

            if (isTargetReckless) {
              const matchesExactReckless =
                titleParts.some((part) => part === targetUpper) ||
                titleUpper === targetUpper ||
                categoryUpper === targetUpper;
              if (!matchesExactReckless) {
                return false;
              }
            } else {
              const matchesPart = titleParts.some(
                (part) => part === targetUpper || part.includes(targetUpper)
              );
              const matchesCategory = categoryUpper.includes(targetUpper);
              const matchesTitle = titleUpper.includes(targetUpper);
              if (!matchesPart && !matchesCategory && !matchesTitle) return false;
            }
          }
        }

        if (filters.dateFrom && c.date_committed < filters.dateFrom) {
          return false;
        }
        if (filters.dateTo && c.date_committed > filters.dateTo) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortField === 'created_at' || sortField === 'updated_at') {
          const timeA = Date.parse(a[sortField] || '') || 0;
          const timeB = Date.parse(b[sortField] || '') || 0;
          if (timeA !== timeB) {
            return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
          }
        } else {
          const valA: string = (a[sortField] || '').toString();
          const valB: string = (b[sortField] || '').toString();
          const cmp = sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
          if (cmp !== 0) {
            return cmp;
          }
        }

        const createdA = Date.parse(a.created_at || '') || 0;
        const createdB = Date.parse(b.created_at || '') || 0;
        return createdB - createdA;
      });
  }, [cases, filters, sortField, sortOrder]);

  // Pagination State (Default 10 rows per page)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Reset to page 1 whenever search or filter options change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  const totalPages = Math.max(1, Math.ceil(filteredCases.length / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);

  const paginatedCases = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredCases.slice(start, start + pageSize);
  }, [filteredCases, validCurrentPage, pageSize]);

  const nextCaseId = useMemo(() => CaseService.getNextCaseId(cases), [cases]);

  // Loading Screen while verifying session
  if (isAuthChecking) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-4 transition-colors duration-200 ${theme === 'dark' ? 'bg-[#0B0F17] text-white' : 'bg-[#F8FAFC] text-slate-800'
        }`}>
        <div className="w-24 h-24 rounded-full drop-shadow-2xl animate-pulse flex items-center justify-center mb-4">
          <img src="/folder.png" alt="CCPS Logo" className="w-full h-full object-contain" />
        </div>
        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">Initializing Caloocan City Police Station Terminal...</p>
      </div>
    );
  }

  // Login & MFA Gate if not fully authenticated (AAL2 + password changed)
  if (!isAuthenticated || !securityState) {
    return (
      <>
        <LoginPage
          theme={theme}
          onToggleTheme={toggleTheme}
          initialSecurityState={securityState}
          onLoginSuccess={(verifiedState) => {
            stampLastActivity();
            setSecurityState(verifiedState);
            showToast(
              'Access Granted',
              `Welcome to CCPS Terminal, ${verifiedState.displayName}.`,
              'success'
            );
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-300 relative overflow-x-clip ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-100 aurora-bg-dark' : 'bg-[#F8FAFC] text-slate-900 aurora-bg-light'
      }`}>
      {/* Subtle micro-dot pattern for tactical depth */}
      <div className="fixed inset-0 bg-mesh-pattern pointer-events-none opacity-40 dark:opacity-20" />

      {/* Ambient glowing light spheres for rich depth and executive presence */}
      <div className="fixed -top-24 -left-20 w-[45vw] h-[45vw] max-w-[550px] max-h-[550px] rounded-full bg-blue-500/10 dark:bg-blue-600/10 blur-[130px] pointer-events-none" />
      <div className="fixed top-[20%] -right-20 w-[40vw] h-[40vw] max-w-[500px] max-h-[500px] rounded-full bg-amber-500/10 dark:bg-amber-500/5 blur-[130px] pointer-events-none" />
      <div className="fixed -bottom-24 left-[20%] w-[45vw] h-[45vw] max-w-[550px] max-h-[550px] rounded-full bg-indigo-500/10 dark:bg-indigo-600/10 blur-[140px] pointer-events-none" />

      {/* Top CCPS Police Header */}
      <Navbar
        onNewCase={() => {
          setEditingRecord(null);
          setIsFormOpen(true);
        }}
        onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
        onOpenSecurityModal={() => setIsSecurityModalOpen(true)}
        onResetData={handleResetData}
        isCloudConnected={isCloudConnected}
        theme={theme}
        onToggleTheme={toggleTheme}
        totalCases={cases.length}
        userEmail={securityState.username || currentUserEmail}
        isAdmin={securityState.isAdmin}
        onLogout={handleLogout}
      />

      {/* Main CCPS Command Dashboard */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-5 relative z-10 pb-24 sm:pb-12">

        {/* Caloocan City Police Station Official Command Header Card */}
        <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#07173E] via-[#0B2A6F] to-[#113D99] border border-blue-900/60 dark:border-blue-800/70 shadow-xl shadow-blue-950/20 relative overflow-hidden mb-6">
          {/* Decorative official PNP Gold-Blue-Crimson top stripe */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500" />
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

          {/* Ambient subtle badge watermark */}
          <div className="absolute -right-8 -bottom-8 w-44 h-44 opacity-10 pointer-events-none">
            <img src="/folder.png" alt="" className="w-full h-full object-contain" />
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 relative z-10">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono uppercase bg-red-800/85 text-white border border-red-400/30 font-bold shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-white/90 animate-ping" />
                  PHILIPPINE NATIONAL POLICE
                </span>
                <span className="text-amber-300/60">•</span>
                <span className="text-[11px] font-mono font-bold text-amber-300 uppercase tracking-wider">
                  Northern Police District
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white drop-shadow-sm flex items-center gap-2 flex-wrap">
                <span>Caloocan City Police Station</span>
              </h1>
              <div className="mt-2 h-0.5 w-24 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-transparent" />

              <p className="text-xs sm:text-sm text-blue-100/90 mt-2 max-w-3xl leading-relaxed font-medium">
                Electronic Case Folder for Investigators-on-Case (IOC)
              </p>
            </div>

            {/* Station Quick Status & Hotkey Badge */}
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:gap-3 sm:flex-wrap">
              <div className="sm:order-1 flex items-center gap-2 sm:gap-2.5 px-2.5 py-2 sm:px-4 sm:py-2.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-xs shadow-inner min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                </span>
                <div className="min-w-0">
                  <span className="font-extrabold text-white text-[11px] sm:text-xs block leading-tight">Online</span>
                  <span className="text-[9.5px] sm:text-[10px] text-blue-100/80 font-mono block truncate">E-Case Folder System</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsIocMonitoringOpen(true)}
                className="sm:order-3 flex items-center gap-2 sm:gap-2.5 px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 active:scale-[0.98] backdrop-blur-md border border-amber-300/45 text-xs shadow-sm transition-all cursor-pointer min-w-0"
                title="View IOC upload compliance breakdown (Uploaded vs 0 Uploads)"
              >
                <Users className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="text-left min-w-0">
                  <span className="font-extrabold text-white text-[11px] sm:text-xs block leading-tight truncate">IOC Monitoring</span>
                  <span className="text-[9.5px] sm:text-[10px] text-amber-200 font-mono font-bold block truncate">
                    {rosterUploadedCount}/{rosterTotalCount} Uploaded
                  </span>
                </div>
              </button>

              {securityState.isAdmin && driveQuota && (
                <div
                  className={`col-span-2 sm:col-span-1 sm:order-2 flex items-center gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2 rounded-2xl backdrop-blur-md border text-xs shadow-inner ${
                    driveQuota.level === 'full' || driveQuota.level === 'critical'
                      ? 'bg-rose-950/60 border-rose-400/50'
                      : driveQuota.level === 'warning'
                      ? 'bg-amber-950/60 border-amber-400/50'
                      : 'bg-white/10 border-white/15'
                  }`}
                  title={`Google Drive Storage: ${(driveQuota.usageBytes / 1024 ** 3).toFixed(2)} GB used of ${(driveQuota.limitBytes / 1024 ** 3).toFixed(2)} GB`}
                >
                  <HardDrive
                    className={`w-4 h-4 shrink-0 ${
                      driveQuota.level === 'full' || driveQuota.level === 'critical'
                        ? 'text-rose-300'
                        : driveQuota.level === 'warning'
                        ? 'text-amber-300'
                        : 'text-amber-300'
                    }`}
                  />
                  <div className="flex-1 sm:flex-none min-w-[115px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white text-[11px]">
                        GDrive Storage
                      </span>
                      <span className="text-[10px] font-mono font-bold text-amber-300">
                        {driveQuota.percentUsed.toFixed(0)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden my-1">
                      <div
                        style={{ width: `${Math.min(100, Math.max(2, driveQuota.percentUsed))}%` }}
                        className={`h-full rounded-full transition-all ${
                          driveQuota.level === 'full' || driveQuota.level === 'critical'
                            ? 'bg-rose-400'
                            : driveQuota.level === 'warning'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                    </div>
                    <span className="text-[10px] text-blue-100/80 font-mono block">
                      {(driveQuota.usageBytes / 1024 ** 3).toFixed(2)} / {(driveQuota.limitBytes / 1024 ** 3).toFixed(1)} GB
                    </span>
                  </div>
                </div>
              )}

              <div className="hidden sm:flex sm:order-4 items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-400/15 backdrop-blur-md border border-amber-300/30 text-xs text-amber-100 font-medium">
                <span>New Case:</span>
                <kbd className="text-[10px] bg-amber-300 text-[#07173E] px-2 py-0.5 rounded-lg border border-amber-200 font-mono font-bold shadow-xs">
                  Press N
                </kbd>
              </div>
            </div>
          </div>
        </div>

        {/* Google Drive Storage Warning Banner (>= 80% used, Admin only) */}
        {securityState.isAdmin && driveQuota && driveQuota.level !== 'ok' && !isQuotaBannerDismissed && (
          <div
            className={`mb-5 rounded-2xl p-4 border shadow-sm flex items-start justify-between gap-3 animate-slide-down ${
              driveQuota.level === 'warning'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700/60 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  driveQuota.level === 'warning'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              />
              <div className="text-xs sm:text-sm leading-relaxed">
                <p className="font-extrabold">
                  {driveQuota.level === 'full'
                    ? 'Google Drive Storage Full (15GB Limit Reached)'
                    : driveQuota.level === 'critical'
                    ? 'CRITICAL: Google Drive Storage Halos Puno Na!'
                    : 'WARNING: Malapit Nang Mapuno ang 15GB Google Drive Storage'}
                </p>
                <p className="text-xs mt-0.5 opacity-90">
                  Used:{' '}
                  <span className="font-mono font-bold">
                    {(driveQuota.usageBytes / 1024 ** 3).toFixed(2)} GB / {(driveQuota.limitBytes / 1024 ** 3).toFixed(2)} GB ({driveQuota.percentUsed.toFixed(1)}%)
                  </span>{' '}
                  • Remaining:{' '}
                  <span className="font-mono font-bold">
                    {(driveQuota.remainingBytes / 1024 ** 3).toFixed(2)} GB
                  </span>
                  . Mag-empty ng Google Drive Trash, magbura ng lumang files, o mag-upgrade ng Google One storage bago tuluyang mapuno.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsQuotaBannerDismissed(true)}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label="Dismiss storage warning"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* CCPS KPI Metrics Summary Cards */}
        <MetricsCards
          cases={cases}
          activeStatus={filters.status}
          onSelectStatusFilter={(status) => setFilters((prev) => ({ ...prev, status }))}
        />

        {/* Filter & Search Controls */}
        <FilterBar
          filters={filters}
          onFilterChange={setFilters}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onOpenMobileDrawer={() => setIsFilterDrawerOpen(true)}
          iocOptions={iocOptions}
          iocCounts={iocCounts}
          crimeOptions={crimeOptions}
          statusCounts={{
            all: cases.filter((c) => !c.deleted_at).length,
            solved: cases.filter((c) => !c.deleted_at && c.status === 'Solved').length,
            cleared: cases.filter((c) => !c.deleted_at && c.status === 'Cleared').length,
            underInvestigation: cases.filter((c) => !c.deleted_at && c.status === 'Under Investigation').length,
            amicablySettled: cases.filter((c) => !c.deleted_at && c.status === 'Amicably Settled').length,
          }}
        />

        {/* Cases Presentation (Table or Grid View) */}
        {isLoading ? (
          <div className="p-16 text-center rounded-2xl bg-white/80 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 shadow-sm">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-500 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Loading Caloocan City Police Station Case Ledger...</p>
          </div>
        ) : viewMode === 'table' ? (
          <div className="hidden sm:block">
            <CaseTable
              cases={paginatedCases}
              onViewPdf={handleViewPdfRequest}
              onEditCase={handleEditRequest}
              onDeleteCase={handleDeleteRequest}
              onExportCase={handleExportCase}
              sortField={sortField}
              sortOrder={sortOrder}
              onSort={handleSort}
              currentUserId={securityState.user?.id}
              isAdmin={securityState.isAdmin}
            />
          </div>
        ) : null}

        {/* Mobile View or Card Grid View */}
        {(!isLoading && (viewMode === 'grid' || window.innerWidth < 640)) && (
          <div className={viewMode === 'table' ? 'sm:hidden' : ''}>
            <CaseGrid
              cases={paginatedCases}
              onViewPdf={handleViewPdfRequest}
              onEditCase={handleEditRequest}
              onDeleteCase={handleDeleteRequest}
              onExportCase={handleExportCase}
              currentUserId={securityState.user?.id}
              isAdmin={securityState.isAdmin}
            />
          </div>
        )}

        {/* Pagination Controls */}
        {!isLoading && filteredCases.length > 0 && (
          <Pagination
            currentPage={validCurrentPage}
            totalPages={totalPages}
            totalItems={filteredCases.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
          />
        )}

      </main>

      {/* Slim Professional CCPS Police Footer */}
      <Footer />

      {/* Mobile Bottom Navigation Bar */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-slate-800/90 px-6 py-2 flex items-center justify-around shadow-lg">
        <button
          onClick={() => {
            setFilters((prev) => ({ ...prev, status: 'All' }));
          }}
          className="flex flex-col items-center gap-1 min-h-[44px] min-w-[44px] justify-center text-xs text-blue-600 dark:text-blue-400 font-semibold cursor-pointer"
        >
          <FolderKanban className="w-5 h-5" />
          <span className="text-[10px] whitespace-nowrap">Case Folders</span>
        </button>

        <button
          onClick={() => {
            setEditingRecord(null);
            setIsFormOpen(true);
          }}
          className="flex items-center justify-center min-h-[44px] min-w-[44px] w-12 h-12 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/30 -mt-5 border-2 border-white dark:border-slate-950 cursor-pointer"
          aria-label="New CCPS Case"
        >
          <Plus className="w-6 h-6" />
        </button>

        <button
          onClick={() => setIsFilterDrawerOpen(true)}
          className="flex flex-col items-center gap-1 min-h-[44px] min-w-[44px] justify-center text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="text-[10px]">Filters</span>
        </button>

        {/* Cloud DB button commented out on mobile view as requested */}
        {/*
        <button
          onClick={() => setIsSupabaseModalOpen(true)}
          className="flex flex-col items-center gap-1 min-h-[44px] min-w-[44px] justify-center text-xs text-slate-400 hover:text-white"
        >
          <Database className="w-5 h-5" />
          <span className="text-[10px]">Cloud DB</span>
        </button>
        */}
      </div>

      {/* Case Form Modal (Create / Edit) */}
      <CaseFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingRecord(null);
        }}
        onSave={handleCreateOrUpdateCase}
        editRecord={editingRecord}
        nextCaseId={nextCaseId}
        driveQuota={securityState.isAdmin ? driveQuota : null}
      />

      {/* PDF Viewer Side-Drawer / Modal */}
      <PdfViewerModal
        isOpen={Boolean(viewingPdfRecord)}
        onClose={() => setViewingPdfRecord(null)}
        caseRecord={viewingPdfRecord}
      />

      {/* Delete Confirmation Modal */}
      <DeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        caseRecord={deleteTarget}
        isPermanent={filters.showDeleted}
      />

      {/* Mobile Filter Drawer */}
      <FilterDrawer
        isOpen={isFilterDrawerOpen}
        onClose={() => setIsFilterDrawerOpen(false)}
        filters={filters}
        onFilterChange={setFilters}
        iocOptions={iocOptions}
        iocCounts={iocCounts}
        crimeOptions={crimeOptions}
      />

      {/* Supabase Connection & SQL Setup Modal */}
      <SupabaseModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
        isCloudConnected={isCloudConnected}
        onRecheckConnection={loadCases}
        onSeedSampleData={handleResetData}
      />

      {/* Account & Security Modal (Change Password & Google Authenticator) */}
      <AccountSecurityModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        securityState={securityState}
        onSecurityUpdated={async () => {
          await refreshSecurityState();
        }}
        onNotify={showToast}
        onLogout={handleLogout}
      />

      {/* IOC Upload Monitoring & Compliance Modal */}
      <IocMonitoringModal
        isOpen={isIocMonitoringOpen}
        onClose={() => setIsIocMonitoringOpen(false)}
        cases={cases}
        isAdmin={securityState.isAdmin}
        onSelectIoc={(iocName) =>
          setFilters((prev) => ({
            ...prev,
            ioc: iocName,
          }))
        }
      />

      {/* Floating Download Progress Card */}
      {downloadProgress && (
        <div className="fixed bottom-20 sm:bottom-6 right-4 left-4 sm:left-auto sm:w-80 z-50 p-3.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-blue-200 dark:border-blue-700/60 shadow-2xl animate-slide-up">
          <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                <Download className="w-3.5 h-3.5 animate-bounce" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-slate-900 dark:text-white truncate">
                  {downloadProgress.transfer.stage === 'preparing'
                    ? 'Preparing Download...'
                    : 'Downloading PDF...'}
                </p>
                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {downloadProgress.fileName}
                </p>
              </div>
            </div>
            <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
              {downloadProgress.transfer.percent}%
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              style={{ width: `${downloadProgress.transfer.percent}%` }}
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 transition-all duration-150"
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1.5">
            <span>
              {formatFileSize(downloadProgress.transfer.loadedBytes)} /{' '}
              {formatFileSize(downloadProgress.transfer.totalBytes)}
            </span>
            <span>{downloadProgress.caseId}</span>
          </div>
        </div>
      )}

      {/* Stackable Animated Toast Container */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

    </div>
  );
};
export default App;
