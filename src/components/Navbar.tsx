import React from 'react';
import {
  Plus,
  BadgeCheck,
  LogOut,
  UserCheck,
  ShieldCheck,
  Sun,
  Moon
} from 'lucide-react';

interface NavbarProps {
  onNewCase: () => void;
  onOpenSupabaseModal: () => void;
  onOpenSecurityModal?: () => void;
  onResetData: () => void;
  isCloudConnected: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  totalCases: number;
  userEmail?: string | null;
  isAdmin?: boolean;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onNewCase,
  onOpenSecurityModal,
  theme,
  onToggleTheme,
  userEmail,
  isAdmin = false,
  onLogout,
}) => {
  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 w-full border-b border-slate-200/90 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/90 backdrop-blur-xl transition-all shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between min-h-[64px] sm:min-h-[72px] py-2 sm:py-2.5 gap-2 sm:gap-3">

          {/* PNP Caloocan City Police Station Official Identity */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="relative flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-white border-2 border-amber-400 dark:border-amber-500/80 shadow-md shadow-amber-500/10 p-1 sm:p-1.5 overflow-hidden shrink-0">
              <img
                src="/folder.png"
                alt="CCPS Case Folder Icon"
                className="w-full h-full object-contain"
              />
              <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 sm:w-3 sm:h-3 bg-emerald-500 border-2 border-white dark:border-slate-950 rounded-full" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-xs sm:text-base tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                  CALOOCAN CITY POLICE STATION
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-50 to-orange-50 text-amber-900 border border-amber-300 dark:from-amber-950/60 dark:to-orange-950/60 dark:text-amber-300 dark:border-amber-700/60 font-bold shadow-xs">
                  <BadgeCheck className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  PNP-NPD • IOC
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                E-Case Folder
              </p>
            </div>
          </div>

          {/* Right Action Tools */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* User Account & Security Settings */}
            {userEmail && (
              <button
                type="button"
                onClick={onOpenSecurityModal}
                title="Account & Security (Change Password / Google Authenticator)"
                className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 sm:py-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-900/90 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="hidden md:inline font-mono text-[11px] text-slate-700 dark:text-slate-300 max-w-[140px] truncate" title={userEmail}>
                  {userEmail}
                </span>
                {isAdmin && (
                  <span className="text-[9px] font-mono font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-700">
                    ADMIN
                  </span>
                )}
                <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 hidden md:inline shrink-0" />
              </button>
            )}

            {/* Theme Toggle Button (Light / Dark) */}
            <button
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              aria-label="Toggle theme mode"
              className="p-2 sm:p-2.5 rounded-xl text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/90 border border-slate-200/90 dark:text-slate-400 dark:hover:text-amber-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-800 transition-all flex items-center justify-center cursor-pointer shadow-xs active:scale-95"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            {/* Create Case Button (hidden on mobile where bottom floating + button is shown) */}
            <button
              onClick={onNewCase}
              className="hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 active:scale-95 transition-all shadow-lg shadow-blue-500/25 border border-blue-400/30 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Case Folder</span>
              <kbd className="hidden lg:inline-flex text-[10px] bg-white/20 px-1.5 py-0.5 rounded font-mono ml-0.5">N</kbd>
            </button>

            {/* Logout Button */}
            {onLogout && (
              <button
                onClick={onLogout}
                title="Sign out of CCPS Terminal"
                aria-label="Sign Out"
                className="p-2 sm:p-2.5 rounded-xl text-rose-600 bg-rose-50/80 hover:bg-rose-100 border border-rose-200 dark:text-rose-400 dark:bg-rose-950/30 dark:hover:bg-rose-950/60 dark:border-rose-900/60 transition-colors cursor-pointer shadow-xs active:scale-95"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>

        </div>
      </div>
    </header>
    {/* Matching spacer so page content is not hidden beneath fixed navbar */}
    <div className="min-h-[64px] sm:min-h-[72px] w-full shrink-0" aria-hidden="true" />
  </>
  );
};
