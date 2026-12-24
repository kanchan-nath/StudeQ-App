import { useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  User,
  Shield,
  MonitorSmartphone,
  Coins,
  Gift,
  CreditCard,
  Sliders,
  Megaphone,
  Download,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import useSettingsHub from "../../hooks/useSettingsHub.js";
import {
  CreditsLedgerPanel,
  BillingPlansPanel,
} from "../../components/settings/BillingCreditsSection.jsx";
import ReferralsSection from "../../components/settings/ReferralsSection.jsx";
import {
  ProfileSection,
  AccountSecuritySection,
  PreferencesSection,
  PrivacySection,
} from "../../components/settings/ProfileAccountSection.jsx";
<<<<<<< HEAD
import AiMemoryRulesCard from "../../components/settings/AiMemoryRulesCard.jsx";
import LanguagePromoFeedbackCard from "../../components/settings/LanguagePromoFeedbackCard.jsx";
=======
import {
  ActiveDevicesSection,
  AdminBroadcastSection,
} from "../../components/settings/DevicesAndBroadcastsSection.jsx";
>>>>>>> feat/devices-broadcasts-sessions

const BASE_SECTIONS = [
  { id: "profile", label: "Profile", icon: User },
  { id: "account", label: "Account & Security", icon: Shield },
  { id: "devices", label: "Active Devices", icon: MonitorSmartphone },
  { id: "credits", label: "AI Credits & Ledger", icon: Coins },
  { id: "referrals", label: "Referrals & Rewards", icon: Gift },
  { id: "billing", label: "Billing & Credit Chart", icon: CreditCard },
  { id: "preferences", label: "Study Preferences", icon: Sliders },
  { id: "privacy", label: "Data & Privacy", icon: Download },
];

const SECTION_ALIASES = {
  security: "account",
  notifications: "preferences",
};

export default function SettingsHubPage({ defaultSection = "profile" }) {
  const { section: routeSection } = useParams();
  const navigate = useNavigate();
  const hub = useSettingsHub();
  const tabRefs = useRef({});

  const sections = useMemo(() => {
    if (hub.user?.isAdmin) {
      return [
        ...BASE_SECTIONS.slice(0, 7),
        { id: "broadcasts", label: "Email Broadcasts", icon: Megaphone },
        BASE_SECTIONS[7],
      ];
    }
    return BASE_SECTIONS;
  }, [hub.user?.isAdmin]);

  const activeSection = useMemo(() => {
<<<<<<< HEAD
    const raw = routeSection || defaultSection || "profile";
    const candidate = SECTION_ALIASES[raw] || raw;
    return SECTIONS.some((s) => s.id === candidate) ? candidate : "profile";
  }, [routeSection, defaultSection]);
=======
    const candidate = routeSection || defaultSection || "profile";
    return sections.some((s) => s.id === candidate) ? candidate : "profile";
  }, [routeSection, defaultSection, sections]);
>>>>>>> feat/devices-broadcasts-sessions

  useEffect(() => {
    tabRefs.current[activeSection]?.scrollIntoView?.({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [activeSection]);

  const setSection = (id) => navigate(`/settings/${id}`);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-code-mono uppercase tracking-wider text-[#7c3aed]">
            Account, Credits &amp; Billing Hub
          </p>
          <h1 className="text-2xl font-display font-bold text-[#1c1926] mt-0.5">
            Profile &amp; Workspace Settings
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#7c3aed]" />
            <span className="text-xs font-semibold text-[#1c1926]">
              <span className="font-code-mono text-[#7c3aed]">{hub.effTotal}</span> credits available
            </span>
          </div>
          <span className="px-3 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-code-mono font-semibold uppercase">
            {hub.effPlanId === "free" ? "Free Scholar" : `${hub.effPlanId} Plan`}
          </span>
        </div>
      </div>

      {hub.banner && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm ${
            hub.banner.type === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          <span className="flex items-center gap-2">
            {hub.banner.type === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{hub.banner.text}</span>
          </span>
          <button type="button" onClick={() => hub.setBanner(null)} className="text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
        <nav
          aria-label="Settings Sections"
          className="bg-white border border-[#e9e4d9] rounded-2xl p-2 flex lg:flex-col gap-1 overflow-x-auto"
        >
          {sections.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#7c3aed] text-white shadow-[0_2px_0_#5b21b6]"
                    : "text-[#3e3a47] hover:bg-[#efe9fd]/60 hover:text-[#1c1926]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-6 min-w-0">
          {activeSection === "profile" && (
            <ProfileSection
              user={hub.user}
              store={hub.store}
              userName={hub.userName}
              initials={hub.initials}
              profileForm={hub.profileForm}
              setProfileForm={hub.setProfileForm}
              savingProfile={hub.savingProfile}
              onSaveProfile={hub.handleSaveProfile}
            />
          )}

          {activeSection === "account" && (
            <AccountSecuritySection
              user={hub.user}
              passwordForm={hub.passwordForm}
              setPasswordForm={hub.setPasswordForm}
              savingPassword={hub.savingPassword}
              onChangePassword={hub.handleChangePassword}
            />
          )}

          {activeSection === "devices" && (
            <ActiveDevicesSection
              sessions={hub.sessions}
              loadingSessions={hub.loadingSessions}
              revokingSessionId={hub.revokingSessionId}
              revokingAll={hub.revokingAll}
              onRefreshSessions={hub.handleRefreshSessions}
              onRevokeSession={hub.handleRevokeSession}
              onRevokeAllSessions={hub.handleRevokeAllSessions}
            />
          )}

          {activeSection === "credits" && (
            <CreditsLedgerPanel
              effTotal={hub.effTotal}
              effDailyRem={hub.effDailyRem}
              effDailyLimit={hub.effDailyLimit}
              effBonus={hub.effBonus}
              effBuckets={hub.effBuckets}
              utcCountdown={hub.utcCountdown}
              ledger={hub.ledger}
              ledgerFilter={hub.ledgerFilter}
              setLedgerFilter={hub.setLedgerFilter}
              onOpenBilling={() => setSection("billing")}
            />
          )}

          {activeSection === "referrals" && (
            <ReferralsSection
              shareUrl={hub.shareUrl}
              effReferralCode={hub.effReferralCode}
              copiedKey={hub.copiedKey}
              onCopy={hub.handleCopy}
              referralData={hub.referralData}
              claimCode={hub.claimCode}
              setClaimCode={hub.setClaimCode}
              claimingCode={hub.claimingCode}
              onClaimReferral={hub.handleClaimReferral}
            />
          )}

          {activeSection === "billing" && (
            <BillingPlansPanel
              currency={hub.currency}
              setCurrency={hub.setCurrency}
              billingCycle={hub.billingCycle}
              setBillingCycle={hub.setBillingCycle}
              couponCode={hub.couponCode}
              setCouponCode={hub.setCouponCode}
              couponValid={hub.couponValid}
              plans={hub.plans}
              topupPacks={hub.topupPacks}
              featureChart={hub.featureChart}
              effPlanId={hub.effPlanId}
              checkingOutId={hub.checkingOutId}
              gstRatePercent={hub.gstRatePercent}
              razorpayMode={hub.razorpayMode}
              paypalEnabled={hub.paypalEnabled}
              payments={hub.payments}
              pendingOrder={hub.pendingOrder}
              reconcilingOrderId={hub.reconcilingOrderId}
              usdComingSoonModal={hub.usdComingSoonModal}
              setUsdComingSoonModal={hub.setUsdComingSoonModal}
              onCheckout={hub.handleCheckout}
              onReconcileOrder={hub.handleReconcileOrder}
            />
          )}

          {activeSection === "preferences" && (
            <div className="space-y-6">
              <PreferencesSection
                profileForm={hub.profileForm}
                setProfileForm={hub.setProfileForm}
                setCurrency={hub.setCurrency}
                savingProfile={hub.savingProfile}
                onSaveProfile={hub.handleSaveProfile}
              />
              <AiMemoryRulesCard />
              <LanguagePromoFeedbackCard />
            </div>
          )}

          {activeSection === "broadcasts" && hub.user?.isAdmin && (
            <AdminBroadcastSection
              sendingBroadcast={hub.sendingBroadcast}
              onSendBlogBroadcast={hub.handleSendBlogBroadcast}
              onSendFeatureBroadcast={hub.handleSendFeatureBroadcast}
            />
          )}

          {activeSection === "privacy" && (
            <div className="space-y-4">
              <PrivacySection
                exporting={hub.exporting}
                onExportData={hub.handleExportData}
                onLogout={hub.handleLogout}
              />
              {hub.exportedPreview && (
                <div className="bg-white border border-[#e9e4d9] rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1c1926]">JSON Export Snapshot</span>
                    <button
                      type="button"
                      onClick={() => hub.handleCopy(hub.exportedPreview, "export")}
                      className="text-xs font-semibold text-[#7c3aed] hover:underline"
                    >
                      {hub.copiedKey === "export" ? "Copied JSON!" : "Copy JSON"}
                    </button>
                  </div>
                  <pre className="text-[11px] font-code-mono bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3 max-h-60 overflow-auto text-[#3e3a47]">
                    {hub.exportedPreview}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
