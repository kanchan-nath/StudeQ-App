import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  BellRing,
  BellOff,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Volume2,
  VolumeX,
  Trash2,
  CheckCheck,
  X,
  ArrowRight,
  Clock,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";

const formatRelativeTime = (isoOrDate) => {
  if (!isoOrDate) return "Just now";
  const ts = new Date(isoOrDate).getTime();
  if (Number.isNaN(ts)) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const getNotificationVisual = (type) => {
  if (type === "synthesis_completed" || type === "flashcard_completed") {
    return {
      icon: CheckCircle2,
      iconBg: "bg-[#ecfdf5] text-[#059669] border-emerald-200",
      accent: "border-l-[#059669]",
      label: "Ready",
    };
  }
  if (type === "synthesis_failed" || type === "flashcard_failed") {
    return {
      icon: AlertTriangle,
      iconBg: "bg-[#fffbeb] text-[#d97706] border-amber-200",
      accent: "border-l-[#d97706]",
      label: "Action Needed",
    };
  }
  return {
    icon: Sparkles,
    iconBg: "bg-[#efe9fd] text-[#7c3aed] border-[#d9ccf8]",
    accent: "border-l-[#7c3aed]",
    label: "Update",
  };
};

/**
 * Professional Workspace Notification Center (Desktop & Mobile).
 */
export default function NotificationCenter({ compact = false }) {
  const {
    notifications,
    unreadNotificationsCount,
    totalDueCards,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearNotifications,
    soundEnabled,
    toggleNotificationSound,
    pushPermission,
    requestBrowserNotifications,
  } = useWorkspace();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const containerRef = useRef(null);
  const navigate = useNavigate();

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filteredNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.read);
    }
    return notifications;
  }, [notifications, filter]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={compact ? "Mobile Notifications" : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        className={`relative rounded-xl bg-white border transition-colors ${
          open
            ? "border-[#7c3aed] bg-[#efe9fd]/40 text-[#5b21b6]"
            : "border-[#e9e4d9] text-[#3e3a47] hover:bg-[#f3efe6]"
        } ${compact ? "p-2" : "p-2"}`}
      >
        <Bell className="w-4 h-4" />
        {unreadNotificationsCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#7c3aed] text-white text-[10px] font-code-mono font-semibold inline-flex items-center justify-center ring-2 ring-white">
            {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Workspace Alerts"
          className="absolute right-0 mt-2 w-[min(92vw,390px)] bg-white border border-[#e9e4d9] rounded-2xl shadow-2xl overflow-hidden z-50 animate-fade-slide"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#fbfaf6] border-b border-[#e9e4d9] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#1c1926]">Workspace Alerts</h3>
              {unreadNotificationsCount > 0 && (
                <span className="text-[10px] font-code-mono font-semibold px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6]">
                  {unreadNotificationsCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={soundEnabled ? "Mute notification sounds" : "Enable notification sounds"}
                title={soundEnabled ? "Sounds on" : "Sounds muted"}
                onClick={toggleNotificationSound}
                className={`p-1.5 rounded-lg transition-colors ${
                  soundEnabled
                    ? "text-[#5b21b6] bg-[#efe9fd]/70 hover:bg-[#efe9fd]"
                    : "text-[#686274] hover:bg-[#f3efe6]"
                }`}
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#7c3aed] hover:bg-[#efe9fd]/70 transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
            </div>
          </div>

          {/* Filter Tabs + Push Status Strip */}
          <div className="px-4 py-2 border-b border-[#e9e4d9] flex items-center justify-between gap-2 bg-white">
            <div className="inline-flex items-center gap-1 bg-[#f3efe6] p-0.5 rounded-lg">
              {[
                { id: "all", label: `All (${notifications.length})` },
                { id: "unread", label: `Unread (${unreadNotificationsCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    filter === tab.id
                      ? "bg-white text-[#1c1926] shadow-xs"
                      : "text-[#686274] hover:text-[#1c1926]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {pushPermission === "granted" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#059669]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
                Push on
              </span>
            )}
            {(pushPermission === "default" || pushPermission === "dismissed") && (
              <button
                type="button"
                onClick={requestBrowserNotifications}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline"
              >
                <BellRing className="w-3 h-3" />
                Enable push
              </button>
            )}
            {pushPermission === "denied" && (
              <span
                className="inline-flex items-center gap-1 text-[11px] text-[#686274]"
                title="Allow notifications in your browser site settings to receive desktop alerts."
              >
                <BellOff className="w-3 h-3" />
                Blocked
              </span>
            )}
            {pushPermission === "insecure" && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#686274]">
                <BellOff className="w-3 h-3" />
                HTTPS required
              </span>
            )}
          </div>

          {/* Notification List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-[#f1ede3]">
            {filteredNotifications.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] mx-auto flex items-center justify-center text-[#686274]">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[#1c1926]">
                  {filter === "unread" ? "You're all caught up" : "No workspace alerts yet"}
                </p>
                <p className="text-[11px] text-[#686274]">
                  {filter === "unread"
                    ? "Every synthesis update and system alert has been read."
                    : "Completed syntheses, errors, and study reminders will appear here."}
                </p>
              </div>
            ) : (
              filteredNotifications.slice(0, 20).map((item) => {
                const itemId = item._id || item.id;
                const visual = getNotificationVisual(item.type);
                const Icon = visual.icon;
                const sourceTag = item.meta?.sourceType;

                return (
                  <div
                    key={itemId}
                    className={`group relative flex items-start gap-3 px-4 py-3 border-l-2 transition-colors ${
                      visual.accent
                    } ${item.read ? "bg-white hover:bg-[#fbfaf6]" : "bg-[#efe9fd]/35 hover:bg-[#efe9fd]/60"}`}
                  >
                    <span
                      className={`mt-0.5 w-8 h-8 rounded-xl border inline-flex items-center justify-center shrink-0 ${visual.iconBg}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead?.(itemId);
                        setOpen(false);
                        if (item.link) navigate(item.link);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-1.5">
                        {!item.read && (
                          <span
                            aria-label="Unread"
                            className="w-1.5 h-1.5 rounded-full bg-[#7c3aed] shrink-0"
                          />
                        )}
                        <p className="text-xs font-semibold text-[#1c1926] line-clamp-1">
                          {item.title}
                        </p>
                      </div>
                      <p className="text-[11px] text-[#3e3a47] line-clamp-2 mt-0.5 leading-relaxed">
                        {item.message}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 text-[10px] text-[#686274]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRelativeTime(item.createdAt)}
                        </span>
                        {sourceTag && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#f3efe6] text-[#3e3a47] font-code-mono">
                            {sourceTag}
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete notification ${item.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification?.(itemId);
                      }}
                      className="p-1 rounded-lg text-[#686274] opacity-70 hover:opacity-100 hover:bg-[#f3efe6] hover:text-[#1c1926] shrink-0 transition-opacity"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer: FSRS Status + Clear All */}
          <div className="px-4 py-3 bg-[#fbfaf6] border-t border-[#e9e4d9] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-[#3e3a47] truncate">
                <span className="font-semibold text-[#1c1926]">{totalDueCards}</span> FSRS flashcards due
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate("/flashcards");
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline mt-0.5"
              >
                Open FSRS Queue
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearNotifications}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#686274] hover:text-[#b91c1c] hover:bg-[#fef2f2] transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear all
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Fallback In-App Push Permission Card:
 * Shown ONLY on first visit to a private page if the browser blocked automatic
 * Notification.requestPermission() without a user click.
 */
export function NotificationPermissionPrompt() {
  const {
    showPushFallbackPrompt,
    requestBrowserNotifications,
    dismissPushFallbackPrompt,
  } = useWorkspace();

  if (!showPushFallbackPrompt) return null;

  return (
    <div
      role="region"
      aria-label="Enable Desktop Notifications"
      className="mb-4 px-4 py-3 rounded-xl bg-white border border-[#d9ccf8] shadow-xs flex flex-wrap items-center justify-between gap-3 animate-fade-slide"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-xl bg-[#efe9fd] text-[#7c3aed] inline-flex items-center justify-center shrink-0">
          <BellRing className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#1c1926]">
            Get notified when AI syntheses finish — even if you close this tab
          </p>
          <p className="text-[11px] text-[#686274]">
            Enable browser push alerts once. Your choice is saved so we won&apos;t ask again.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={dismissPushFallbackPrompt}
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#686274] hover:bg-[#f3efe6]"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={requestBrowserNotifications}
          className="btn-violet px-3.5 py-1.5 text-xs"
        >
          Enable Alerts
        </button>
      </div>
    </div>
  );
}
