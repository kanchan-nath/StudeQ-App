import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, Check, ArrowRight, ArrowLeft, GraduationCap, Clock } from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";

const GOALS = [
  "Ace Midterms & Finals",
  "Medical / STEM Board Prep",
  "Research & Literature Review",
  "Daily Lecture Mastery",
];

const COURSE_PRESETS = [
  "Organic Chemistry II",
  "Cell Biology & Genetics",
  "Macroeconomics",
  "Advanced Calculus",
  "Cognitive Neuroscience",
  "Linear Algebra",
];

export default function OnboardingPage() {
  const { store, completeOnboarding } = useWorkspace();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [goal, setGoal] = useState(store.preferences?.goal || GOALS[0]);
  const [courses, setCourses] = useState(
    store.preferences?.courses || COURSE_PRESETS.slice(0, 4)
  );
  const [customCourse, setCustomCourse] = useState("");
  const [courseError, setCourseError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [dailyMinutesGoal, setDailyMinutesGoal] = useState(
    store.preferences?.dailyMinutesGoal || 45
  );
  const [preferredFormat, setPreferredFormat] = useState(
    store.preferences?.preferredFormat || "cornell"
  );

  const toggleCourse = (c) => {
    setCourseError("");
    setCourses((prev) =>
      prev.includes(c) ? prev.filter((item) => item !== c) : [...prev, c]
    );
  };

  const handleAddCustom = (e) => {
    e.preventDefault();
    const clean = customCourse.trim();
    if (!clean) {
      setCourseError("Please enter a course name before adding.");
      return;
    }
    if (courses.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCourseError(`"${clean}" is already in your active courses.`);
      return;
    }
    setCourseError("");
    setCourses((prev) => [...prev, clean]);
    setCustomCourse("");
  };

  const handleFinish = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await completeOnboarding({
        goal,
        courses: courses.length ? courses : COURSE_PRESETS.slice(0, 2),
        dailyMinutesGoal,
        preferredFormat,
      });
      navigate("/dashboard");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-4 md:py-8 space-y-6">
      <div className="text-center space-y-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#efe9fd] text-[#5b21b6] text-xs font-code-mono font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          Step {step} of 3 · Personalize Your Studio
        </span>
        <h1 className="font-display-serif text-3xl font-semibold text-[#1c1926]">
          Configure Your <span className="italic text-[#7c3aed]">Learning Engine</span>
        </h1>
        <div className="h-1.5 max-w-xs mx-auto rounded-full bg-[#e9e4d9] overflow-hidden mt-3">
          <div
            className="h-full bg-[#7c3aed] transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>
      </div>

      <section className="card-paper p-6 md:p-8 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-[#7c3aed]" />
              What is your primary goal this term?
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GOALS.map((g) => {
                const selected = goal === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGoal(g)}
                    className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between ${
                      selected
                        ? "bg-[#efe9fd] border-[#7c3aed] text-[#1c1926] font-semibold"
                        : "bg-[#fbfaf6] border-[#e9e4d9] text-[#3e3a47] hover:border-[#d9ccf8]"
                    }`}
                  >
                    <span className="text-sm">{g}</span>
                    {selected && <Check className="w-4 h-4 text-[#7c3aed]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
              Pick your active courses
            </h2>
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set([...COURSE_PRESETS, ...courses])).map((c) => {
                const active = courses.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCourse(c)}
                    className={`px-3.5 py-2 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                        : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9]"
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
            <form onSubmit={handleAddCustom} className="flex gap-2 pt-2">
              <input
                type="text"
                aria-label="Custom course name"
                value={customCourse}
                onChange={(e) => {
                  setCustomCourse(e.target.value);
                  if (courseError) setCourseError("");
                }}
                placeholder="Add custom course (e.g., Quantum Mechanics)..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926] hover:bg-[#e9e4d9]"
              >
                + Add Course
              </button>
            </form>
            {courseError && (
              <p role="alert" className="text-xs font-medium text-[#b91c1c] bg-[#fef2f2] border border-[#b91c1c]/20 rounded-xl px-3 py-2">
                {courseError}
              </p>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="space-y-2">
              <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#7c3aed]" />
                Daily active recall target
              </h2>
              <div className="grid grid-cols-3 gap-3">
                {[25, 45, 90].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDailyMinutesGoal(mins)}
                    className={`py-3 rounded-xl border text-sm font-code-mono font-semibold ${
                      dailyMinutesGoal === mins
                        ? "bg-[#efe9fd] border-[#7c3aed] text-[#5b21b6]"
                        : "bg-[#fbfaf6] border-[#e9e4d9] text-[#3e3a47]"
                    }`}
                  >
                    {mins} min/day
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-[#1c1926]">Default Note Format</p>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: "cornell", label: "Cornell Grid" },
                  { id: "outline", label: "Bullet Outline" },
                  { id: "bionic", label: "Bionic Read" },
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setPreferredFormat(fmt.id)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-medium ${
                      preferredFormat === fmt.id
                        ? "bg-[#1c1926] text-white border-[#1c1926]"
                        : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9]"
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-[#e9e4d9]">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="px-4 py-2 rounded-xl bg-[#f3efe6] text-sm font-medium text-[#1c1926] disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(3, s + 1))}
              className="btn-violet px-5 py-2 text-sm inline-flex items-center gap-1.5"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleFinish}
              className="btn-violet px-5 py-2 text-sm inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Finish & Launch Dashboard"}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
