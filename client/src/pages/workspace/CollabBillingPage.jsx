import { useState, useMemo, useEffect, useRef } from "react";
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
  Globe,
  Lock,
  Unlock,
  Link2,
  Settings,
  LogOut,
  Trash2,
  Pin,
  Reply,
  RotateCcw,
  Target,
  BookOpen,
  Layers,
  FileText,
  Sparkles,
  Search,
  Crown,
  Shield,
  VolumeX,
  Volume2,
  UserX,
  Ban,
  Eye,
  X,
  RefreshCw,
} from "lucide-react";
import useUser from "../../ContextApi/useUser.js";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { getSocket } from "../../lib/socket.js";
import {
  formatTimerSeconds,
  calculatePlanCheckout,
  SUBSCRIPTION_PLANS,
} from "../../lib/workspaceEngine.js";

const TIMER_PRESETS = [
  { label: "25m Focus", durationSec: 25 * 60, mode: "focus" },
  { label: "50m Deep Work", durationSec: 50 * 60, mode: "focus" },
  { label: "15m Sprint", durationSec: 15 * 60, mode: "focus" },
  { label: "5m Break", durationSec: 5 * 60, mode: "break" },
];

const QUICK_REACTIONS = ["🔥", "👍", "💡", "✅"];
const MEMBER_STATUSES = ["Focused", "Reviewing Cards", "In RAG Chat", "On Break"];

function extractInviteCode(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const urlMatch = trimmed.match(/\/(?:rooms|study-room)\/join\/([A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) return urlMatch[1].toUpperCase();
  return trimmed.toUpperCase();
}

function renderMessageTextWithMentions(text) {
  const parts = String(text || "").split(/(@[A-Za-z0-9_.-]+)/g);
  return parts.map((part, idx) =>
    part.startsWith("@") ? (
      <span key={idx} className="px-1 py-0.5 rounded bg-[#efe9fd] text-[#5b21b6] font-semibold">
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export default function CollabBillingPage({ forceView = "rooms" }) {
  const { roomId, code: inviteCodeParam } = useParams();
  const navigate = useNavigate();
  const { user } = useUser();
  const {
    store,
    activeCourse,
    timerSeconds,
    timerRunning,
    toggleTimer,
    resetTimer,
    discoverStudyRooms,
    previewRoomInvite,
    createStudyRoom,
    joinStudyRoom,
    joinPublicStudyRoom,
    updateStudyRoom,
    regenerateRoomInvite,
    leaveStudyRoom,
    deleteStudyRoom,
    updateRoomMember,
    kickRoomMember,
    sendRoomMessage,
    toggleRoomReaction,
    toggleRoomPin,
    deleteRoomMessage,
    addRoomGoal,
    toggleRoomGoal,
    deleteRoomGoal,
    shareRoomAsset,
    revokeRoomAsset,
    fetchRoomSharedAsset,
    syncRoomTimerState,
    startRoomBattle,
    rematchRoomBattle,
    submitBattleAnswer,
    setPaywallState,
    upgradePlan,
  } = useWorkspace();

  // --- Shared UI state (ALL hooks unconditionally declared at top) ---
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [chatText, setChatText] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);
  const [activeTab, setActiveTab] = useState("chat");
  const [hubTab, setHubTab] = useState("my_rooms");

  // Create & Join Hub state
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomDesc, setNewRoomDesc] = useState("");
  const [newRoomVisibility, setNewRoomVisibility] = useState("private");
  const [newRoomCapacity, setNewRoomCapacity] = useState(25);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [discoverQuery, setDiscoverQuery] = useState("");
  const [discoverCourse, setDiscoverCourse] = useState("All Courses");
  const [publicRooms, setPublicRooms] = useState([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);

  // Invite preview deep-link state (/rooms/join/:code)
  const [invitePreview, setInvitePreview] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteJoining, setInviteJoining] = useState(false);

  // Room settings, goals, shared library, and realtime state
  const [showSettings, setShowSettings] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editVisibility, setEditVisibility] = useState("private");
  const [editCapacity, setEditCapacity] = useState(25);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [goalInput, setGoalInput] = useState("");
  const [shareAssetType, setShareAssetType] = useState("note");
  const [shareAssetId, setShareAssetId] = useState("");
  const [inspectingAsset, setInspectingAsset] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [typingUsers, setTypingUsers] = useState({});
  const [serverTimerOverride, setServerTimerOverride] = useState(null);
  const [selectedPresetSec, setSelectedPresetSec] = useState(25 * 60);
  const [presetLabel, setPresetLabel] = useState("25m Focus");
  const typingTimeoutRef = useRef(null);

  // Billing state
  const [billingCurrency, setBillingCurrency] = useState("INR");
  const [billingInterval, setBillingInterval] = useState("yearly");

  // Battle Arena state
  const [selectedQuizId, setSelectedQuizId] = useState("");
  const [battleRound, setBattleRound] = useState(0);
  const [playerScore, setPlayerScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [liveLeaderboard, setLiveLeaderboard] = useState([]);
  const [roundSubmitting, setRoundSubmitting] = useState(false);
  const [activeBattleId, setActiveBattleId] = useState("");

  const selfId = String(user?.id || "p-self");
  const selfName = user?.name || "You";

  const activeRoom = useMemo(() => {
    if (roomId) {
      return (store.studyRooms || []).find((r) => r.id === roomId) || null;
    }
    if (forceView === "battle") {
      return (store.studyRooms || [])[0] || null;
    }
    return null;
  }, [roomId, forceView, store.studyRooms]);

  const selfMember = useMemo(() => {
    if (!activeRoom?.peers?.length) return null;
    return (
      activeRoom.peers.find(
        (p) => String(p.id) === selfId || p.name === selfName || String(p.id) === "p-self"
      ) || activeRoom.peers[0]
    );
  }, [activeRoom, selfId, selfName]);

  const isHost = useMemo(() => {
    if (!activeRoom) return false;
    if (activeRoom.hostId && String(activeRoom.hostId) === selfId) return true;
    return selfMember?.role === "host" || (!activeRoom.hostId && activeRoom.peers?.[0]?.id === selfMember?.id);
  }, [activeRoom, selfId, selfMember]);

  const isModOrHost = isHost || selfMember?.role === "moderator";
  const isSelfMuted = Boolean(selfMember?.muted);

  // Sync settings form when activeRoom changes
  useEffect(() => {
    if (!activeRoom) return;
    setEditName(activeRoom.name || "");
    setEditDesc(activeRoom.description || "");
    setEditVisibility(activeRoom.visibility || "private");
    setEditCapacity(activeRoom.maxCapacity || 25);
    setConfirmLeave(false);
    setConfirmDelete(false);
  }, [activeRoom?.id, activeRoom?.name, activeRoom?.description, activeRoom?.visibility, activeRoom?.maxCapacity]);

  // Fetch invite preview when on /rooms/join/:code
  useEffect(() => {
    if (forceView !== "join" || !inviteCodeParam) return undefined;
    let active = true;
    setInviteLoading(true);
    setInvitePreview(null);
    previewRoomInvite(inviteCodeParam).then((res) => {
      if (!active) return;
      setInvitePreview(res);
      setInviteLoading(false);
    });
    return () => {
      active = false;
    };
  }, [forceView, inviteCodeParam, previewRoomInvite]);

  // Fetch public discoverable rooms when on Discover tab
  useEffect(() => {
    if (forceView !== "rooms" || roomId || hubTab !== "discover") return undefined;
    let active = true;
    setDiscoverLoading(true);
    discoverStudyRooms({ search: discoverQuery, course: discoverCourse }).then((list) => {
      if (!active) return;
      setPublicRooms(Array.isArray(list) ? list : []);
      setDiscoverLoading(false);
    });
    return () => {
      active = false;
    };
  }, [forceView, roomId, hubTab, discoverQuery, discoverCourse, discoverStudyRooms]);

  // Join Socket.IO room channel & listen for live presence / typing / timer sync
  useEffect(() => {
    if (forceView !== "rooms" || !activeRoom?.id || store.isTrialMode) return undefined;
    const socket = getSocket();
    if (!socket) return undefined;

    socket.emit("room:join", {
      roomKey: activeRoom.id,
      userId: selfId,
      name: selfName,
      status: selfMember?.status || "Focused",
    });

    const onPresence = (payload = {}) => {
      if (payload.roomKey !== activeRoom.id) return;
      const ids = Array.isArray(payload.onlineUsers)
        ? payload.onlineUsers.map((u) => String(u.userId))
        : [];
      setOnlineUserIds(ids);
    };

    const onTyping = (payload = {}) => {
      if (payload.roomKey !== activeRoom.id || String(payload.userId) === selfId) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (payload.isTyping) next[payload.userId] = payload.name || "Peer";
        else delete next[payload.userId];
        return next;
      });
    };

    const onTimerSync = (payload = {}) => {
      if (payload.roomKey && payload.roomKey !== activeRoom.id) return;
      if (payload.timerState) {
        setServerTimerOverride({
          ...payload.timerState,
          receivedAt: Date.now(),
          serverNow: payload.serverNow || Date.now(),
        });
      }
    };

    socket.on("room:presence", onPresence);
    socket.on("room:typing", onTyping);
    socket.on("room:timer_sync", onTimerSync);

    return () => {
      socket.emit("room:leave", { roomKey: activeRoom.id, userId: selfId });
      socket.off("room:presence", onPresence);
      socket.off("room:typing", onTyping);
      socket.off("room:timer_sync", onTimerSync);
    };
  }, [forceView, activeRoom?.id, store.isTrialMode, selfId, selfName, selfMember?.status]);

  // Drift-free timer tick when synced from server endsAt
  const [serverDisplaySec, setServerDisplaySec] = useState(null);
  useEffect(() => {
    const state = serverTimerOverride || activeRoom?.timerState;
    if (!state || store.isTrialMode) {
      setServerDisplaySec(null);
      return undefined;
    }
    if (!state.running || !state.endsAt) {
      setServerDisplaySec(
        typeof state.remainingSec === "number" ? state.remainingSec : null
      );
      return undefined;
    }
    const endsAtMs = new Date(state.endsAt).getTime();
    const update = () => {
      const rem = Math.max(0, Math.round((endsAtMs - Date.now()) / 1000));
      setServerDisplaySec(rem);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [serverTimerOverride, activeRoom?.timerState, store.isTrialMode]);

  // Available owned assets for sharing
  const shareableItems = useMemo(() => {
    if (shareAssetType === "note") return (store.notes || []).map((n) => ({ id: n.id, title: n.title, course: n.course }));
    if (shareAssetType === "deck") return (store.decks || []).map((d) => ({ id: d.id, title: d.title, course: d.course }));
    if (shareAssetType === "quiz") return (store.quizzes || []).map((q) => ({ id: q.id, title: q.title, course: q.course }));
    if (shareAssetType === "rag") return (store.ragDocs || []).map((r) => ({ id: r.id, title: r.title, course: r.course }));
    return [];
  }, [shareAssetType, store.notes, store.decks, store.quizzes, store.ragDocs]);

  useEffect(() => {
    if (shareableItems.length > 0 && !shareableItems.some((item) => item.id === shareAssetId)) {
      setShareAssetId(shareableItems[0].id);
    } else if (shareableItems.length === 0) {
      setShareAssetId("");
    }
  }, [shareableItems, shareAssetId]);

  // =====================================================================
  // VIEW 1: INVITE DEEP-LINK PREVIEW (/rooms/join/:code)
  // =====================================================================
  if (forceView === "join") {
    const handleConfirmJoin = async () => {
      if (!inviteCodeParam || inviteJoining) return;
      setInviteJoining(true);
      const res = await joinStudyRoom(inviteCodeParam);
      setInviteJoining(false);
      if (res?.id) {
        navigate(`/rooms/${res.id}`);
      } else if (res?.error) {
        setInvitePreview((prev) => ({ ...(prev || {}), error: res.error }));
      }
    };

    return (
      <div className="max-w-xl mx-auto py-8 space-y-5">
        <Link
          to="/rooms"
          className="text-xs font-semibold text-[#686274] hover:text-[#1c1926] inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Study Rooms
        </Link>

        <div className="card-paper p-6 md:p-8 space-y-5">
          <div className="flex items-center gap-2 text-xs font-code-mono uppercase text-[#7c3aed] font-semibold">
            <Link2 className="w-4 h-4" />
            Study Room Invitation · {String(inviteCodeParam || "").toUpperCase()}
          </div>

          {inviteLoading ? (
            <div className="py-8 text-center text-sm text-[#686274]">
              Verifying invite link...
            </div>
          ) : invitePreview?.error ? (
            <div className="space-y-4">
              <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
                Invite Unavailable
              </h1>
              <p className="text-sm text-[#dc2626] bg-[#fef2f2] border border-[#fecaca] rounded-xl p-3.5">
                {invitePreview.error}
              </p>
              <button
                type="button"
                onClick={() => navigate("/rooms")}
                className="btn-violet px-4 py-2.5 text-xs"
              >
                Explore Study Rooms →
              </button>
            </div>
          ) : invitePreview ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-semibold">
                    {invitePreview.course || "General"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#f3efe6] text-[#3e3a47] text-[11px] font-semibold inline-flex items-center gap-1">
                    {invitePreview.visibility === "public" ? (
                      <>
                        <Globe className="w-3 h-3" /> Public
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" /> Private Invite
                      </>
                    )}
                  </span>
                  {invitePreview.isLocked && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#fef2f2] text-[#dc2626] text-[11px] font-semibold">
                      Locked
                    </span>
                  )}
                </div>
                <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
                  {invitePreview.name}
                </h1>
                {invitePreview.description && (
                  <p className="text-sm text-[#686274]">{invitePreview.description}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-xs">
                <div>
                  <p className="text-[#686274]">Hosted by</p>
                  <p className="font-semibold text-[#1c1926] mt-0.5">{invitePreview.hostName || "Host"}</p>
                </div>
                <div>
                  <p className="text-[#686274]">Members</p>
                  <p className="font-semibold text-[#1c1926] mt-0.5 font-code-mono">
                    {invitePreview.memberCount} / {invitePreview.maxCapacity}
                  </p>
                </div>
              </div>

              {invitePreview.isMember ? (
                <button
                  type="button"
                  onClick={() => navigate(`/rooms/${invitePreview.roomKey}`)}
                  className="btn-violet w-full py-3 text-sm"
                >
                  Open Study Room →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={inviteJoining || invitePreview.isLocked || invitePreview.isFull}
                  onClick={handleConfirmJoin}
                  className="btn-violet w-full py-3 text-sm disabled:opacity-50"
                >
                  {inviteJoining
                    ? "Joining Room..."
                    : invitePreview.isLocked
                    ? "Room is Currently Locked"
                    : invitePreview.isFull
                    ? "Room is at Full Capacity"
                    : "Join Study Room →"}
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // =====================================================================
  // VIEW 2: QUIZ BATTLE ARENA (/rooms/:roomId/battle)
  // =====================================================================
  if (forceView === "battle") {
    const battleQuiz =
      (selectedQuizId ? store.quizzes.find((qz) => qz.id === selectedQuizId) : null) ||
      store.quizzes[0];
    const q = battleQuiz?.questions?.length
      ? battleQuiz.questions[battleRound % battleQuiz.questions.length]
      : null;

    const handleAnswer = async (idx) => {
      if (!q || roundSubmitting) return;
      setRoundSubmitting(true);
      const correct = idx === q.correctOption;
      setPlayerScore((s) => s + (correct ? 120 + streak * 20 : 20));
      setStreak((st) => (correct ? st + 1 : 0));
      const currentRound = battleRound;
      setBattleRound((r) => r + 1);
      if (activeRoom?.id) {
        const res = await submitBattleAnswer(activeRoom.id, q.id, correct, {
          battleId: activeBattleId,
          roundIndex: currentRound,
        });
        if (res?.leaderboard) setLiveLeaderboard(res.leaderboard);
      }
      setRoundSubmitting(false);
    };

    const handleRematch = async () => {
      setBattleRound(0);
      setPlayerScore(0);
      setStreak(0);
      setLiveLeaderboard([]);
      if (activeRoom?.id) {
        const res = activeBattleId
          ? await rematchRoomBattle(activeRoom.id)
          : await startRoomBattle(activeRoom.id, {
              quizId: battleQuiz?.id || "",
              quizTitle: battleQuiz?.title || "Quick Quiz Battle",
              totalRounds: battleQuiz?.questions?.length || 5,
            });
        if (res?.activeBattle?.battleId) setActiveBattleId(res.activeBattle.battleId);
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
          <div className="flex flex-wrap items-center gap-2">
            {store.quizzes.length > 1 && (
              <select
                aria-label="Select Battle Quiz"
                value={battleQuiz?.id || ""}
                onChange={(e) => {
                  setSelectedQuizId(e.target.value);
                  setBattleRound(0);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#e9e4d9] text-xs font-medium text-[#1c1926]"
              >
                {store.quizzes.map((qz) => (
                  <option key={qz.id} value={qz.id}>
                    {qz.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleRematch}
              className="px-3 py-1 rounded-full bg-[#efe9fd] border border-[#d9ccf8] text-xs font-semibold text-[#5b21b6] inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Rematch
            </button>
            <span className="px-3 py-1 rounded-full bg-[#fff4cb] border border-[#f5d061] text-xs font-code-mono font-semibold text-[#1c1926] inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#d97706]" />
              Round {battleRound + 1} · {streak}x Streak Bonus
            </span>
          </div>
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
                  disabled={roundSubmitting}
                  onClick={() => handleAnswer(idx)}
                  className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] hover:border-[#7c3aed] hover:bg-[#efe9fd]/40 text-left text-sm font-medium text-[#1c1926] disabled:opacity-60"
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

  // =====================================================================
  // VIEW 3: BILLING (/settings/billing) — Preserved 100% intact
  // =====================================================================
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
              {store.quota.quizzesUsed} of {store.quota.quizzesLimit} AI syntheses used ·{" "}
              {store.quota.ragDocsUsed}/{store.quota.ragDocsLimit} RAG PDFs indexed
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setPaywallState({
                open: true,
                reason: "Apply SCHOLAR20 for an instant 20% academic discount.",
              })
            }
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
                    Quizzes: {plan.quizLimit >= 999 ? "Unlimited" : `${plan.quizLimit}/mo`} · RAG PDFs:{" "}
                    {plan.ragLimit >= 999 ? "Unlimited" : plan.ragLimit}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() =>
                    upgradePlan(plan.id, { interval: billingInterval, currency: billingCurrency })
                  }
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
          <span>
            Payments secured via Razorpay (UPI, Cards, NetBanking, Global Cards). Cancel anytime in one
            click.
          </span>
        </div>
      </div>
    );
  }

  // =====================================================================
  // VIEW 4: STUDY ROOM HUB (/rooms with NO roomId)
  // =====================================================================
  if (!roomId) {
    const handleCreateRoom = async (e) => {
      e.preventDefault();
      if (!newRoomName.trim()) return;
      const room = await createStudyRoom({
        name: newRoomName,
        course: activeCourse,
        description: newRoomDesc,
        visibility: newRoomVisibility,
        maxCapacity: Number(newRoomCapacity || 25),
      });
      if (room?.id) {
        setNewRoomName("");
        setNewRoomDesc("");
        navigate(`/rooms/${room.id}`);
      }
    };

    const handleJoinByCode = async (e) => {
      e.preventDefault();
      const extracted = extractInviteCode(joinCodeInput);
      if (!extracted) return;
      setJoinError("");
      const res = await joinStudyRoom(extracted);
      if (res?.id) {
        setJoinCodeInput("");
        navigate(`/rooms/${res.id}`);
      } else {
        setJoinError(res?.error || "Invalid or expired invite code.");
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-code-mono text-[#7c3aed]">COLLABORATIVE STUDY GROUPS</span>
            <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
              Study Together in <span className="italic text-[#7c3aed]">Live Rooms</span>
            </h1>
            <p className="text-sm text-[#686274]">
              Create private invite-only groups or join public course rooms with synced Pomodoro timers, shared goals, live notes, and Quiz Battles.
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-[#e9e4d9]">
            <button
              type="button"
              onClick={() => setHubTab("my_rooms")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                hubTab === "my_rooms" ? "bg-[#7c3aed] text-white" : "text-[#3e3a47] hover:bg-[#fbfaf6]"
              }`}
            >
              My Rooms ({(store.studyRooms || []).length})
            </button>
            <button
              type="button"
              onClick={() => setHubTab("discover")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                hubTab === "discover" ? "bg-[#7c3aed] text-white" : "text-[#3e3a47] hover:bg-[#fbfaf6]"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Discover Public Rooms
            </button>
          </div>
        </div>

        {/* Create & Join Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleCreateRoom} className="lg:col-span-7 card-paper p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1c1926] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#7c3aed]" />
                Create a Study Room
              </h2>
              <div className="flex items-center gap-1 bg-[#fbfaf6] p-1 rounded-lg border border-[#e9e4d9]">
                <button
                  type="button"
                  onClick={() => setNewRoomVisibility("private")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                    newRoomVisibility === "private"
                      ? "bg-[#7c3aed] text-white"
                      : "text-[#686274]"
                  }`}
                >
                  <Lock className="w-3 h-3" /> Private
                </button>
                <button
                  type="button"
                  onClick={() => setNewRoomVisibility("public")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                    newRoomVisibility === "public"
                      ? "bg-[#7c3aed] text-white"
                      : "text-[#686274]"
                  }`}
                >
                  <Globe className="w-3 h-3" /> Public
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Room name (e.g., Organic Chem Finals Sprint)..."
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <input
                type="number"
                min={2}
                max={100}
                value={newRoomCapacity}
                onChange={(e) => setNewRoomCapacity(e.target.value)}
                aria-label="Max Capacity"
                placeholder="Max seats"
                className="px-3 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm font-code-mono"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newRoomDesc}
                onChange={(e) => setNewRoomDesc(e.target.value)}
                placeholder="Short goal or topic description (optional)..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
              />
              <button
                type="submit"
                className="btn-violet px-5 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                Create Room
              </button>
            </div>
          </form>

          <form onSubmit={handleJoinByCode} className="lg:col-span-5 card-paper p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#1c1926] flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#7c3aed]" />
                Join via Invite Code or Link
              </h2>
              <p className="text-xs text-[#686274]">
                Paste a room code (e.g. <span className="font-code-mono">STQ-84A2C1</span>) or a full invite URL.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => {
                    setJoinCodeInput(e.target.value);
                    if (joinError) setJoinError("");
                  }}
                  placeholder="Enter invite code or paste invite link..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm font-code-mono"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] border border-[#d9ccf8] text-xs font-semibold hover:bg-[#e5dbfc] shrink-0"
                >
                  Join Room
                </button>
              </div>
              {joinError && <p className="text-xs text-[#dc2626]">{joinError}</p>}
            </div>
          </form>
        </div>

        {/* My Rooms OR Discover Public Rooms */}
        {hubTab === "my_rooms" ? (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#1c1926]">Your Active Study Rooms</h2>
            {(store.studyRooms || []).length === 0 ? (
              <div className="card-paper p-8 text-center space-y-2">
                <Users className="w-7 h-7 text-[#7c3aed] mx-auto" />
                <p className="font-display-serif text-lg font-semibold text-[#1c1926]">
                  No study rooms yet
                </p>
                <p className="text-xs text-[#686274]">
                  Create your first room above, join with an invite link, or browse Public Rooms.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(store.studyRooms || []).map((room) => (
                  <div
                    key={room.id}
                    className="card-paper p-5 flex flex-col justify-between gap-4 hover:border-[#7c3aed]/60 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-semibold">
                          {room.course || "General"}
                        </span>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#686274]">
                          {room.visibility === "public" ? (
                            <span className="inline-flex items-center gap-1">
                              <Globe className="w-3 h-3 text-[#7c3aed]" /> Public
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" /> Private
                            </span>
                          )}
                          {room.isLocked && (
                            <span className="px-1.5 py-0.5 rounded bg-[#fef2f2] text-[#dc2626] font-semibold">
                              Locked
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                        {room.name}
                      </h3>
                      {room.description && (
                        <p className="text-xs text-[#686274] line-clamp-2">{room.description}</p>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-[#686274]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-[#7c3aed]" />
                          {room.peers?.length || 1} / {room.maxCapacity || 25} members
                        </span>
                        <span className="font-code-mono text-[11px] px-2 py-0.5 rounded bg-[#fbfaf6] border border-[#e9e4d9]">
                          {room.inviteCode}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/rooms/${room.id}`)}
                          className="btn-violet flex-1 py-2 text-xs"
                        >
                          Enter Room →
                        </button>
                        <button
                          type="button"
                          title="Leave Room"
                          onClick={() => leaveStudyRoom(room.id)}
                          className="p-2 rounded-xl border border-[#e9e4d9] text-[#686274] hover:text-[#dc2626] hover:border-[#fecaca]"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="card-paper p-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#686274] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={discoverQuery}
                  onChange={(e) => setDiscoverQuery(e.target.value)}
                  placeholder="Search public study rooms by name, subject, or exam..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
                />
              </div>
              <select
                value={discoverCourse}
                onChange={(e) => setDiscoverCourse(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-medium text-[#1c1926]"
              >
                <option value="All Courses">All Courses</option>
                {(store.preferences?.courses || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {discoverLoading ? (
              <div className="card-paper p-8 text-center text-sm text-[#686274]">
                Loading public study rooms...
              </div>
            ) : publicRooms.length === 0 ? (
              <div className="card-paper p-8 text-center space-y-2">
                <Globe className="w-7 h-7 text-[#7c3aed] mx-auto" />
                <p className="font-display-serif text-lg font-semibold text-[#1c1926]">
                  No public rooms match your filter
                </p>
                <p className="text-xs text-[#686274]">
                  Switch the visibility toggle above to Public to start a community room for this subject.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {publicRooms.map((pub) => (
                  <div key={pub.roomKey} className="card-paper p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-semibold">
                          {pub.course || "General"}
                        </span>
                        <span className="text-[11px] font-code-mono text-[#686274]">
                          {pub.memberCount}/{pub.maxCapacity} seats
                        </span>
                      </div>
                      <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                        {pub.name}
                      </h3>
                      <p className="text-xs text-[#686274] line-clamp-2">
                        {pub.description || "Open collaborative study room."}
                      </p>
                      <p className="text-[11px] text-[#686274]">
                        Hosted by <span className="font-semibold text-[#1c1926]">{pub.hostName}</span>
                      </p>
                    </div>

                    {pub.isMember ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/rooms/${pub.roomKey}`)}
                        className="w-full py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold"
                      >
                        Open Room →
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={pub.isFull || pub.isLocked}
                        onClick={async () => {
                          const joined = await joinPublicStudyRoom(pub.roomKey);
                          if (joined?.id) navigate(`/rooms/${joined.id}`);
                        }}
                        className="btn-violet w-full py-2 text-xs disabled:opacity-50"
                      >
                        {pub.isLocked ? "Locked" : pub.isFull ? "Room Full" : "Join Public Room"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // =====================================================================
  // VIEW 5: ACTIVE STUDY ROOM STUDIO (/rooms/:roomId)
  // =====================================================================
  if (!activeRoom) {
    return (
      <div className="max-w-lg mx-auto py-12 card-paper p-8 text-center space-y-4">
        <Users className="w-8 h-8 text-[#7c3aed] mx-auto" />
        <h1 className="font-display-serif text-xl font-semibold text-[#1c1926]">
          Study Room Not Found
        </h1>
        <p className="text-sm text-[#686274]">
          This room may have been deleted or you are not currently a member.
        </p>
        <button
          type="button"
          onClick={() => navigate("/rooms")}
          className="btn-violet px-4 py-2 text-xs"
        >
          Back to Study Rooms Hub →
        </button>
      </div>
    );
  }

  const effectiveTimerRunning = store.isTrialMode
    ? timerRunning
    : serverTimerOverride
    ? Boolean(serverTimerOverride.running)
    : Boolean(activeRoom.timerState?.running ?? timerRunning);

  const effectiveTimerSeconds =
    !store.isTrialMode && typeof serverDisplaySec === "number"
      ? serverDisplaySec
      : timerSeconds;

  const handleToggleCollaborativeTimer = async () => {
    toggleTimer();
    const nextRunning = !effectiveTimerRunning;
    const synced = await syncRoomTimerState(activeRoom.id, {
      running: nextRunning,
      durationSec: selectedPresetSec,
      remainingSec: effectiveTimerSeconds,
      mode: presetLabel.toLowerCase().includes("break") ? "break" : "focus",
      presetLabel,
    });
    if (synced?.timerState) {
      setServerTimerOverride({ ...synced.timerState, receivedAt: Date.now() });
    }
  };

  const handleSelectPreset = async (preset) => {
    setSelectedPresetSec(preset.durationSec);
    setPresetLabel(preset.label);
    const synced = await syncRoomTimerState(activeRoom.id, {
      running: false,
      durationSec: preset.durationSec,
      remainingSec: preset.durationSec,
      mode: preset.mode,
      presetLabel: preset.label,
    });
    if (synced?.timerState) {
      setServerTimerOverride({ ...synced.timerState, receivedAt: Date.now() });
    }
  };

  const handleResetCollaborativeTimer = async () => {
    resetTimer();
    const synced = await syncRoomTimerState(activeRoom.id, {
      running: false,
      durationSec: selectedPresetSec,
      remainingSec: selectedPresetSec,
      mode: "focus",
      presetLabel,
    });
    if (synced?.timerState) {
      setServerTimerOverride({ ...synced.timerState, receivedAt: Date.now() });
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!chatText.trim() || isSelfMuted) return;
    const msg = chatText;
    const replyPayload = replyingTo
      ? { id: replyingTo.id, sender: replyingTo.sender, text: replyingTo.text.slice(0, 120) }
      : null;
    const mentionMatches = [...msg.matchAll(/@([A-Za-z0-9_.-]+)/g)].map((m) => m[1]);
    setChatText("");
    setReplyingTo(null);
    await sendRoomMessage(activeRoom.id, msg, null, {
      replyTo: replyPayload,
      mentions: mentionMatches,
    });
  };

  const handleTypingChange = (val) => {
    setChatText(val);
    if (store.isTrialMode) return;
    const socket = getSocket();
    if (!socket) return;
    socket.emit("room:typing", { roomKey: activeRoom.id, userId: selfId, name: selfName, isTyping: true });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("room:typing", { roomKey: activeRoom.id, userId: selfId, name: selfName, isTyping: false });
    }, 1500);
  };

  const handleShareAssetSubmit = async (e) => {
    e.preventDefault();
    if (!shareAssetId) return;
    const picked = shareableItems.find((item) => item.id === shareAssetId);
    if (!picked) return;
    await shareRoomAsset(activeRoom.id, {
      assetType: shareAssetType,
      assetId: picked.id,
      title: picked.title,
      course: picked.course,
    });
  };

  const handleInspectAsset = async (asset) => {
    setInspectLoading(true);
    setInspectingAsset({ sharedAsset: asset, content: null, readOnly: true });
    const data = await fetchRoomSharedAsset(activeRoom.id, asset);
    setInspectingAsset(data);
    setInspectLoading(false);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await updateStudyRoom(activeRoom.id, {
      name: editName.trim() || activeRoom.name,
      description: editDesc.trim(),
      visibility: editVisibility,
      maxCapacity: Number(editCapacity || 25),
    });
    setShowSettings(false);
  };

  const inviteShareUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/rooms/join/${activeRoom.inviteCode}`;
  const pinnedMessages = (activeRoom.messages || []).filter((m) => m.pinned && !m.deleted);
  const completedGoals = (activeRoom.goals || []).filter((g) => g.done).length;
  const totalGoals = (activeRoom.goals || []).length;
  const activeTypers = Object.values(typingUsers);

  return (
    <div className="space-y-5">
      {/* Top Room Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/rooms"
            className="text-xs font-semibold text-[#686274] hover:text-[#1c1926] inline-flex items-center gap-1 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Study Rooms
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-code-mono text-[#7c3aed]">COLLABORATIVE STUDY ROOM</span>
            <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-semibold">
              {activeRoom.course || "General"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#f3efe6] text-[#3e3a47] text-[11px] font-semibold inline-flex items-center gap-1">
              {activeRoom.visibility === "public" ? (
                <>
                  <Globe className="w-3 h-3" /> Public
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" /> Private
                </>
              )}
            </span>
            {activeRoom.isLocked && (
              <span className="px-2 py-0.5 rounded-full bg-[#fef2f2] text-[#dc2626] text-[11px] font-semibold">
                Locked
              </span>
            )}
          </div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            {activeRoom.name}
          </h1>
          {activeRoom.description && (
            <p className="text-xs text-[#686274] max-w-2xl">{activeRoom.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCopiedLink(true);
              navigator.clipboard?.writeText?.(inviteShareUrl).catch(() => {});
              setTimeout(() => setCopiedLink(false), 2000);
            }}
            className="px-3 py-2 rounded-xl bg-[#efe9fd] border border-[#d9ccf8] text-xs font-semibold text-[#5b21b6] inline-flex items-center gap-1.5"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Link2 className="w-3.5 h-3.5" />}
            {copiedLink ? "Invite Link Copied" : "Copy Invite Link"}
          </button>

          <button
            type="button"
            onClick={() => {
              setCopiedInvite(true);
              navigator.clipboard?.writeText?.(activeRoom.inviteCode || "").catch(() => {});
              setTimeout(() => setCopiedInvite(false), 2000);
            }}
            className="px-3 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-code-mono font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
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

          {isModOrHost && (
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              aria-label="Room Settings"
              className={`p-2 rounded-xl border text-xs ${
                showSettings
                  ? "bg-[#1c1926] text-white border-[#1c1926]"
                  : "bg-white border-[#e9e4d9] text-[#3e3a47]"
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmLeave((v) => !v)}
            className="px-3 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#686274] hover:text-[#dc2626] inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave
          </button>
        </div>
      </div>

      {/* Leave Confirmation Bar */}
      {confirmLeave && (
        <div className="card-paper p-4 border-[#fecaca] bg-[#fef2f2]/60 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#1c1926]">
            {isHost
              ? "You are the Host. Leaving will automatically promote the next earliest member to Host (or delete the room if you are the last member)."
              : "Are you sure you want to leave this study room?"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmLeave(false)}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await leaveStudyRoom(activeRoom.id);
                navigate("/rooms");
              }}
              className="px-3 py-1.5 rounded-lg bg-[#dc2626] text-white text-xs font-semibold"
            >
              Confirm Leave Room
            </button>
          </div>
        </div>
      )}

      {/* Host/Mod Room Settings Panel */}
      {showSettings && isModOrHost && (
        <form onSubmit={handleSaveSettings} className="card-paper p-5 space-y-4 border-[#d9ccf8]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1c1926] flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#7c3aed]" />
              Room Settings &amp; Moderation Controls
            </h2>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="text-xs text-[#686274] hover:text-[#1c1926]"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Room name"
              className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
            <select
              value={editVisibility}
              onChange={(e) => setEditVisibility(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            >
              <option value="private">Private (Invite-Only)</option>
              <option value="public">Public (Discoverable)</option>
            </select>
            <input
              type="number"
              min={2}
              max={100}
              value={editCapacity}
              onChange={(e) => setEditCapacity(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm font-code-mono"
            />
          </div>

          <input
            type="text"
            value={editDesc}
            onChange={(e) => setEditDesc(e.target.value)}
            placeholder="Room description"
            className="w-full px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e9e4d9]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => updateStudyRoom(activeRoom.id, { isLocked: !activeRoom.isLocked })}
                className="px-3 py-1.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {activeRoom.isLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-[#059669]" /> Unlock Room
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[#d97706]" /> Lock Room
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => regenerateRoomInvite(activeRoom.id)}
                className="px-3 py-1.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#7c3aed]" />
                Regenerate Invite Code
              </button>

              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmDelete) {
                      setConfirmDelete(true);
                      return;
                    }
                    deleteStudyRoom(activeRoom.id).then(() => navigate("/rooms"));
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#dc2626] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {confirmDelete ? "Click Again to Permanently Delete" : "Delete Room"}
                </button>
              )}
            </div>

            <button type="submit" className="btn-violet px-4 py-2 text-xs">
              Save Changes
            </button>
          </div>
        </form>
      )}

      {/* Main 12-Col Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN: Shared Timer + Member Roster */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Shared Collaborative Focus Timer */}
          <div className="card-paper p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-code-mono uppercase text-[#686274]">Shared Room Pomodoro</p>
              <span className="text-[11px] font-semibold text-[#7c3aed]">{presetLabel}</span>
            </div>

            <p className="font-display-serif text-4xl font-bold text-[#1c1926] tracking-tight">
              {formatTimerSeconds(effectiveTimerSeconds)}
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              {TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                    presetLabel === preset.label
                      ? "bg-[#efe9fd] border-[#7c3aed] text-[#5b21b6]"
                      : "bg-[#fbfaf6] border-[#e9e4d9] text-[#686274]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleToggleCollaborativeTimer}
                className="flex-1 py-2.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#e5dbfc]"
              >
                <Timer className="w-4 h-4" />
                {effectiveTimerRunning ? "Pause Synced Timer" : "Start Group Focus"}
              </button>
              <button
                type="button"
                aria-label="Reset Synced Timer"
                onClick={handleResetCollaborativeTimer}
                className="px-3 py-2.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-[#3e3a47] hover:border-[#7c3aed]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Member Roster & Presence */}
          <div className="card-paper p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1c1926] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#7c3aed]" />
                Peers Online ({activeRoom.peers?.length || 0}/{activeRoom.maxCapacity || 25})
              </h2>
            </div>

            {/* Self status selector */}
            <div className="flex items-center gap-2 text-xs bg-[#fbfaf6] p-2 rounded-xl border border-[#e9e4d9]">
              <span className="text-[#686274] shrink-0">My Status:</span>
              <select
                aria-label="My Study Status"
                value={selfMember?.status || "Focused"}
                onChange={(e) => {
                  const nextStatus = e.target.value;
                  updateRoomMember(activeRoom.id, selfMember?.id || selfId, { status: nextStatus });
                  if (!store.isTrialMode) {
                    getSocket()?.emit("room:presence_status", {
                      roomKey: activeRoom.id,
                      userId: selfId,
                      status: nextStatus,
                    });
                  }
                }}
                className="flex-1 bg-transparent font-semibold text-[#1c1926] focus:outline-none"
              >
                {MEMBER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {(activeRoom.peers || []).map((peer) => {
                const isPeerSelf = String(peer.id) === selfId || peer.name === selfName;
                const isPeerOnline = isPeerSelf || store.isTrialMode || onlineUserIds.includes(String(peer.id));
                const canModeratePeer = isModOrHost && !isPeerSelf && peer.role !== "host";

                return (
                  <div
                    key={peer.id}
                    className="p-2.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <span className="w-7 h-7 rounded-full bg-[#1c1926] text-white font-semibold inline-flex items-center justify-center text-[11px]">
                            {peer.initials}
                          </span>
                          <span
                            className={`w-2.5 h-2.5 rounded-full border-2 border-white absolute -bottom-0.5 -right-0.5 ${
                              isPeerOnline ? "bg-[#10b981]" : "bg-[#cbd5e1]"
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-[#1c1926] truncate">{peer.name}</p>
                            {peer.role === "host" && (
                              <span className="px-1.5 py-0.5 rounded bg-[#efe9fd] text-[#5b21b6] text-[10px] font-semibold inline-flex items-center gap-0.5">
                                <Crown className="w-2.5 h-2.5" /> Host
                              </span>
                            )}
                            {peer.role === "moderator" && (
                              <span className="px-1.5 py-0.5 rounded bg-[#e0f2fe] text-[#0369a1] text-[10px] font-semibold inline-flex items-center gap-0.5">
                                <Shield className="w-2.5 h-2.5" /> Mod
                              </span>
                            )}
                            {peer.muted && (
                              <span className="px-1.5 py-0.5 rounded bg-[#fef2f2] text-[#dc2626] text-[10px] font-semibold">
                                Muted
                              </span>
                            )}
                          </div>
                          <p className="text-[#686274] text-[11px]">{peer.status}</p>
                        </div>
                      </div>
                      <span className="font-code-mono text-[#059669] shrink-0">{peer.streak}d</span>
                    </div>

                    {canModeratePeer && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#e9e4d9]">
                        {isHost && (
                          <button
                            type="button"
                            onClick={() =>
                              updateRoomMember(activeRoom.id, peer.id, {
                                role: peer.role === "moderator" ? "member" : "moderator",
                              })
                            }
                            className="px-2 py-0.5 rounded bg-white border border-[#e9e4d9] text-[10px] font-semibold text-[#3e3a47] hover:border-[#7c3aed]"
                          >
                            {peer.role === "moderator" ? "Demote" : "Make Mod"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateRoomMember(activeRoom.id, peer.id, { muted: !peer.muted })
                          }
                          className="px-2 py-0.5 rounded bg-white border border-[#e9e4d9] text-[10px] font-semibold text-[#3e3a47] inline-flex items-center gap-1"
                        >
                          {peer.muted ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                          {peer.muted ? "Unmute" : "Mute"}
                        </button>
                        <button
                          type="button"
                          onClick={() => kickRoomMember(activeRoom.id, peer.id, { ban: false })}
                          className="px-2 py-0.5 rounded bg-white border border-[#e9e4d9] text-[10px] font-semibold text-[#d97706] inline-flex items-center gap-1"
                        >
                          <UserX className="w-3 h-3" /> Kick
                        </button>
                        <button
                          type="button"
                          onClick={() => kickRoomMember(activeRoom.id, peer.id, { ban: true })}
                          className="px-2 py-0.5 rounded bg-[#fef2f2] border border-[#fecaca] text-[10px] font-semibold text-[#dc2626] inline-flex items-center gap-1"
                        >
                          <Ban className="w-3 h-3" /> Ban
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* CENTER/RIGHT COLUMN: Tabbed Chat · Goals · Shared StudeQ Library */}
        <section className="lg:col-span-8 card-paper p-5 flex flex-col justify-between min-h-[460px] space-y-4">
          {/* Studio Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e9e4d9]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("chat")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === "chat"
                    ? "bg-[#7c3aed] text-white"
                    : "bg-[#fbfaf6] text-[#3e3a47] border border-[#e9e4d9]"
                }`}
              >
                Room Chat ({(activeRoom.messages || []).length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("goals")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                  activeTab === "goals"
                    ? "bg-[#7c3aed] text-white"
                    : "bg-[#fbfaf6] text-[#3e3a47] border border-[#e9e4d9]"
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                Goals ({completedGoals}/{totalGoals})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("library")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                  activeTab === "library"
                    ? "bg-[#7c3aed] text-white"
                    : "bg-[#fbfaf6] text-[#3e3a47] border border-[#e9e4d9]"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Shared Library ({(activeRoom.sharedAssets || []).length})
              </button>
            </div>
          </div>

          {/* TAB 1: CHAT */}
          {activeTab === "chat" && (
            <>
              {pinnedMessages.length > 0 && (
                <div className="p-3 rounded-xl bg-[#efe9fd]/60 border border-[#d9ccf8] space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5b21b6]">
                    <Pin className="w-3 h-3" /> Pinned ({pinnedMessages.length})
                  </div>
                  {pinnedMessages.slice(-2).map((pm) => (
                    <p key={pm.id} className="text-xs text-[#1c1926] truncate">
                      <span className="font-semibold">{pm.sender}:</span> {pm.text}
                    </p>
                  ))}
                </div>
              )}

              <div className="flex-1 space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {(activeRoom.messages || []).map((m) => {
                  if (m.type === "system") {
                    return (
                      <div key={m.id} className="text-center">
                        <span className="inline-block px-3 py-1 rounded-full bg-[#f3efe6] text-[11px] text-[#686274]">
                          {m.text} · {m.time}
                        </span>
                      </div>
                    );
                  }

                  const canDeleteMsg =
                    !m.deleted && (isModOrHost || String(m.senderId) === selfId || m.sender === selfName);

                  return (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl border text-sm space-y-2 ${
                        m.pinned
                          ? "bg-[#efe9fd]/35 border-[#d9ccf8]"
                          : "bg-[#fbfaf6] border-[#e9e4d9]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#7c3aed]">{m.sender}</span>
                          {m.pinned && <Pin className="w-3 h-3 text-[#7c3aed]" />}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[#686274] font-code-mono text-[11px]">{m.time}</span>
                          {!m.deleted && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label="Reply to message"
                                onClick={() => setReplyingTo(m)}
                                className="p-1 rounded hover:bg-white text-[#686274] hover:text-[#1c1926]"
                              >
                                <Reply className="w-3 h-3" />
                              </button>
                              {isModOrHost && (
                                <button
                                  type="button"
                                  aria-label={m.pinned ? "Unpin message" : "Pin message"}
                                  onClick={() => toggleRoomPin(activeRoom.id, m.id)}
                                  className="p-1 rounded hover:bg-white text-[#686274] hover:text-[#7c3aed]"
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                              )}
                              {canDeleteMsg && (
                                <button
                                  type="button"
                                  aria-label="Delete message"
                                  onClick={() => deleteRoomMessage(activeRoom.id, m.id)}
                                  className="p-1 rounded hover:bg-white text-[#686274] hover:text-[#dc2626]"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {m.replyTo?.text && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-white border-l-2 border-[#7c3aed] text-xs text-[#686274]">
                          <span className="font-semibold text-[#1c1926]">{m.replyTo.sender}: </span>
                          {m.replyTo.text}
                        </div>
                      )}

                      <p className={m.deleted ? "italic text-[#686274] text-xs" : "text-[#1c1926]"}>
                        {renderMessageTextWithMentions(m.text)}
                      </p>

                      {m.assetRef && !m.deleted && (
                        <button
                          type="button"
                          onClick={() => handleInspectAsset(m.assetRef)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d9ccf8] text-xs font-semibold text-[#5b21b6] hover:bg-[#efe9fd]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect Shared {String(m.assetRef.assetType || "Asset").toUpperCase()} (Read-Only)
                        </button>
                      )}

                      {!m.deleted && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {(m.reactions || []).map((rx) => (
                            <button
                              key={rx.emoji}
                              type="button"
                              onClick={() => toggleRoomReaction(activeRoom.id, m.id, rx.emoji)}
                              className="px-2 py-0.5 rounded-full bg-white border border-[#d9ccf8] text-xs inline-flex items-center gap-1"
                            >
                              <span>{rx.emoji}</span>
                              <span className="font-code-mono text-[10px] text-[#5b21b6]">
                                {rx.userIds?.length || 1}
                              </span>
                            </button>
                          ))}
                          <div className="flex items-center gap-0.5 ml-auto">
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                aria-label={`React ${emoji}`}
                                onClick={() => toggleRoomReaction(activeRoom.id, m.id, emoji)}
                                className="px-1.5 py-0.5 rounded hover:bg-white text-xs opacity-70 hover:opacity-100"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeTypers.length > 0 && (
                <p className="text-[11px] text-[#7c3aed] italic">
                  {activeTypers.join(", ")} {activeTypers.length === 1 ? "is" : "are"} typing...
                </p>
              )}

              {replyingTo && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#efe9fd]/60 border border-[#d9ccf8] text-xs">
                  <span className="truncate text-[#5b21b6]">
                    Replying to <strong>{replyingTo.sender}</strong>: {replyingTo.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="text-[#5b21b6] hover:text-[#1c1926]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSend} className="flex gap-2 pt-3 border-t border-[#e9e4d9]">
                <input
                  type="text"
                  disabled={isSelfMuted}
                  value={chatText}
                  onChange={(e) => handleTypingChange(e.target.value)}
                  placeholder={
                    isSelfMuted
                      ? "You are currently muted by a room moderator..."
                      : "Share a deck, ask a doubt, or rally the study room..."
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isSelfMuted}
                  aria-label="Send Room Message"
                  className="btn-violet px-4 py-2.5 text-sm disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}

          {/* TAB 2: COLLABORATIVE GOALS */}
          {activeTab === "goals" && (
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                {totalGoals > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1c1926]">Group Goal Progress</span>
                      <span className="font-code-mono text-[#7c3aed]">
                        {Math.round((completedGoals / totalGoals) * 100)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#f3efe6] overflow-hidden">
                      <div
                        className="h-full bg-[#7c3aed] transition-all"
                        style={{ width: `${Math.round((completedGoals / totalGoals) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {(activeRoom.goals || []).length === 0 ? (
                    <p className="text-xs text-[#686274] text-center py-8">
                      No group study goals yet. Add a shared milestone below!
                    </p>
                  ) : (
                    (activeRoom.goals || []).map((g) => (
                      <div
                        key={g.id}
                        className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-center justify-between gap-3"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={Boolean(g.done)}
                            onChange={() => toggleRoomGoal(activeRoom.id, g.id, !g.done)}
                            className="w-4 h-4 accent-[#7c3aed]"
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                g.done ? "line-through text-[#686274]" : "text-[#1c1926]"
                              }`}
                            >
                              {g.title}
                            </p>
                            {g.createdByName && (
                              <p className="text-[11px] text-[#686274]">Added by {g.createdByName}</p>
                            )}
                          </div>
                        </label>
                        <button
                          type="button"
                          aria-label="Delete goal"
                          onClick={() => deleteRoomGoal(activeRoom.id, g.id)}
                          className="p-1.5 rounded-lg text-[#686274] hover:text-[#dc2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!goalInput.trim()) return;
                  await addRoomGoal(activeRoom.id, goalInput);
                  setGoalInput("");
                }}
                className="flex gap-2 pt-3 border-t border-[#e9e4d9]"
              >
                <input
                  type="text"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  placeholder="Add a shared study goal (e.g., Finish Ch.7 mechanisms)..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
                />
                <button type="submit" className="btn-violet px-4 py-2.5 text-xs">
                  Add Goal
                </button>
              </form>
            </div>
          )}

          {/* TAB 3: SHARED LIVE READ-ONLY STUDEQ LIBRARY */}
          {activeTab === "library" && (
            <div className="flex-1 space-y-4">
              <form
                onSubmit={handleShareAssetSubmit}
                className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-3"
              >
                <p className="text-xs font-semibold text-[#1c1926] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
                  Share a Live Read-Only StudeQ Asset with the Room
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    aria-label="Asset Type"
                    value={shareAssetType}
                    onChange={(e) => setShareAssetType(e.target.value)}
                    className="sm:col-span-3 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs font-semibold"
                  >
                    <option value="note">Note</option>
                    <option value="deck">Flashcard Deck</option>
                    <option value="quiz">Quiz</option>
                    <option value="rag">RAG Notebook</option>
                  </select>
                  <select
                    aria-label="Select StudeQ Asset"
                    value={shareAssetId}
                    onChange={(e) => setShareAssetId(e.target.value)}
                    className="sm:col-span-6 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs"
                  >
                    {shareableItems.length === 0 ? (
                      <option value="">No items available in this category</option>
                    ) : (
                      shareableItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="submit"
                    disabled={!shareAssetId}
                    className="sm:col-span-3 btn-violet py-2 px-3 text-xs disabled:opacity-50"
                  >
                    Share Read-Only
                  </button>
                </div>
              </form>

              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {(activeRoom.sharedAssets || []).length === 0 ? (
                  <p className="text-xs text-[#686274] text-center py-8">
                    No shared materials yet. Share a Note, Flashcard Deck, Quiz, or RAG Notebook above for live read-only access.
                  </p>
                ) : (
                  (activeRoom.sharedAssets || []).map((asset) => {
                    const canRevoke = isModOrHost || String(asset.sharedById) === selfId;
                    return (
                      <div
                        key={asset.id}
                        className="p-3.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="p-2 rounded-lg bg-[#efe9fd] text-[#5b21b6]">
                            {asset.assetType === "deck" ? (
                              <Layers className="w-4 h-4" />
                            ) : asset.assetType === "note" ? (
                              <FileText className="w-4 h-4" />
                            ) : (
                              <BookOpen className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1c1926] truncate">{asset.title}</p>
                            <p className="text-[11px] text-[#686274]">
                              {String(asset.assetType || "").toUpperCase()} · Shared by {asset.sharedByName} · Read-Only
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleInspectAsset(asset)}
                            className="px-3 py-1.5 rounded-lg bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Open
                          </button>
                          {canRevoke && (
                            <button
                              type="button"
                              onClick={() => revokeRoomAsset(activeRoom.id, asset.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-[#dc2626] text-xs font-semibold"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Read-Only Shared Asset Viewer Modal */}
      {inspectingAsset && (
        <div
          role="dialog"
          aria-label="Read-Only Shared Asset Viewer"
          className="fixed inset-0 z-50 bg-[#1c1926]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="card-paper max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#e9e4d9] pb-3">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[10px] font-code-mono font-semibold uppercase">
                  Live Read-Only · {inspectingAsset.sharedAsset?.assetType}
                </span>
                <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] mt-1">
                  {inspectingAsset.sharedAsset?.title || "Shared Material"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close Viewer"
                onClick={() => setInspectingAsset(null)}
                className="p-1.5 rounded-lg hover:bg-[#fbfaf6] text-[#686274]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectLoading ? (
              <p className="text-sm text-[#686274] py-6 text-center">Loading live read-only content...</p>
            ) : inspectingAsset.error ? (
              <p className="text-sm text-[#dc2626]">{inspectingAsset.error}</p>
            ) : inspectingAsset.content ? (
              <div className="space-y-3 text-sm text-[#3e3a47]">
                {inspectingAsset.content.summary && (
                  <p className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
                    {inspectingAsset.content.summary}
                  </p>
                )}
                {Array.isArray(inspectingAsset.content.sections) &&
                  inspectingAsset.content.sections.map((sec, idx) => (
                    <div key={idx} className="space-y-1">
                      <h3 className="font-semibold text-[#1c1926]">{sec.heading}</h3>
                      <p>{sec.body}</p>
                    </div>
                  ))}
                {Array.isArray(inspectingAsset.content.cards) && (
                  <div className="space-y-2">
                    {inspectingAsset.content.cards.slice(0, 12).map((c, idx) => (
                      <div key={c.id || idx} className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
                        <p className="font-semibold text-[#1c1926]">Q: {c.front}</p>
                        <p className="text-xs text-[#686274] mt-1">A: {c.back}</p>
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(inspectingAsset.content.questions) && (
                  <div className="space-y-2">
                    {inspectingAsset.content.questions.slice(0, 10).map((qq, idx) => (
                      <div key={qq.id || idx} className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
                        <p className="font-semibold text-[#1c1926]">
                          {idx + 1}. {qq.prompt}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-[#686274]">
                No preview body available for this asset.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
