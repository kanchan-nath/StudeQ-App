import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useUser from "../ContextApi/useUser.js";
import useWorkspace from "../ContextApi/useWorkspace.js";
import logout from "../lib/logout.js";
import { disConnectSocket } from "../lib/socket.js";
import {
  updateUserProfileApi,
  updateUserPasswordApi,
  exportUserDataApi,
  fetchActiveSessionsApi,
  revokeSessionApi,
  revokeAllSessionsApi,
  sendBlogBroadcastApi,
  sendFeatureBroadcastApi,
} from "../lib/settingsApi.js";
import useBillingState from "./useBillingState.js";

export default function useSettingsHub() {
  const navigate = useNavigate();
  const { user, setUser } = useUser();
  const { store, setStore } = useWorkspace();

  const [banner, setBanner] = useState(null);
  const showBanner = useCallback((type, text) => setBanner({ type, text }), []);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    bio: user?.bio || "",
    institution: user?.institution || "",
    grade: user?.grade || "",
    onboardingGoal: user?.onboardingGoal || store?.preferences?.goal || "",
    preferredFormat: user?.preferredFormat || store?.preferences?.preferredFormat || "cornell",
    country: user?.country || "IN",
    preferredCurrency: user?.preferredCurrency || (user?.country === "IN" ? "INR" : "USD"),
    dailyMinutes: Number(user?.dailyMinutes || store?.preferences?.dailyMinutesGoal || 45),
    focusMinutes: Number(user?.focusMinutes || 25),
    notifyEmailDigest: user?.notifyEmailDigest !== false,
    notifyReferral: user?.notifyReferral !== false,
    notifyCreditExpiry: user?.notifyCreditExpiry !== false,
    notifyMarketing: user?.notifyMarketing !== false,
    notifyProductUpdates: user?.notifyProductUpdates !== false,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportedPreview, setExportedPreview] = useState(null);

  // Active Devices / Sessions state
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState("");
  const [revokingAll, setRevokingAll] = useState(false);

  // Admin Broadcasts state
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const billing = useBillingState({
    user,
    store,
    setStore,
    country: profileForm.country,
    showBanner,
    setBanner,
  });

  const handleRefreshSessions = useCallback(async () => {
    if (store?.isTrialMode) {
      setSessions([
        {
          id: "trial-local",
          deviceName: "Current Browser (Trial Mode)",
          browser: "Web",
          os: "Local",
          deviceType: "desktop",
          ipAddress: "127.0.0.1",
          lastActiveAt: new Date().toISOString(),
          isCurrent: true,
        },
      ]);
      return;
    }
    setLoadingSessions(true);
    try {
      const res = await fetchActiveSessionsApi();
      if (res.ok && Array.isArray(res.data?.sessions)) {
        setSessions(res.data.sessions);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingSessions(false);
    }
  }, [store?.isTrialMode]);

  useEffect(() => {
    handleRefreshSessions();
  }, [handleRefreshSessions]);

  const handleRevokeSession = async (sessionId) => {
    setRevokingSessionId(sessionId);
    setBanner(null);
    try {
      const res = await revokeSessionApi(sessionId);
      if (!res.ok) {
        showBanner("error", res.message || "Could not sign out that device.");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showBanner("success", "Device signed out immediately.");
    } catch {
      showBanner("error", "Network error while signing out device.");
    } finally {
      setRevokingSessionId("");
    }
  };

  const handleRevokeAllSessions = async (includeCurrent = false) => {
    setRevokingAll(true);
    setBanner(null);
    try {
      const res = await revokeAllSessionsApi(includeCurrent);
      if (!res.ok) {
        showBanner("error", res.message || "Could not sign out all devices.");
        return;
      }
      if (includeCurrent) {
        disConnectSocket?.();
        setUser?.(null);
        navigate("/login");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      showBanner(
        "success",
        `Signed out ${res.data?.revokedCount ?? 0} other device(s) and sent a security confirmation email.`
      );
    } catch {
      showBanner("error", "Network error while revoking sessions.");
    } finally {
      setRevokingAll(false);
    }
  };

  const handleSendBlogBroadcast = async (payload) => {
    setSendingBroadcast(true);
    setBanner(null);
    try {
      const res = await sendBlogBroadcastApi(payload);
      if (!res.ok) {
        showBanner("error", res.message || "Failed to send blog announcement.");
        return;
      }
      showBanner("success", res.message || "Blog announcement dispatched.");
    } catch {
      showBanner("error", "Network error while sending blog broadcast.");
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleSendFeatureBroadcast = async (payload) => {
    setSendingBroadcast(true);
    setBanner(null);
    try {
      const res = await sendFeatureBroadcastApi(payload);
      if (!res.ok) {
        showBanner("error", res.message || "Failed to send feature announcement.");
        return;
      }
      showBanner("success", res.message || "Feature announcement dispatched.");
    } catch {
      showBanner("error", "Network error while sending feature broadcast.");
    } finally {
      setSendingBroadcast(false);
    }
  };

  const userName = profileForm.name || user?.name || "Student";
  const initials =
    userName
      .split(" ")
      .filter(Boolean)
      .map((s) => s[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "ST";

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setBanner(null);
    try {
      if (store?.isTrialMode) {
        setUser((prev) => ({ ...(prev || {}), ...profileForm }));
        setStore((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            goal: profileForm.onboardingGoal,
            dailyMinutesGoal: Number(profileForm.dailyMinutes),
            preferredFormat: profileForm.preferredFormat,
          },
        }));
        showBanner("success", "Profile & preferences updated locally in Trial Mode.");
        return;
      }
      const res = await updateUserProfileApi(profileForm);
      if (!res.ok) {
        showBanner("error", res.message || "Failed to update profile.");
        return;
      }
      if (res.data) {
        setUser((prev) => ({ ...(prev || {}), ...(res.data.user || res.data) }));
        const nextCurrency = (res.data.user || res.data).preferredCurrency;
        if (nextCurrency) billing.setCurrency(nextCurrency);
      }
      setStore((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          goal: profileForm.onboardingGoal,
          dailyMinutesGoal: Number(profileForm.dailyMinutes),
          preferredFormat: profileForm.preferredFormat,
        },
      }));
      showBanner("success", "Your profile and email preferences have been saved.");
    } catch {
      showBanner("error", "Network error while saving profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setBanner(null);
    if (passwordForm.newPassword.length < 8) {
      showBanner("error", "New password must be at least 8 characters.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showBanner("error", "New passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await updateUserPasswordApi({
        currentPassword: passwordForm.currentPassword || undefined,
        newPassword: passwordForm.newPassword,
      });
      if (!res.ok) {
        showBanner("error", res.message || "Could not update password.");
        return;
      }
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      showBanner("success", "Password updated securely. A confirmation email has been sent.");
    } catch {
      showBanner("error", "Network error while updating password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Ignore in headless test environments
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 2000);
  };

  const handleExportData = async () => {
    setExporting(true);
    setBanner(null);
    try {
      let dataToExport = { exportedAt: new Date().toISOString(), profile: profileForm, quota: store?.quota };
      if (!store?.isTrialMode) {
        const res = await exportUserDataApi();
        if (res.ok && res.data) dataToExport = res.data;
      }
      setExportedPreview(JSON.stringify(dataToExport, null, 2));
      showBanner("success", "Your StudeQ data export snapshot is ready below.");
    } catch {
      showBanner("error", "Could not export account data.");
    } finally {
      setExporting(false);
    }
  };

  const handleLogout = async () => {
    disConnectSocket?.();
    await logout?.(setUser);
    navigate("/login");
  };

  return {
    ...billing,
    user,
    store,
    banner,
    setBanner,
    profileForm,
    setProfileForm,
    savingProfile,
    passwordForm,
    setPasswordForm,
    savingPassword,
    userName,
    initials,
    copiedKey,
    exporting,
    exportedPreview,
    sessions,
    loadingSessions,
    revokingSessionId,
    revokingAll,
    sendingBroadcast,
    handleRefreshSessions,
    handleRevokeSession,
    handleRevokeAllSessions,
    handleSendBlogBroadcast,
    handleSendFeatureBroadcast,
    handleSaveProfile,
    handleChangePassword,
    handleCopy,
    handleExportData,
    handleLogout,
  };
}
