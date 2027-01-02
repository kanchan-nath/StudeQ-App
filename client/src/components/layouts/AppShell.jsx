import { useState, useMemo, useEffect } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  FileText,
  HelpCircle,
  Layers,
  BookOpenCheck,
  Headphones,
  Users,
  Calendar,
  ListChecks,
  BarChart3,
  Plus,
  Search,
  Timer,
  Flame,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Settings,
  Home,
} from "lucide-react";
import useUser from "../../ContextApi/useUser.js";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import logout from "../../lib/logout.js";
import { disConnectSocket } from "../../lib/socket.js";
import { formatTimerSeconds } from "../../lib/workspaceEngine.js";
import {
  CaptureCommandModal,
  SynthesisMotionOverlay,
  SynthesisToastBanner,
  PaywallModal,
  GlobalErrorBanner,
} from "../workspace/StateOverlays.jsx";
import NotificationCenter, { NotificationPermissionPrompt } from "../workspace/NotificationCenter.jsx";
import UnifiedBrandLogo from "../BrandLogo.jsx";
import { APP_VERSION_TAG } from "../../lib/appVersion.js";

export function BrandLogo({ compact = false, size = "md", theme = "light" }) {
  return (
    <UnifiedBrandLogo
      to="/dashboard"
      compact={compact}
      size={size}
      theme={theme}
    />
  );
}

export default function AppShell() {
  const { user, setUser } = useUser();
  const {
    store,
    activeCourse,
    setActiveCourse,
    totalDueCards,
    openCaptureModal,
    setPaywallState,
    timerSeconds,
    timerRunning,
    toggleTimer,
  } = useWorkspace();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const isBattleArena = location.pathname.includes("/battle");

  const coreNav = useMemo(
    () => [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/notes", label: "Notes & Maps", icon: FileText },
      { to: "/quizzes", label: "Quizzes", icon: HelpCircle },
      { to: "/flashcards", label: "Flashcards", icon: Layers, badge: totalDueCards > 0 ? `${totalDueCards} due` : null },
      { to: "/rag", label: "RAG Notebook", icon: BookOpenCheck },
      { to: "/podcasts", label: "Audio Podcasts", icon: Headphones },
      { to: "/rooms", label: "Study Rooms", icon: Users },
    ],
    [totalDueCards]
  );

  const planningNav = useMemo(
    () => [
      { to: "/timetable", label: "Timetable", icon: Calendar },
      { to: "/exam-plan", label: "Exam Plan & Tasks", icon: ListChecks },
      { to: "/analytics", label: "Analytics & Citations", icon: BarChart3 },
    ],
    []
  );

  const mobileTabs = [
    { to: "/dashboard", label: "Home", icon: Home },
    { to: "/notes", label: "Notes", icon: FileText },
    { to: "/quizzes", label: "Quiz", icon: HelpCircle },
    { to: "/flashcards", label: "Cards", icon: Layers },
    { to: "/rag", label: "RAG", icon: BookOpenCheck },
  ];

  const pageTitle = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith("/notes")) return "Notes & Maps";
    if (p.startsWith("/quiz")) return "Quizzes";
    if (p.startsWith("/flashcards")) return "Flashcards";
    if (p.startsWith("/rag") || p.startsWith("/notebook")) return "RAG Notebook";
    if (p.startsWith("/podcasts")) return "Audio Podcasts";
    if (p.includes("/battle")) return "Live Quiz Battle";
    if (p.startsWith("/rooms") || p.startsWith("/study-room")) return "Study Rooms";
    if (p.startsWith("/timetable") || p.startsWith("/time-table")) return "Timetable";
    if (p.startsWith("/exam-plan") || p.startsWith("/event-scheduling") || p.startsWith("/scheduler")) return "Exam Plan & Tasks";
    if (p.startsWith("/analytics")) return "Analytics & Citations";
    if (p.startsWith("/settings/credits")) return "AI Credits & Ledger";
    if (p.startsWith("/settings/referrals")) return "Referrals & Rewards";
    if (p.startsWith("/settings/billing") || p.startsWith("/upgrade")) return "Billing & Plans";
    if (p.startsWith("/settings")) return "Profile & Settings";
    if (p.startsWith("/capture") || p.startsWith("/search")) return "Capture & Search";
    if (p.startsWith("/onboarding")) return "Onboarding";
    if (p.startsWith("/error-studio")) return "Diagnostics & Recovery";
    return "Dashboard";
  }, [location.pathname]);

  const userName = user?.name || "Student";
  const initials =
    userName
      .split(" ")
      .filter(Boolean)
      .map((s) => s[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "ST";

  const handleLogout = async () => {
    disConnectSocket?.();
    await logout?.(setUser);
    navigate("/login");
  };

  const dailyLimit = Number(store.quota?.dailyLimit ?? store.quota?.quizzesLimit ?? 15);
  const dailyRemaining = Number(store.quota?.dailyRemaining ?? Math.max(0, dailyLimit - Number(store.quota?.quizzesUsed || 0)));
  const bonusCredits = Number(store.quota?.bonusCredits ?? 0);
  const totalCredits = Number(store.quota?.totalCredits ?? (dailyRemaining + bonusCredits));
  const dailyRemainingPct = Math.min(100, Math.round((dailyRemaining / Math.max(1, dailyLimit)) * 100));

  return (
    <div className="min-h-screen flex bg-[#fbfaf6] text-[#3e3a47]">
      {/* Desktop Collapsible Sidebar (hidden in full-screen Quiz Battle arena) */}
      {!isBattleArena && (
        <aside
          aria-label="Workspace Sidebar"
          className={`hidden md:flex flex-col shrink-0 bg-white border-r border-[#e9e4d9] transition-all duration-200 sticky top-0 h-screen ${
            sidebarCollapsed ? "w-[74px]" : "w-[240px]"
          }`}
        >
          <div className="h-14 px-4 flex items-center justify-between border-b border-[#e9e4d9]">
            <BrandLogo compact={sidebarCollapsed} />
            <button
              type="button"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <div className="p-3 space-y-3">
            <button
              type="button"
              onClick={() => openCaptureModal("capture")}
              className="btn-violet w-full py-2 px-3 text-sm inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>New Session</span>}
            </button>

            {!sidebarCollapsed && (
              <label className="block">
                <span className="sr-only">Active Course Filter</span>
                <select
                  aria-label="Course Filter"
                  value={activeCourse}
                  onChange={(e) => setActiveCourse(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-medium text-[#1c1926]"
                >
                  <option value="All Courses">All Courses</option>
                  {(store.preferences?.courses || []).map((course) => (
                    <option key={course} value={course}>
                      {course}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <nav aria-label="Primary Workspace Navigation" className="flex-1 px-2.5 pb-3 space-y-1 overflow-y-auto">
            {coreNav.map(({ to, label, icon: Icon, badge }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#7c3aed] text-white shadow-[0_2px_0_#5b21b6]"
                      : "text-[#3e3a47] hover:bg-[#efe9fd]/60 hover:text-[#1c1926]"
                  }`
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{label}</span>}
                </span>
                {!sidebarCollapsed && badge && (
                  <span className="text-[11px] font-code-mono px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6]">
                    {badge}
                  </span>
                )}
              </NavLink>
            ))}

            {!sidebarCollapsed && (
              <p className="px-3 pt-2.5 pb-1 text-[11px] font-code-mono uppercase tracking-wider text-[#686274]">
                Planning
              </p>
            )}
            {planningNav.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#7c3aed] text-white shadow-[0_2px_0_#5b21b6]"
                      : "text-[#3e3a47] hover:bg-[#efe9fd]/60 hover:text-[#1c1926]"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{label}</span>}
              </NavLink>
            ))}
          </nav>

          {/* Bottom AI Credits Card + Profile */}
          <div className="p-2.5 border-t border-[#e9e4d9] space-y-2">
            {!sidebarCollapsed && (
              <div className="p-2.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <Link to="/settings/credits" className="font-semibold text-[#1c1926] hover:text-[#7c3aed]">
                    {store.quota.planId === "free" ? "Free Scholar" : `${store.quota.planId.toUpperCase()} Plan`}
                  </Link>
                  <span className="font-code-mono font-semibold text-[#7c3aed]">
                    {totalCredits} cr
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#e9e4d9] overflow-hidden">
                  <div className="h-full bg-[#7c3aed] rounded-full transition-all" style={{ width: `${dailyRemainingPct}%` }} />
                </div>
                <div className="flex items-center justify-between text-[11px] font-code-mono text-[#686274]">
                  <span>{dailyRemaining}/{dailyLimit} daily</span>
                  {bonusCredits > 0 ? (<span>+{bonusCredits} bonus</span>) : (<span>00:00 UTC</span>)}
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <Link
                    to="/settings/referrals"
                    className="text-[11px] font-semibold text-[#059669] hover:underline"
                  >
                    Refer +100 cr
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPaywallState({ open: true, reason: "Upgrade or grab a Top-Up Pack for more AI synthesis, RAG & audio podcast credits." })}
                    className="text-[11px] font-semibold text-[#7c3aed] hover:underline"
                  >
                    Upgrade →
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <Link to="/settings/profile" className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#1c1926] text-white text-xs font-semibold inline-flex items-center justify-center shrink-0">
                  {initials}
                </span>
                {!sidebarCollapsed && (
                  <span className="text-xs font-semibold text-[#1c1926] truncate">{userName}</span>
                )}
              </Link>
              {!sidebarCollapsed && (
                <div className="flex items-center gap-1">
                  <Link
                    to="/settings/profile"
                    aria-label="Profile and Settings"
                    className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
                  >
                    <Settings className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    aria-label="Sign out"
                    onClick={handleLogout}
                    className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Utility Top Bar */}
        <header className="hidden md:flex sticky top-0 z-30 h-14 md:px-4 lg:px-6 gap-2 items-center justify-between bg-[#fbfaf6]/90 backdrop-blur-md border-b border-[#e9e4d9]">
          <div className="flex items-center gap-2 text-sm min-w-0">
            {isBattleArena && <BrandLogo />}
            <span className="text-[#686274] shrink-0">StudeQ</span>
            <span className="text-[#686274] shrink-0">/</span>
            <span className="font-semibold text-[#1c1926] truncate">{pageTitle}</span>
          </div>

          <div className="flex items-center gap-1.5 lg:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openCaptureModal("search")}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-medium text-[#3e3a47] inline-flex items-center gap-2 hover:border-[#d9ccf8] whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-[#686274]" />
              <span>⌘K Search</span>
            </button>

            <button
              type="button"
              onClick={toggleTimer}
              aria-label="Toggle Focus Timer"
              className={`px-3 py-1.5 rounded-xl border text-xs font-code-mono font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                timerRunning
                  ? "bg-[#fff4cb] border-[#f59e0b] text-[#1c1926]"
                  : "bg-white border-[#e9e4d9] text-[#3e3a47]"
              }`}
            >
              <Timer className="w-3.5 h-3.5 text-[#d97706]" />
              <span>{formatTimerSeconds(timerSeconds)}<span className="hidden lg:inline"> Focus</span></span>
            </button>

            <span className="px-3 py-1.5 rounded-xl bg-[#ecfdf5] border border-emerald-200 text-xs font-semibold text-[#059669] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Flame className="w-3.5 h-3.5" />
              <span>{store.streakDays}d Streak</span>
            </span>

            <NotificationCenter />

            <Link
              to="/settings/credits"
              aria-label="AI Credits Balance"
              className="px-2.5 py-1.5 rounded-xl bg-[#efe9fd] border border-[#d9ccf8] text-xs font-code-mono font-semibold text-[#5b21b6] hover:bg-[#e4d7fb] whitespace-nowrap shrink-0"
            >
              {totalCredits} cr
            </Link>

            <Link
              to="/settings/profile"
              aria-label="User Profile"
              className="w-8 h-8 rounded-full bg-[#1c1926] text-white text-xs font-semibold inline-flex items-center justify-center shrink-0"
            >
              {initials}
            </Link>
          </div>
        </header>

        {/* Mobile Sticky Top Header */}
        <header className="md:hidden sticky top-0 z-30 h-14 px-2.5 sm:px-4 flex items-center justify-between gap-1.5 bg-[#fbfaf6]/95 backdrop-blur-md border-b border-[#e9e4d9]">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              className="shrink-0 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[#1c1926] hover:bg-[#f3efe6]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <BrandLogo size="sm" />
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTimer}
              aria-label="Mobile Focus Timer"
              className="shrink-0 px-2 sm:px-2.5 py-1.5 min-h-[36px] min-w-[36px] rounded-lg bg-white border border-[#e9e4d9] text-xs font-code-mono font-semibold text-[#1c1926] inline-flex items-center justify-center"
            >
              {timerRunning ? formatTimerSeconds(timerSeconds) : "25m"}
            </button>
            <button
              type="button"
              aria-label="Open Command Search"
              onClick={() => openCaptureModal("search")}
              className="shrink-0 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg bg-white border border-[#e9e4d9] text-[#3e3a47]"
            >
              <Search className="w-4 h-4" />
            </button>
            <NotificationCenter compact />
            <button
              type="button"
              aria-label="Quick Capture Session"
              onClick={() => openCaptureModal("capture")}
              className="shrink-0 w-9 h-9 min-w-[36px] min-h-[36px] rounded-lg bg-[#7c3aed] text-white inline-flex items-center justify-center shadow-[0_2px_0_#5b21b6]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mobile Slide-Out Drawer */}
        {drawerOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-[#1c1926]/40"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <div className="relative w-72 max-w-[82vw] bg-white h-full p-4 flex flex-col justify-between z-10 overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#e9e4d9]">
                  <BrandLogo />
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <select
                  aria-label="Mobile Course Filter"
                  value={activeCourse}
                  onChange={(e) => setActiveCourse(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-medium"
                >
                  <option value="All Courses">All Courses</option>
                  {(store.preferences?.courses || []).map((course) => (
                    <option key={course} value={course}>
                      {course}
                    </option>
                  ))}
                </select>

                <div className="space-y-1">
                  {[...coreNav, ...planningNav, { to: "/settings/billing", label: "Billing & Settings", icon: Settings }].map(
                    ({ to, label, icon: Icon }) => (
                      <NavLink
                        key={to}
                        to={to}
                        onClick={() => setDrawerOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium ${
                            isActive ? "bg-[#7c3aed] text-white" : "text-[#3e3a47] hover:bg-[#efe9fd]/60"
                          }`
                        }
                      >
                        <Icon className="w-4 h-4" />
                        <span>{label}</span>
                      </NavLink>
                    )
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full mt-4 py-2.5 px-3 rounded-xl border border-[#e9e4d9] text-sm font-medium text-[#1c1926] inline-flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Main Workspace Content + Global Banner + Synced Footer */}
        <main className="flex-1 px-4 md:px-8 pt-5 pb-24 md:pb-8 max-w-[1240px] w-full mx-auto">
          <NotificationPermissionPrompt />
          <GlobalErrorBanner />
          <Outlet />

          <footer className="mt-10 pt-5 border-t border-[#e9e4d9] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#686274]">
            <div className="inline-flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <UnifiedBrandLogo to="/dashboard" variant="mark" size="xs" testId="footer-brand-mark" />
              <span>StudeQ Workspace · © 2026 StudeQ Inc.</span>
              <span
                data-testid="app-version-tag"
                title={`StudeQ Workspace ${APP_VERSION_TAG}`}
                className="font-code-mono text-[10px] leading-none tracking-tight text-[#686274]/75 bg-[#f3efe6]/80 border border-[#e9e4d9] rounded px-1.5 py-0.5 select-all"
              >
                {APP_VERSION_TAG}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/error-studio" className="hover:text-[#1c1926]">
                Help &amp; Shortcuts
              </Link>
              <Link to="/onboarding" className="hover:text-[#1c1926]">
                Setup Wizard
              </Link>
              <Link to="/settings/billing" className="text-[#7c3aed] font-semibold hover:underline">
                Upgrade Plan
              </Link>
            </div>
          </footer>
        </main>

        {/* Mobile Fixed 5-Tab Bottom Navigation Bar */}
        {!isBattleArena && (
          <nav
            aria-label="Mobile Bottom Navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 min-h-[60px] h-auto py-1.5 pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-[#e9e4d9] grid grid-cols-5 items-center px-2"
          >
            {mobileTabs.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `min-h-[44px] py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                    isActive ? "text-[#7c3aed] font-semibold" : "text-[#686274]"
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>

      {/* Global Interactive Modals & Motion-Graphic Synthesis Overlay */}
      <CaptureCommandModal />
      <SynthesisMotionOverlay />
      <SynthesisToastBanner />
      <PaywallModal />
    </div>
  );
}
