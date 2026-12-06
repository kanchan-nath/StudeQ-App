import { useState, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Users,
  Swords,
  Copy,
  Check,
  Send,
  Timer,
  Trophy,
  CreditCard,
  ShieldCheck,
  Zap,
  ArrowLeft,
  Plus,
} from "lucide-react";
import useUser from "../../ContextApi/useUser.js";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import {
  formatTimerSeconds,
  calculatePlanCheckout,
  SUBSCRIPTION_PLANS,
} from "../../lib/workspaceEngine.js";

export default function CollabBillingPage({ forceView = "rooms" }) {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { user } = useUser();
  const {
    store,
    activeCourse,
    timerSeconds,
    timerRunning,
    toggleTimer,
    createStudyRoom,
    joinStudyRoom,
    sendRoomMessage,
    submitBattleAnswer,
    setPaywallState,
    upgradePlan,
  } = useWorkspace();

  const [copiedInvite, setCopiedInvite] = useState(false);
  const [chatText, setChatText] = useState("");
  const [newRoomName, setNewRoomName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [billingCurrency, setBillingCurrency] = useState("INR");
  const [billingInterval, setBillingInterval] = useState("yearly");

  const [battleRound, setBattleRound] = useState(0);
  const [playerScore, setPlayerScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [liveLeaderboard, setLiveLeaderboard] = useState([]);

  const activeRoom = useMemo(
    () => store.studyRooms.find((r) => r.id === roomId) || store.studyRooms[0] || null,
    [roomId, store.studyRooms]
  );

  const selfName = user?.name || "You";

  if (forceView === "battle") {
    const battleQuiz = store.quizzes[0];
    const q = battleQuiz?.questions?.length
      ? battleQuiz.questions[battleRound % battleQuiz.questions.length]
      : null;

    const handleAnswer = async (idx) => {
      if (!q) return;
      const correct = idx === q.correctOption;
      setPlayerScore((s) => s + (correct ? 120 + streak * 20 : 20));
      setStreak((st) => (correct ? st + 1 : 0));
      setBattleRound((r) => r + 1);
      if (activeRoom?.id) {
        const res = await submitBattleAnswer(activeRoom.id, q.id, correct);
        if (res?.leaderboard) setLiveLeaderboard(res.leaderboard);
      }
    };

    const leaderboard = liveLeaderboard.length
      ? liveLeaderboard.map((e) => ({ name: e.name, score: e.score, badge: `${e.streak}x streak` }))
      : store.isTrialMode
        ? [
            { name: `${selfName} (You)`, score: playerScore || 240, badge: `${streak}x streak` },
            { name: "Aarav", score: 290, badge: "2x streak" },
            { name: "Maya", score: 210, badge: "1x streak" },
          ].sort((a, b) => b.score - a.score)
        : [{ name: `${selfName} (You)`, score: playerScore, badge: `${streak}x streak` }];

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={activeRoom?.id ? `/rooms/${activeRoom.id}` : "/rooms"}
            className="text-xs font-semibold text-[#686274] hover:text-[#1c1926] inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit Battle Arena
          </Link>
          <span className="px-3 py-1 rounded-full bg-[#fff4cb] border border-[#f5d061] text-xs font-code-mono font-semibold text-[#1c1926] inline-flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#d97706]" />
            Round {battleRound + 1} · {streak}x Streak Bonus
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {leaderboard.map((entry, idx) => (
            <div
              key={entry.name}
              className={`card-paper p-3.5 text-center space-y-1 ${
                idx === 0 ? "border-[#7c3aed] bg-[#efe9fd]/40" : ""
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-code-mono text-[#7c3aed] font-semibold">
                <Trophy className="w-3.5 h-3.5" /> #{idx + 1}
              </span>
              <p className="text-xs font-semibold text-[#1c1926] truncate">{entry.name}</p>
              <p className="font-display-serif text-xl font-bold text-[#1c1926]">{entry.score}</p>
              <p className="text-[10px] font-code-mono text-[#686274]">{entry.badge}</p>
            </div>
          ))}
        </div>

        {q ? (
          <div className="card-paper p-6 space-y-4">
            <span className="text-xs font-code-mono uppercase text-[#7c3aed] font-semibold">
              {q.topic} · Speed Prompt
            </span>
            <h1 className="font-display-serif text-xl md:text-2xl font-semibold text-[#1c1926]">
              {q.prompt}
            </h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {q.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAnswer(idx)}
                  className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] hover:border-[#7c3aed] hover:bg-[#efe9fd]/40 text-left text-sm font-medium text-[#1c1926]"
                >
                  <span className="font-code-mono text-xs text-[#7c3aed] mr-2">
                    {String.fromCharCode(65 + idx)}.
                  </span>
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="card-paper p-8 text-center space-y-3">
            <p className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Generate a quiz first to start a live Quiz Battle
            </p>
            <button
              type="button"
              onClick={() => navigate("/quizzes")}
              className="btn-violet px-4 py-2 text-xs"
            >
              Go to Adaptive Quizzes →
            </button>
          </div>
        )}
      </div>
    );
  }

  if (forceView === "billing") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
              Subscription &amp; <span className="italic text-[#7c3aed]">Account Control</span>
            </h1>
            <p className="text-sm text-[#686274]">
              Manage AI synthesis quotas, Razorpay INR/USD billing, and academic preferences.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-xl border border-[#e9e4d9]">
            <button
              type="button"
              onClick={() => setBillingInterval("monthly")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                billingInterval === "monthly" ? "bg-[#7c3aed] text-white" : "text-[#3e3a47]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingInterval("yearly")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                billingInterval === "yearly" ? "bg-[#7c3aed] text-white" : "text-[#3e3a47]"
              }`}
            >
              Yearly (Save 20%)
            </button>
            {["INR", "USD"].map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setBillingCurrency(cur)}
                className={`px-2.5 py-1 rounded-lg text-xs font-code-mono ${
                  billingCurrency === cur ? "bg-[#1c1926] text-white" : "bg-[#f3efe6] text-[#3e3a47]"
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>

        <div className="card-paper p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-code-mono uppercase text-[#7c3aed] font-semibold">
              Current Plan: {store.quota.planId.toUpperCase()}
            </span>
            <p className="text-sm font-medium text-[#1c1926]">
              {store.quota.quizzesUsed} of {store.quota.quizzesLimit} AI syntheses used · {store.quota.ragDocsUsed}/{store.quota.ragDocsLimit} RAG PDFs indexed
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPaywallState({ open: true, reason: "Apply SCHOLAR20 for an instant 20% academic discount." })}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <CreditCard className="w-3.5 h-3.5" />
            Open Quick Checkout
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {Object.values(SUBSCRIPTION_PLANS).map((plan) => {
            const calc = calculatePlanCheckout({
              planId: plan.id,
              interval: billingInterval,
              currency: billingCurrency,
            });
            const isCurrent = store.quota.planId === plan.id;
            return (
              <div
                key={plan.id}
                className={`card-paper p-6 flex flex-col justify-between gap-5 ${
                  plan.id === "pro" ? "border-2 border-[#7c3aed]" : ""
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
                      {plan.name}
                    </h2>
                    {plan.id === "pro" && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-semibold">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <p className="font-display-serif text-3xl font-bold text-[#1c1926]">
                    {calc.symbol}
                    {calc.effectiveMonthly}
                    <span className="text-xs font-sans font-normal text-[#686274]"> / mo</span>
                  </p>
                  <p className="text-xs text-[#686274]">
                    Quizzes: {plan.quizLimit >= 999 ? "Unlimited" : `${plan.quizLimit}/mo`} · RAG PDFs: {plan.ragLimit >= 999 ? "Unlimited" : plan.ragLimit}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => upgradePlan(plan.id, { interval: billingInterval, currency: billingCurrency })}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold ${
                    isCurrent
                      ? "bg-[#ecfdf5] text-[#059669] cursor-default"
                      : "btn-violet"
                  }`}
                >
                  {isCurrent ? "✓ Active Plan" : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="card-paper p-5 flex items-center gap-3 text-xs text-[#686274]">
          <ShieldCheck className="w-5 h-5 text-[#059669] shrink-0" />
          <span>Payments secured via Razorpay (UPI, Cards, NetBanking, Global Cards). Cancel anytime in one click.</span>
        </div>
      </div>
    );
  }

  const handleSend = async (e) => {
    e.preventDefault();
    if (!chatText.trim() || !activeRoom) return;
    const msg = chatText;
    setChatText("");
    await sendRoomMessage(activeRoom.id, msg);
  };

  if (!activeRoom) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <span className="text-xs font-code-mono text-[#7c3aed]">COLLABORATIVE STUDY ROOMS</span>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Study Together in <span className="italic text-[#7c3aed]">Live Rooms</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Create a private study room with an invite code or join an existing room.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newRoomName.trim()) return;
            const room = await createStudyRoom({ name: newRoomName, course: activeCourse });
            setNewRoomName("");
            if (room?.id) navigate(`/rooms/${room.id}`);
          }}
          className="card-paper p-5 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={newRoomName}
            onChange={(e) => setNewRoomName(e.target.value)}
            placeholder="New study room name (e.g., Finals Sprint)..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          />
          <button type="submit" className="btn-violet px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5">
            <Plus className="w-4 h-4" />
            Create Room
          </button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!joinCode.trim()) return;
            const room = await joinStudyRoom(joinCode);
            setJoinCode("");
            if (room?.id) navigate(`/rooms/${room.id}`);
          }}
          className="card-paper p-5 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Have an invite code? Enter e.g. STQ-123456"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm font-code-mono"
          />
          <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold">
            Join Room
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-code-mono text-[#7c3aed]">COLLABORATIVE STUDY ROOM</span>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            {activeRoom.name}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setCopiedInvite(true);
              navigator.clipboard?.writeText?.(activeRoom.inviteCode || "").catch(() => {});
            }}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-code-mono font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedInvite ? "Copied Code" : activeRoom.inviteCode}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/rooms/${activeRoom.id}/battle`)}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Swords className="w-4 h-4" />
            Launch Quiz Battle →
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-4 space-y-4">
          <div className="card-paper p-5 space-y-3">
            <p className="text-xs font-code-mono uppercase text-[#686274]">Shared Room Pomodoro</p>
            <p className="font-display-serif text-3xl font-bold text-[#1c1926]">
              {formatTimerSeconds(timerSeconds)}
            </p>
            <button
              type="button"
              onClick={toggleTimer}
              className="w-full py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Timer className="w-4 h-4" />
              {timerRunning ? "Pause Synced Timer" : "Start Group Focus"}
            </button>
          </div>

          <div className="card-paper p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#1c1926] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#7c3aed]" />
              Peers Online ({activeRoom.peers?.length || 0})
            </h2>
            <div className="space-y-2.5">
              {(activeRoom.peers || []).map((peer) => (
                <div key={peer.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-[#1c1926] text-white font-semibold inline-flex items-center justify-center">
                      {peer.initials}
                    </span>
                    <div>
                      <p className="font-semibold text-[#1c1926]">{peer.name}</p>
                      <p className="text-[#686274]">{peer.status}</p>
                    </div>
                  </div>
                  <span className="font-code-mono text-[#059669]">{peer.streak}d</span>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <section className="lg:col-span-8 card-paper p-5 flex flex-col justify-between min-h-[340px] space-y-4">
          <div className="space-y-3 max-h-72 overflow-y-auto">
            {(activeRoom.messages || []).map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-sm">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-[#7c3aed]">{m.sender}</span>
                  <span className="text-[#686274] font-code-mono">{m.time}</span>
                </div>
                <p className="text-[#1c1926]">{m.text}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleSend} className="flex gap-2 pt-3 border-t border-[#e9e4d9]">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Share a deck, ask a doubt, or rally the study room..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
            <button type="submit" aria-label="Send Room Message" className="btn-violet px-4 py-2.5 text-sm">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
