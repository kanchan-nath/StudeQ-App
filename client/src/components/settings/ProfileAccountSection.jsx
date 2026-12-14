import { CheckCircle2, Download, Lock, LogOut } from "lucide-react";

export function ProfileSection({
  user,
  store,
  userName,
  initials,
  profileForm,
  setProfileForm,
  savingProfile,
  onSaveProfile,
}) {
  return (
    <form onSubmit={onSaveProfile} className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-6">
      <div className="flex items-center gap-4 pb-5 border-b border-[#e9e4d9]">
        <div className="w-16 h-16 rounded-2xl bg-[#1c1926] text-white text-xl font-bold flex items-center justify-center shrink-0">
          {initials}
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#1c1926]">{userName}</h2>
          <p className="text-xs text-[#686274]">{user?.email || "scholar@studeq.app"}</p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="text-[11px] font-code-mono px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6]">
              Level {store?.level || 1} · {store?.xp || 0} XP
            </span>
            <span className="text-[11px] font-code-mono px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669]">
              {store?.streakDays || 0}d Streak
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Full Name</span>
          <input
            type="text"
            value={profileForm.name}
            onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
            required
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Institution / University</span>
          <input
            type="text"
            placeholder="e.g., IIT Delhi, Stanford University"
            value={profileForm.institution}
            onChange={(e) => setProfileForm((p) => ({ ...p, institution: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Academic Level / Grade</span>
          <input
            type="text"
            placeholder="e.g., B.Tech CSE 3rd Year, Pre-Med"
            value={profileForm.grade}
            onChange={(e) => setProfileForm((p) => ({ ...p, grade: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Country / Region</span>
          <select
            value={profileForm.country}
            onChange={(e) => setProfileForm((p) => ({ ...p, country: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          >
            <option value="IN">India (INR ₹)</option>
            <option value="US">United States (USD $)</option>
            <option value="GB">United Kingdom (USD $)</option>
            <option value="CA">Canada (USD $)</option>
            <option value="AU">Australia (USD $)</option>
            <option value="SG">Singapore (USD $)</option>
          </select>
        </label>

        <label className="block space-y-1.5 md:col-span-2">
          <span className="text-xs font-semibold text-[#1c1926]">Primary Study Goal</span>
          <input
            type="text"
            placeholder="e.g., Ace GATE 2027, Master Organic Chemistry"
            value={profileForm.onboardingGoal}
            onChange={(e) => setProfileForm((p) => ({ ...p, onboardingGoal: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />
        </label>

        <label className="block space-y-1.5 md:col-span-2">
          <span className="text-xs font-semibold text-[#1c1926]">Bio</span>
          <textarea
            rows={3}
            placeholder="Share your subjects, exam targets, or research interests..."
            value={profileForm.bio}
            onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={savingProfile} className="btn-violet px-5 py-2.5 text-sm font-semibold">
          {savingProfile ? "Saving..." : "Save Profile Changes"}
        </button>
      </div>
    </form>
  );
}

export function AccountSecuritySection({
  user,
  passwordForm,
  setPasswordForm,
  savingPassword,
  onChangePassword,
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#1c1926]">Account Identity</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
            <p className="text-xs text-[#686274]">Email Address</p>
            <p className="text-sm font-semibold text-[#1c1926] mt-1">{user?.email || "scholar@studeq.app"}</p>
            <span
              className={`inline-flex items-center gap-1 mt-2 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                user?.emailVerified ? "bg-[#ecfdf5] text-[#059669]" : "bg-amber-50 text-amber-700"
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              {user?.emailVerified ? "Verified" : "Verification Pending"}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
            <p className="text-xs text-[#686274]">Authentication Method</p>
            <p className="text-sm font-semibold text-[#1c1926] mt-1">
              {user?.firebaseUid ? "Google / GitHub OAuth + Password" : "Email & Password"}
            </p>
            <p className="text-[11px] text-[#686274] mt-2">
              Email verification is required to unlock referral rewards.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={onChangePassword} className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#7c3aed]" />
          <h2 className="text-lg font-bold text-[#1c1926]">Change Password</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#1c1926]">Current Password</span>
            <input
              type="password"
              placeholder="Leave blank if OAuth-only"
              value={passwordForm.currentPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#1c1926]">New Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#1c1926]">Confirm New Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={passwordForm.confirmPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
          </label>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={savingPassword} className="btn-violet px-5 py-2.5 text-sm font-semibold">
            {savingPassword ? "Updating..." : "Update Password"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function PreferencesSection({
  profileForm,
  setProfileForm,
  setCurrency,
  savingProfile,
  onSaveProfile,
}) {
  return (
    <form onSubmit={onSaveProfile} className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#1c1926]">Study &amp; Display Preferences</h2>
        <p className="text-xs text-[#686274] mt-0.5">
          Personalize your default note style, Pomodoro focus length, billing currency, and reminders.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Preferred Billing Currency</span>
          <select
            value={profileForm.preferredCurrency}
            onChange={(e) => {
              setProfileForm((p) => ({ ...p, preferredCurrency: e.target.value }));
              setCurrency(e.target.value);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          >
            <option value="INR">Indian Rupee (INR ₹)</option>
            <option value="USD">US Dollar (USD $)</option>
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Default Note Format</span>
          <select
            value={profileForm.preferredFormat}
            onChange={(e) => setProfileForm((p) => ({ ...p, preferredFormat: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          >
            <option value="cornell">Cornell Study Notes</option>
            <option value="outline">Structured Outline</option>
            <option value="bullet">Concise Bullet Digest</option>
            <option value="bionic">Bionic Reading Mode</option>
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Daily Study Target (minutes)</span>
          <input
            type="number"
            min={15}
            max={480}
            value={profileForm.dailyMinutes}
            onChange={(e) => setProfileForm((p) => ({ ...p, dailyMinutes: Number(e.target.value) }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm font-code-mono"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#1c1926]">Pomodoro Focus Block (minutes)</span>
          <select
            value={profileForm.focusMinutes}
            onChange={(e) => setProfileForm((p) => ({ ...p, focusMinutes: Number(e.target.value) }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm font-code-mono"
          >
            {[15, 25, 45, 50, 60].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-3 pt-3 border-t border-[#e9e4d9]">
        <div>
          <p className="text-xs font-semibold text-[#1c1926]">Email Notifications &amp; Study Nudges</p>
          <p className="text-[11px] text-[#686274] mt-0.5">
            Security alerts (new device logins, suspicious activity, password changes) and GST billing receipts are always sent for account protection.
          </p>
        </div>
        {[
          { key: "notifyEmailDigest", label: "Weekly study digest, streak nudges & timetable exports" },
          { key: "notifyReferral", label: "Referral sign-ups & bonus credit reward alerts" },
          { key: "notifyCreditExpiry", label: "Expiring AI credits & prepaid plan renewal reminders" },
          { key: "notifyMarketing", label: "New StudeQ blog posts & study guide promotions" },
          { key: "notifyProductUpdates", label: "New feature releases & StudeQ product announcements" },
        ].map((item) => (
          <label key={item.key} className="flex items-center gap-3 text-sm text-[#3e3a47] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(profileForm[item.key])}
              onChange={(e) => setProfileForm((p) => ({ ...p, [item.key]: e.target.checked }))}
              className="rounded border-[#e9e4d9] text-[#7c3aed]"
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={savingProfile} className="btn-violet px-5 py-2.5 text-sm font-semibold">
          {savingProfile ? "Saving..." : "Save Preferences"}
        </button>
      </div>
    </form>
  );
}

export function PrivacySection({ exporting, onExportData, onLogout }) {
  return (
    <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
      <h2 className="text-lg font-bold text-[#1c1926]">Data Portability &amp; Privacy</h2>
      <p className="text-sm text-[#3e3a47]">
        Download a complete JSON snapshot of your StudeQ profile, credit buckets, transaction ledger, and referral history at any time. Peer email addresses are never shared in referral tracking.
      </p>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="button"
          onClick={onExportData}
          disabled={exporting}
          className="btn-violet px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          <span>{exporting ? "Preparing Export..." : "Export My Data (JSON)"}</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="px-5 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm font-semibold inline-flex items-center gap-2 hover:bg-red-100"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out of StudeQ</span>
        </button>
      </div>
    </div>
  );
}
