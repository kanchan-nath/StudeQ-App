/**
 * Pure client-side Timetable domain helpers for Trial-mode parity,
 * semantic styling, recurrence expansion, conflict detection, free-slot finding,
 * deterministic auto-scheduling, RFC 5545 .ics parsing, and Google Calendar links.
 */

export const EVENT_TYPE_META = {
  lecture: {
    label: "Lecture",
    bg: "bg-[#eef2ff]",
    border: "border-[#c7d2fe]",
    text: "text-[#3730a3]",
    dot: "bg-[#4f46e5]",
  },
  lab: {
    label: "Lab",
    bg: "bg-[#f0fdfa]",
    border: "border-[#99f6e4]",
    text: "text-[#115e59]",
    dot: "bg-[#0d9488]",
  },
  study_block: {
    label: "Study Block",
    bg: "bg-[#efe9fd]",
    border: "border-[#d9ccf8]",
    text: "text-[#5b21b6]",
    dot: "bg-[#7c3aed]",
  },
  exam: {
    label: "Exam",
    bg: "bg-[#fef2f2]",
    border: "border-[#fecaca]",
    text: "text-[#b91c1c]",
    dot: "bg-[#dc2626]",
  },
  assignment_deadline: {
    label: "Deadline",
    bg: "bg-[#fffbeb]",
    border: "border-[#fde68a]",
    text: "text-[#b45309]",
    dot: "bg-[#d97706]",
  },
  fsrs_review: {
    label: "FSRS Review",
    bg: "bg-[#ecfdf5]",
    border: "border-[#a7f3d0]",
    text: "text-[#047857]",
    dot: "bg-[#059669]",
  },
  study_room: {
    label: "Study Room",
    bg: "bg-[#f5f3ff]",
    border: "border-[#ddd6fe]",
    text: "text-[#6d28d9]",
    dot: "bg-[#8b5cf6]",
  },
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_TO_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export const pad2 = (n) => String(n).padStart(2, "0");

export function formatYmdLocal(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseYmd(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) return null;
  return dt;
}

export function addDaysYmd(ymd, deltaDays) {
  const dt = parseYmd(ymd);
  if (!dt) return ymd;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getDayOfWeekYmd(ymd) {
  const dt = parseYmd(ymd);
  return dt ? DAY_NAMES[dt.getUTCDay()] : "Mon";
}

export function getWeekStartYmd(anchorYmd) {
  const dt = parseYmd(anchorYmd) || parseYmd(formatYmdLocal(new Date()));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDaysYmd(
    `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`,
    diffToMon
  );
}

export function normalizeTimeHm(timeStr = "09:00") {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || "").trim());
  if (!m) return "09:00";
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return `${pad2(hh)}:${pad2(mm)}`;
}

export function timeHmToMinutes(timeStr = "09:00") {
  const [hh, mm] = normalizeTimeHm(timeStr).split(":").map(Number);
  return hh * 60 + mm;
}

export function resolveNextDateForWeekday(dayName = "Mon", baseYmd = formatYmdLocal(new Date())) {
  const dt = parseYmd(baseYmd) || parseYmd(formatYmdLocal(new Date()));
  const targetIdx = DAY_TO_INDEX[dayName] ?? 1;
  const diff = (targetIdx - dt.getUTCDay() + 7) % 7;
  return addDaysYmd(
    `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`,
    diff
  );
}

export function toUtcMs(ymd, timeHm) {
  const dt = parseYmd(ymd);
  if (!dt) return Date.now();
  const [hh, mm] = normalizeTimeHm(timeHm).split(":").map(Number);
  return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), hh, mm, 0, 0);
}

export function expandTimetableClient(events = [], { rangeStart, rangeEnd } = {}) {
  const startYmd = parseYmd(rangeStart) ? rangeStart : getWeekStartYmd(formatYmdLocal(new Date()));
  const endYmd = parseYmd(rangeEnd) ? rangeEnd : addDaysYmd(startYmd, 6);
  const scanStart = addDaysYmd(startYmd, -1);

  const overrides = new Set();
  for (const ev of events) {
    if (ev?.seriesId && ev?.originalDate) {
      overrides.add(`${String(ev.seriesId)}::${ev.originalDate}`);
    }
  }

  const out = [];
  for (const ev of events) {
    if (!ev) continue;
    const id = String(ev.id || ev._id || "");
    const baseDate = parseYmd(ev.startDate)
      ? ev.startDate
      : resolveNextDateForWeekday(ev.day || "Mon", startYmd);
    const timeHm = ev.allDay ? "00:00" : normalizeTimeHm(ev.time || "09:00");
    const durMin = ev.allDay ? 1440 : Math.max(5, Number(ev.durationMin || 50));
    const rec = ev.recurrence || { freq: "none" };
    const freq = rec.freq || "none";

    if (freq === "none") {
      if (baseDate >= scanStart && baseDate <= endYmd) {
        const startMs = toUtcMs(baseDate, timeHm);
        out.push({
          ...ev,
          id,
          instanceId: `${id}::${baseDate}`,
          occurrenceDate: baseDate,
          day: getDayOfWeekYmd(baseDate),
          time: timeHm,
          durationMin: durMin,
          startMs,
          endMs: startMs + durMin * 60000,
          isRecurringInstance: Boolean(ev.seriesId),
        });
      }
      continue;
    }

    const excluded = new Set(Array.isArray(ev.excludedDates) ? ev.excludedDates : []);
    const seriesEnd = parseYmd(rec.endDate) && rec.endDate < endYmd ? rec.endDate : endYmd;
    const interval = Math.max(1, Number(rec.interval || 1));
    const weekStep = freq === "biweekly" ? 2 * interval : interval;
    const daysSet = new Set(
      Array.isArray(rec.daysOfWeek) && rec.daysOfWeek.length
        ? rec.daysOfWeek
        : [getDayOfWeekYmd(baseDate)]
    );

    if (freq === "monthly") {
      const baseParsed = parseYmd(baseDate);
      const anchorDay = Number(rec.anchorDay || baseParsed.getUTCDate());
      let y = baseParsed.getUTCFullYear();
      let m = baseParsed.getUTCMonth();
      for (let guard = 0; guard < 120; guard += 1) {
        const maxD = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
        const occYmd = `${y}-${pad2(m + 1)}-${pad2(Math.min(anchorDay, maxD))}`;
        if (occYmd > seriesEnd) break;
        if (occYmd >= baseDate && occYmd >= scanStart && !excluded.has(occYmd) && !overrides.has(`${id}::${occYmd}`)) {
          const startMs = toUtcMs(occYmd, timeHm);
          out.push({
            ...ev,
            id,
            instanceId: `${id}::${occYmd}`,
            occurrenceDate: occYmd,
            day: getDayOfWeekYmd(occYmd),
            time: timeHm,
            durationMin: durMin,
            startMs,
            endMs: startMs + durMin * 60000,
            isRecurringInstance: true,
          });
        }
        m += interval;
        while (m >= 12) {
          m -= 12;
          y += 1;
        }
      }
      continue;
    }

    const baseDays = Math.floor(parseYmd(baseDate).getTime() / 86400000);
    let cursor = baseDate > scanStart ? baseDate : scanStart;
    for (let guard = 0; guard < 180 && cursor <= seriesEnd; guard += 1) {
      const curDays = Math.floor(parseYmd(cursor).getTime() / 86400000);
      const diff = curDays - baseDays;
      let match = false;
      if (diff >= 0) {
        if (freq === "daily") match = diff % interval === 0;
        else {
          const wIdx = Math.floor(diff / 7);
          match = wIdx % weekStep === 0 && daysSet.has(getDayOfWeekYmd(cursor));
        }
      }
      if (match && !excluded.has(cursor) && !overrides.has(`${id}::${cursor}`)) {
        const startMs = toUtcMs(cursor, timeHm);
        out.push({
          ...ev,
          id,
          instanceId: `${id}::${cursor}`,
          occurrenceDate: cursor,
          day: getDayOfWeekYmd(cursor),
          time: timeHm,
          durationMin: durMin,
          startMs,
          endMs: startMs + durMin * 60000,
          isRecurringInstance: true,
        });
      }
      cursor = addDaysYmd(cursor, 1);
    }
  }

  return out.sort((a, b) => a.startMs - b.startMs);
}

export function detectTimetableConflictsClient(candidate, occurrences = [], { ignoreEventId = null } = {}) {
  if (!candidate || candidate.allDay) return [];
  const startMs = candidate.startMs ?? toUtcMs(candidate.startDate, candidate.time);
  const endMs = candidate.endMs ?? startMs + Number(candidate.durationMin || 50) * 60000;
  const conflicts = [];
  for (const occ of occurrences) {
    if (!occ || occ.allDay || occ.status === "skipped" || occ.status === "missed") continue;
    if (ignoreEventId && String(occ.id) === String(ignoreEventId)) continue;
    if (startMs < occ.endMs && occ.startMs < endMs) {
      conflicts.push({
        id: occ.id,
        title: occ.title,
        time: occ.time,
        occurrenceDate: occ.occurrenceDate,
        overlapMin: Math.round((Math.min(endMs, occ.endMs) - Math.max(startMs, occ.startMs)) / 60000),
      });
    }
  }
  return conflicts;
}

export function findFreeSlotsClient(
  occurrences = [],
  { from, to, durationMin = 45, wakeStartMin = 420, wakeEndMin = 1380 } = {}
) {
  const dur = Math.max(5, Number(durationMin || 45));
  if (dur > wakeEndMin - wakeStartMin) {
    return { slots: [], diagnostics: { reason: "duration_exceeds_daily_window" } };
  }
  const startYmd = parseYmd(from) ? from : formatYmdLocal(new Date());
  const endYmd = parseYmd(to) ? to : addDaysYmd(startYmd, 6);
  const slots = [];
  let cursor = startYmd;

  for (let guard = 0; guard < 30 && cursor <= endYmd && slots.length < 24; guard += 1) {
    const dayStartMs = toUtcMs(cursor, `${pad2(Math.floor(wakeStartMin / 60))}:${pad2(wakeStartMin % 60)}`);
    const dayEndMs = dayStartMs + (wakeEndMin - wakeStartMin) * 60000;
    const busy = [];
    for (const occ of occurrences) {
      if (!occ || occ.allDay || occ.status === "skipped" || occ.status === "missed") continue;
      const s = Math.max(dayStartMs, occ.startMs);
      const e = Math.min(dayEndMs, occ.endMs);
      if (e > s) busy.push([s, e]);
    }
    busy.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const iv of busy) {
      if (!merged.length || iv[0] > merged[merged.length - 1][1]) merged.push([...iv]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
    }
    let ptr = dayStartMs;
    for (const [s, e] of merged) {
      if (s - ptr >= dur * 60000) {
        const off = Math.round((ptr - dayStartMs) / 60000) + wakeStartMin;
        slots.push({
          startDate: cursor,
          day: getDayOfWeekYmd(cursor),
          time: `${pad2(Math.floor(off / 60))}:${pad2(off % 60)}`,
          durationMin: dur,
          availableGapMin: Math.round((s - ptr) / 60000),
        });
      }
      ptr = Math.max(ptr, e);
    }
    if (dayEndMs - ptr >= dur * 60000 && slots.length < 24) {
      const off = Math.round((ptr - dayStartMs) / 60000) + wakeStartMin;
      slots.push({
        startDate: cursor,
        day: getDayOfWeekYmd(cursor),
        time: `${pad2(Math.floor(off / 60))}:${pad2(off % 60)}`,
        durationMin: dur,
        availableGapMin: Math.round((dayEndMs - ptr) / 60000),
      });
    }
    cursor = addDaysYmd(cursor, 1);
  }
  return { slots, diagnostics: { reason: slots.length ? "ok" : "no_free_slots_in_window" } };
}

export function buildAutoScheduleClient({
  examTasks = [],
  decks = [],
  quizzes = [],
  existingOccurrences = [],
  from,
  to,
  dailyCapMin = 240,
  preferredWindow = "any",
  blockDurationMin = 45,
}) {
  const winMap = {
    morning: [360, 720],
    afternoon: [720, 1050],
    evening: [1050, 1380],
    any: [420, 1380],
  };
  const [wakeStartMin, wakeEndMin] = winMap[preferredWindow] || winMap.any;
  const candidates = [];

  for (const t of examTasks.filter((x) => !x.done)) {
    candidates.push({
      priority: Number(t.weight || 2) * 20 + 40,
      title: t.title,
      course: "Exam Plan",
      type: "study_block",
      durationMin: blockDurationMin,
      linkedResource: { kind: "focus_timer", resourceId: t.id, label: t.title, deepLinkPath: "/exam-plan" },
    });
  }
  for (const d of decks) {
    if (Number(d.dueCount || 0) > 0) {
      candidates.push({
        priority: 60 + Number(d.dueCount || 0) * 2,
        title: `FSRS Review: ${d.title}`,
        course: d.course || "General",
        type: "fsrs_review",
        durationMin: Math.min(blockDurationMin, 30),
        linkedResource: {
          kind: "flashcard_deck",
          resourceId: d.id,
          label: d.title,
          deepLinkPath: `/flashcards/${d.id}/study`,
        },
      });
    }
  }
  for (const q of quizzes) {
    const weak = q.lastAttempt?.weakTopics || [];
    if (weak.length) {
      candidates.push({
        priority: 75,
        title: `Remediate: ${weak[0]}`,
        course: q.course || "General",
        type: "study_block",
        durationMin: blockDurationMin,
        linkedResource: {
          kind: "quiz",
          resourceId: q.id,
          label: q.title,
          deepLinkPath: `/quizzes/${q.id}/run`,
        },
      });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const sim = [...existingOccurrences];
  const usedByDay = {};
  const previewBlocks = [];
  const unplacedItems = [];

  for (const item of candidates.slice(0, 20)) {
    const { slots } = findFreeSlotsClient(sim, {
      from,
      to,
      durationMin: item.durationMin,
      wakeStartMin,
      wakeEndMin,
    });
    const picked = slots.find((s) => (usedByDay[s.startDate] || 0) + item.durationMin <= dailyCapMin);
    if (!picked) {
      unplacedItems.push({ title: item.title, reason: slots.length ? "daily_cap_reached" : "no_fitting_gap" });
      continue;
    }
    usedByDay[picked.startDate] = (usedByDay[picked.startDate] || 0) + item.durationMin;
    const startMs = toUtcMs(picked.startDate, picked.time);
    const blk = {
      ...item,
      startDate: picked.startDate,
      day: picked.day,
      time: picked.time,
      status: "scheduled",
      source: "auto_scheduler",
      startIso: new Date(startMs).toISOString(),
      endIso: new Date(startMs + item.durationMin * 60000).toISOString(),
    };
    previewBlocks.push(blk);
    sim.push({
      ...blk,
      occurrenceDate: picked.startDate,
      startMs,
      endMs: startMs + item.durationMin * 60000,
    });
  }

  return {
    previewBlocks,
    unplacedItems,
    meta: {
      reason: previewBlocks.length ? "ok" : "no_pending_study_items",
      aiEnhanced: false,
      totalScheduledMin: previewBlocks.reduce((s, b) => s + b.durationMin, 0),
    },
  };
}

export function buildGoogleCalendarUrl(ev) {
  if (!ev?.title || !ev?.startIso) return "https://calendar.google.com";
  const fmt = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${ev.title}${ev.course ? ` (${ev.course})` : ""}`,
    dates: `${fmt(ev.startIso)}/${fmt(ev.endIso || ev.startIso)}`,
    details: ev.notes || "Scheduled via StudeQ Study Timetable",
    location: ev.location || "StudeQ Focus Studio",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function unfoldIcsLines(icsText = "") {
  const raw = String(icsText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = raw.split("\n");
  const unfolded = [];
  for (const line of lines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function parseIcsDateTime(val = "") {
  const clean = String(val || "").trim();
  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(clean);
  if (dtMatch) {
    const [, y, mo, d, hh, mm] = dtMatch;
    return {
      ymd: `${y}-${mo}-${d}`,
      time: `${hh}:${mm}`,
      allDay: false,
    };
  }
  const dMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (dMatch) {
    const [, y, mo, d] = dMatch;
    return {
      ymd: `${y}-${mo}-${d}`,
      time: "00:00",
      allDay: true,
    };
  }
  return null;
}

function parseIcsRrule(val = "") {
  const parts = String(val || "").split(";");
  const map = {};
  for (const p of parts) {
    const [k, v] = p.split("=");
    if (k && v) map[k.toUpperCase()] = v.toUpperCase();
  }
  const freqMap = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly" };
  const freq = freqMap[map.FREQ] || "none";
  if (freq === "none") return { freq: "none" };
  const icsDayMap = { SU: "Sun", MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat" };
  const daysOfWeek = map.BYDAY
    ? map.BYDAY.split(",").map((d) => icsDayMap[d.slice(-2)]).filter(Boolean)
    : [];
  let endDate = "";
  if (map.UNTIL) {
    const parsedUntil = parseIcsDateTime(map.UNTIL);
    if (parsedUntil) endDate = parsedUntil.ymd;
  }
  return {
    freq: freq === "weekly" && Number(map.INTERVAL) === 2 ? "biweekly" : freq,
    interval: Number(map.INTERVAL || 1),
    daysOfWeek,
    endDate,
  };
}

export function parseIcsClient(icsText = "") {
  const lines = unfoldIcsLines(icsText);
  const events = [];
  let cur = null;
  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      cur = {};
      continue;
    }
    if (upper === "END:VEVENT") {
      if (cur && cur.title && cur.startDate) {
        const startMs = toUtcMs(cur.startDate, cur.time || "09:00");
        const endMs = cur.endMs && cur.endMs > startMs ? cur.endMs : startMs + 50 * 60000;
        const durationMin = cur.allDay ? 1440 : Math.max(15, Math.round((endMs - startMs) / 60000));
        events.push({
          title: cur.title,
          course: cur.course || "Imported",
          type: "study_block",
          status: "scheduled",
          startDate: cur.startDate,
          day: getDayOfWeekYmd(cur.startDate),
          time: cur.time || "09:00",
          durationMin,
          allDay: Boolean(cur.allDay),
          notes: cur.notes || "",
          location: cur.location || "",
          recurrence: cur.recurrence || { freq: "none" },
          source: "ics_import",
          startIso: new Date(startMs).toISOString(),
          endIso: new Date(endMs).toISOString(),
        });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).split(";")[0].toUpperCase();
    const valPart = line.slice(colonIdx + 1).replace(/\\n/g, "\n").replace(/\\,/g, ",");
    if (keyPart === "SUMMARY") cur.title = valPart.trim();
    else if (keyPart === "DESCRIPTION") cur.notes = valPart.trim();
    else if (keyPart === "LOCATION") cur.location = valPart.trim();
    else if (keyPart === "CATEGORIES") cur.course = valPart.split(",")[0].trim();
    else if (keyPart === "DTSTART") {
      const dt = parseIcsDateTime(valPart);
      if (dt) {
        cur.startDate = dt.ymd;
        cur.time = dt.time;
        cur.allDay = dt.allDay;
      }
    } else if (keyPart === "DTEND") {
      const dt = parseIcsDateTime(valPart);
      if (dt) cur.endMs = toUtcMs(dt.ymd, dt.time);
    } else if (keyPart === "RRULE") {
      cur.recurrence = parseIcsRrule(valPart);
    }
  }
  return events;
}
