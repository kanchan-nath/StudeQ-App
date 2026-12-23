import { useState, useMemo } from "react";
import { Gamepad2, Zap, Trophy, RotateCcw, Sparkles } from "lucide-react";
import {
  ARCADE_GAMES,
  buildSpeedMatchPairs,
  build2048Round,
  buildJeoPartyBoard,
  computeArcadeXp,
} from "../../lib/studyArcade.js";

export default function StudyArcadeHub({ decks = [] }) {
  const [activeGame, setActiveGame] = useState("speed_match");
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  // Speed Match state
  const matchData = useMemo(() => buildSpeedMatchPairs(decks, 6), [decks]);
  const [selectedPrompt, setSelectedPrompt] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const [matchFeedback, setMatchFeedback] = useState("");

  // 2048 Quiz state
  const [round2048, setRound2048] = useState(0);
  const [tileValue, setTileValue] = useState(2);
  const [quiz2048Msg, setQuiz2048Msg] = useState("");
  const current2048 = useMemo(() => build2048Round(decks, round2048), [decks, round2048]);

  // Jeo-Party state
  const jeoBoard = useMemo(() => buildJeoPartyBoard(decks), [decks]);
  const [answeredClues, setAnsweredClues] = useState([]);
  const [activeClue, setActiveClue] = useState(null);
  const [clueRevealed, setClueRevealed] = useState(false);

  const earnedXp = computeArcadeXp(score, streak);

  const handleReset = () => {
    setScore(0);
    setStreak(0);
    setSelectedPrompt(null);
    setMatchedIds([]);
    setMatchFeedback("");
    setRound2048(0);
    setTileValue(2);
    setQuiz2048Msg("");
    setAnsweredClues([]);
    setActiveClue(null);
    setClueRevealed(false);
  };

  const handlePickAnswerTile = (ansTile) => {
    if (!selectedPrompt || matchedIds.includes(ansTile.pairId)) return;
    if (selectedPrompt.pairId === ansTile.pairId) {
      setMatchedIds((prev) => [...prev, ansTile.pairId]);
      setScore((s) => s + 100);
      setStreak((st) => st + 1);
      setMatchFeedback("Matched! +100 pts");
    } else {
      setStreak(0);
      setMatchFeedback("Mismatch — try another pair.");
    }
    setSelectedPrompt(null);
  };

  const handleAnswer2048 = (option) => {
    if (option === current2048.correctAnswer) {
      const nextTile = Math.min(2048, tileValue * 2);
      setTileValue(nextTile);
      setScore((s) => s + nextTile);
      setStreak((st) => st + 1);
      setQuiz2048Msg(`Merged to ${nextTile}!`);
    } else {
      setStreak(0);
      setQuiz2048Msg(`Correct answer: ${current2048.correctAnswer}`);
    }
    setRound2048((r) => r + 1);
  };

  const handleGradeClue = (correct) => {
    if (!activeClue) return;
    setAnsweredClues((prev) => [...prev, activeClue.id]);
    if (correct) {
      setScore((s) => s + activeClue.points);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
    setActiveClue(null);
    setClueRevealed(false);
  };

  return (
    <section
      aria-label="Study Arcade"
      className="card-paper p-5 md:p-6 space-y-5 border-[#d9ccf8]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            GAMIFIED ACTIVE RECALL
          </span>
          <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] inline-flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-[#7c3aed]" />
            Study Arcade
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-code-mono">
          <span className="px-2.5 py-1 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold inline-flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" />
            Score: {score}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#fffbeb] text-[#d97706] font-semibold inline-flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" />
            Streak: {streak}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#ecfdf5] text-[#059669] font-semibold inline-flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            +{earnedXp} XP
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="px-2.5 py-1 rounded-xl bg-white border border-[#e9e4d9] text-[#3e3a47] hover:border-[#7c3aed] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      {/* Game Selector Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {ARCADE_GAMES.map((g) => {
          const active = activeGame === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGame(g.id)}
              className={`p-3 rounded-xl border text-left transition-colors ${
                active
                  ? "bg-[#efe9fd] border-[#7c3aed]"
                  : "bg-[#fbfaf6] border-[#e9e4d9] hover:border-[#7c3aed]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#1c1926]">{g.title}</span>
                <span className="text-[10px] font-code-mono px-2 py-0.5 rounded-full bg-white text-[#5b21b6] border border-[#d9ccf8]">
                  {g.badge}
                </span>
              </div>
              <p className="text-[11px] text-[#686274] mt-1">{g.desc}</p>
            </button>
          );
        })}
      </div>

      {/* GAME 1: SPEED MATCH */}
      {activeGame === "speed_match" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-[#686274]">
            <span>
              Matched {matchedIds.length} / {matchData.totalPairs} pairs
            </span>
            {matchFeedback && (
              <span className="font-semibold text-[#5b21b6]">{matchFeedback}</span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-2">
              <p className="text-[11px] font-code-mono uppercase text-[#686274]">Prompts</p>
              {matchData.prompts.map((tile) => {
                const done = matchedIds.includes(tile.pairId);
                const selected = selectedPrompt?.key === tile.key;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    disabled={done}
                    onClick={() => setSelectedPrompt(tile)}
                    className={`w-full p-3 rounded-xl border text-left text-xs font-medium transition-colors ${
                      done
                        ? "bg-[#ecfdf5] border-emerald-200 text-[#059669] opacity-60"
                        : selected
                        ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                        : "bg-white border-[#e9e4d9] text-[#1c1926] hover:border-[#7c3aed]"
                    }`}
                  >
                    {tile.text}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-code-mono uppercase text-[#686274]">Answers</p>
              {matchData.answers.map((tile) => {
                const done = matchedIds.includes(tile.pairId);
                return (
                  <button
                    key={tile.key}
                    type="button"
                    disabled={done}
                    onClick={() => handlePickAnswerTile(tile)}
                    className={`w-full p-3 rounded-xl border text-left text-xs font-medium transition-colors ${
                      done
                        ? "bg-[#ecfdf5] border-emerald-200 text-[#059669] opacity-60"
                        : "bg-[#fbfaf6] border-[#e9e4d9] text-[#1c1926] hover:border-[#7c3aed]"
                    }`}
                  >
                    {tile.text}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* GAME 2: 2048 QUIZ */}
      {activeGame === "quiz_2048" && (
        <div className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-code-mono text-[#7c3aed]">
              Topic: {current2048.topic}
            </span>
            <span className="px-3 py-1 rounded-xl bg-[#7c3aed] text-white font-code-mono text-sm font-bold">
              Tile: {tileValue}
            </span>
          </div>
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">
            {current2048.prompt}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {current2048.options.map((opt, idx) => (
              <button
                key={`${opt}-${idx}`}
                type="button"
                onClick={() => handleAnswer2048(opt)}
                className="p-3 rounded-xl bg-white border border-[#e9e4d9] text-left text-xs font-semibold text-[#1c1926] hover:border-[#7c3aed] hover:bg-[#efe9fd]/40"
              >
                {opt}
              </button>
            ))}
          </div>
          {quiz2048Msg && (
            <p className="text-xs font-semibold text-[#059669]">{quiz2048Msg}</p>
          )}
        </div>
      )}

      {/* GAME 3: JEO-PARTY! */}
      {activeGame === "jeo_party" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            {jeoBoard.map((cat) => (
              <div key={cat.name} className="space-y-2">
                <div className="p-2 rounded-xl bg-[#efe9fd] border border-[#d9ccf8] text-center text-xs font-semibold text-[#5b21b6] truncate">
                  {cat.name}
                </div>
                {cat.clues.map((clue) => {
                  const used = answeredClues.includes(clue.id);
                  return (
                    <button
                      key={clue.id}
                      type="button"
                      disabled={used}
                      onClick={() => {
                        setActiveClue(clue);
                        setClueRevealed(false);
                      }}
                      className={`w-full py-3 rounded-xl border font-code-mono text-sm font-bold transition-colors ${
                        used
                          ? "bg-[#f3efe6] border-[#e9e4d9] text-[#686274] opacity-50"
                          : "bg-white border-[#d9ccf8] text-[#7c3aed] hover:bg-[#7c3aed] hover:text-white"
                      }`}
                    >
                      ${clue.points}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {activeClue && (
            <div className="p-4 rounded-xl bg-[#efe9fd]/50 border border-[#7c3aed] space-y-3">
              <p className="text-xs font-code-mono text-[#5b21b6]">
                {activeClue.topic} · ${activeClue.points}
              </p>
              <p className="font-display-serif text-base font-semibold text-[#1c1926]">
                {activeClue.prompt}
              </p>
              {!clueRevealed ? (
                <button
                  type="button"
                  onClick={() => setClueRevealed(true)}
                  className="btn-violet px-4 py-1.5 text-xs"
                >
                  Reveal Answer
                </button>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-sm font-semibold text-[#059669]">
                    Answer: {activeClue.answer}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleGradeClue(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#059669] text-white text-xs font-semibold"
                    >
                      I Got It (+${activeClue.points})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGradeClue(false)}
                      className="px-3.5 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#686274]"
                    >
                      Missed
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
