import { Check, Copy, Gift, Share2 } from "lucide-react";

export default function ReferralsSection({
  shareUrl,
  effReferralCode,
  copiedKey,
  onCopy,
  referralData,
  claimCode,
  setClaimCode,
  claimingCode,
  onClaimReferral,
}) {
  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-br from-[#efe9fd] via-white to-[#fbfaf6] border border-[#d9ccf8] rounded-2xl p-6 space-y-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-code-mono font-semibold text-[#5b21b6] bg-white px-2.5 py-1 rounded-full border border-[#d9ccf8]">
            <Gift className="w-3.5 h-3.5" /> Two-Sided Referral Program
          </span>
          <h2 className="text-xl font-display font-bold text-[#1c1926] mt-2">
            Give +100 Credits, Get +100 Credits
          </h2>
          <p className="text-sm text-[#3e3a47] mt-1 max-w-2xl">
            Share your personal invite link. When a classmate signs up, verifies their email, and completes their first AI action, <strong>both of you instantly unlock +100 AI credits</strong> (valid 30 days). Up to 10 rewarded referrals per month.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            readOnly
            aria-label="Your Referral Link"
            value={shareUrl}
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#d9ccf8] bg-white text-xs font-code-mono text-[#1c1926]"
          />
          <button
            type="button"
            onClick={() => onCopy(shareUrl, "link")}
            className="btn-violet px-4 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            {copiedKey === "link" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedKey === "link" ? "Copied Link" : "Copy Invite Link"}</span>
          </button>
          <button
            type="button"
            onClick={() => onCopy(effReferralCode, "code")}
            className="px-4 py-2.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-code-mono font-semibold text-[#1c1926] hover:border-[#7c3aed]"
          >
            {copiedKey === "code" ? "Copied!" : effReferralCode}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Study smarter with me on StudeQ! Use my invite link for +100 bonus AI credits: ${shareUrl}`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-xs font-medium text-[#1c1926] hover:border-[#7c3aed] inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5 text-[#059669]" /> Share on WhatsApp
          </a>
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
              "Studying with StudeQ AI notes, quizzes & RAG notebooks. Join with my link for +100 free AI credits:"
            )}&url=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-xs font-medium text-[#1c1926] hover:border-[#7c3aed] inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5 text-[#7c3aed]" /> Share on X
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#e9e4d9] rounded-2xl p-5">
          <p className="text-xs text-[#686274]">Total Invited Peers</p>
          <p className="text-2xl font-code-mono font-bold text-[#1c1926] mt-1">
            {referralData?.stats?.totalInvited ?? 0}
          </p>
        </div>
        <div className="bg-white border border-[#e9e4d9] rounded-2xl p-5">
          <p className="text-xs text-[#686274]">Rewarded This Month</p>
          <p className="text-2xl font-code-mono font-bold text-[#7c3aed] mt-1">
            {referralData?.stats?.rewardedThisMonth ?? 0}
            <span className="text-sm font-normal text-[#686274]">
              /{referralData?.stats?.monthlyRewardCap ?? 10}
            </span>
          </p>
        </div>
        <div className="bg-white border border-[#e9e4d9] rounded-2xl p-5">
          <p className="text-xs text-[#686274]">Total Referral Credits Earned</p>
          <p className="text-2xl font-code-mono font-bold text-[#059669] mt-1">
            +{referralData?.stats?.totalCreditsEarned ?? 0} cr
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-3">
        <h3 className="text-base font-bold text-[#1c1926]">Who Referred You</h3>
        {referralData?.referredBy ? (
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-[#7c3aed] text-white text-xs font-bold inline-flex items-center justify-center">
                {referralData.referredBy.avatarInitials}
              </span>
              <div>
                <p className="text-sm font-semibold text-[#1c1926]">{referralData.referredBy.name}</p>
                <p className="text-xs text-[#686274]">
                  Status: {referralData.referredBy.status} · Code{" "}
                  {referralData.referredBy.referralCodeUsed || "applied"}
                </p>
              </div>
            </div>
            <span className="text-sm font-code-mono font-bold text-[#059669]">
              {referralData.referredBy.creditsReceived > 0
                ? `+${referralData.referredBy.creditsReceived} cr received`
                : "Unlocks on 1st AI action"}
            </span>
          </div>
        ) : (
          <form onSubmit={onClaimReferral} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              placeholder="Have a friend's referral code? (e.g., STQ-ABC123)"
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm font-code-mono"
            />
            <button
              type="submit"
              disabled={claimingCode || !claimCode.trim()}
              className="btn-violet px-4 py-2.5 text-xs font-semibold"
            >
              {claimingCode ? "Claiming..." : "Claim +100 Credits"}
            </button>
          </form>
        )}
      </div>

      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#1c1926]">People You Invited</h3>
          <p className="text-xs text-[#686274]">
            For peer privacy, only name and avatar initials are shown — never email addresses.
          </p>
        </div>

        {!referralData?.invitedPeers?.length ? (
          <p className="text-sm text-[#686274] py-6 text-center bg-[#fbfaf6] rounded-xl border border-dashed border-[#e9e4d9]">
            No invited peers yet. Share your link above to start earning +100 AI credits per verified friend.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e9e4d9] text-[#686274]">
                  <th className="py-2.5 pr-4 font-semibold">Peer</th>
                  <th className="py-2.5 pr-4 font-semibold">Joined</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold text-right">Credits Earned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e9e4d9]/60">
                {referralData.invitedPeers.map((peer) => (
                  <tr key={peer.id}>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-[#1c1926] text-white text-[11px] font-semibold inline-flex items-center justify-center">
                          {peer.avatarInitials}
                        </span>
                        <span className="font-semibold text-[#1c1926]">{peer.name}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 font-code-mono text-[#686274]">
                      {peer.joinedAt ? new Date(peer.joinedAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          peer.status === "rewarded"
                            ? "bg-[#ecfdf5] text-[#059669]"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {peer.status === "rewarded"
                          ? "Rewarded"
                          : peer.status === "email_verified"
                          ? "Verified · Awaiting 1st AI Action"
                          : "Pending Verification"}
                      </span>
                    </td>
                    <td className="py-3 text-right font-code-mono font-semibold text-[#059669]">
                      {peer.creditsEarned > 0 ? `+${peer.creditsEarned} cr` : "Pending"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
