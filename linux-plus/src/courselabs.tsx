import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  SERVERS,
  homeOf,
  isValidLabUser,
  promptFor,
  saveLabFile,
  type Line,
  type World,
} from "./lab";
import {
  CHI_HOST,
  COURSE_LABS,
  COURSE_QUESTION_TOTAL,
  courseExecute,
  coverageFor,
  coverageLabel,
  labById,
  loadCourseStore,
  makeCourseWorld,
  passesCourseTask,
  replaySolved,
  saveCourseStore,
  type CourseLab,
  type CourseStore,
} from "./coursedata";

const USER_KEY = "etlabs-linux-plus-user";
const USER_HINT = "Use lowercase letters, digits, _ or -, starting with a letter or underscore, up to 32 characters. Names like root are reserved.";
const WELCOME: Line = { text: "Simulation only. Nothing here connects to a real server. Type help for the command list.", kind: "sys" };
const U = { page: "#070b16", panel: "rgba(17,24,39,0.85)", edge: "#1f2a44", ink: "#e5e9f5", soft: "#9aa6c4", faint: "#5b6787", cyan: "#22d3ee", violet: "#a78bfa", green: "#34d399", amber: "#fbbf24", red: "#f87171" };
const TT = { dim: "#7d8590", green: "#3fb950", red: "#ff7b72", text: "#e6edf3", cmd: "#79c0ff" };
const mono = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function loadSavedUser(): string | null {
  try {
    const n = localStorage.getItem(USER_KEY);
    return n && isValidLabUser(n) ? n : null;
  } catch {
    return null;
  }
}

function idFromHash(): number | null {
  if (typeof location === "undefined") return null;
  const m = location.hash.match(/^#labs\/(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

const COMMANDS = ["ssh", "exit", "logout", "whoami", "pwd", "ls", "cd", "mkdir", "rmdir", "touch", "echo", "cat", "cp", "mv", "rm", "chmod", "chown", "chgrp", "chattr", "lsattr", "umask", "man", "help", "sudo", "useradd", "usermod", "userdel", "groupadd", "gpasswd", "getent", "chage", "passwd", "locale", "localectl", "visudo", "getfacl", "setfacl", "find", "grep", "head", "tail", "wc", "tar", "gzip", "bzip2", "xz", "gunzip", "nano", "vim", "bash", "clear", "history", "id", "groups"];

function completeToken(world: World, value: string): string {
  const m = value.match(/^(.*?)(\S+)$/);
  if (!m) return value;
  const prefix = m[1];
  const tok = m[2];
  const first = !prefix.trim();
  if (first || tok.startsWith("-")) {
    const hits = COMMANDS.filter((c) => c.startsWith(tok));
    if (hits.length === 1) return prefix + hits[0] + (first ? " " : "");
    return value;
  }
  const st = world.host ? world.servers[world.host] : null;
  if (!st) return value;
  let dir = world.cwd;
  let partial = tok;
  if (tok.startsWith("~/")) { dir = homeOf(world.user); partial = tok.slice(2); }
  else if (tok === "~") return prefix + homeOf(world.user);
  else if (tok.startsWith("/")) {
    const i = tok.lastIndexOf("/");
    dir = i <= 0 ? "/" : tok.slice(0, i);
    partial = tok.slice(i + 1);
  } else if (tok.includes("/")) {
    const i = tok.lastIndexOf("/");
    const left = tok.slice(0, i);
    dir = left.startsWith("/") ? left : (world.cwd === "/" ? "/" + left : world.cwd + "/" + left);
    partial = tok.slice(i + 1);
  }
  const names = Object.keys(st.fs)
    .filter((k) => k === dir || k.startsWith((dir === "/" ? "/" : dir + "/")))
    .map((k) => {
      if (k === dir) return "";
      const rest = (dir === "/" ? k.slice(1) : k.slice(dir.length + 1));
      return rest.split("/")[0] ?? "";
    })
    .filter((n) => n && n.startsWith(partial) && !n.startsWith("."));
  const uniq = [...new Set(names)];
  if (uniq.length !== 1) return value;
  const name = uniq[0];
  const joined = tok.startsWith("~/") ? "~/" + (tok.slice(2).includes("/") ? tok.slice(2, tok.lastIndexOf("/") + 1) : "") + name
    : tok.startsWith("/") ? ((dir === "/" ? "/" : dir + "/") + name)
    : tok.includes("/") ? (tok.slice(0, tok.lastIndexOf("/") + 1) + name)
    : name;
  const path = joined.startsWith("~") ? homeOf(world.user) + joined.slice(1) : (joined.startsWith("/") ? joined : (world.cwd === "/" ? "/" + joined : world.cwd + "/" + joined));
  const node = st.fs[path];
  return prefix + joined + (node?.type === "dir" ? "/" : " ");
}

export default function CourseLabs() {
  const savedUser = loadSavedUser();
  const [picked, setPicked] = useState(() => !!savedUser);
  const [nameDraft, setNameDraft] = useState(savedUser ?? "");
  const [nameErr, setNameErr] = useState("");
  const [user, setUser] = useState(savedUser ?? "student");
  const [store, setStore] = useState<CourseStore>(() => (typeof localStorage === "undefined" ? { done: {}, quiz: {} } : loadCourseStore(localStorage)));
  const [labId, setLabId] = useState<number | null>(() => idFromHash());
  const [world, setWorld] = useState<World>(() => makeCourseWorld(savedUser ?? "student", COURSE_LABS[0]));
  const [cmdHist, setCmdHist] = useState<string[]>([]);
  const [hIdx, setHIdx] = useState(-1);
  const [lines, setLines] = useState<Line[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [flash, setFlash] = useState(false);
  const [explains, setExplains] = useState<string[]>([]);
  const [editPath, setEditPath] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [pick, setPick] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [justExplain, setJustExplain] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const currentTaskRef = useRef<HTMLDivElement>(null);

  const lab = labId != null ? labById(labId) : undefined;
  const step = lab ? Math.min(store.done[String(lab.id)] ?? 0, lab.tasks.length) : 0;
  const quizLen = lab ? lab.checks.length : 0;
  const quizStep = lab ? Math.min(store.quiz[String(lab.id)] ?? 0, quizLen) : 0;

  const persist = (next: CourseStore) => {
    setStore(next);
    if (typeof localStorage !== "undefined") saveCourseStore(localStorage, next);
  };

  const openLab = (nextLab: CourseLab, name: string, doneCount?: number, reset = false) => {
    const done = reset ? 0 : (doneCount ?? store.done[String(nextLab.id)] ?? 0);
    const w = makeCourseWorld(name, nextLab);
    const hist = replaySolved(w, nextLab, Math.min(done, nextLab.tasks.length), []);
    setWorld(w);
    setCmdHist(hist);
    setHIdx(-1);
    setLines([WELCOME, { text: `-- ${nextLab.section}: ${nextLab.title} --`, kind: "sys" }]);
    setFeedback(null);
    setShowHint(false);
    setInput("");
    setEditPath(null);
    const shown = nextLab.tasks.slice(0, Math.min(done, nextLab.tasks.length)).map((t) => t.explain);
    setExplains(shown);
    if (reset) {
      const ns = { done: { ...store.done, [String(nextLab.id)]: 0 }, quiz: { ...store.quiz, [String(nextLab.id)]: 0 } };
      persist(ns);
    }
    setLabId(nextLab.id);
    setListOpen(false);
    if (reset) setJustExplain(null);
    try {
      window.history.replaceState(null, "", `#labs/${nextLab.id}`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } catch { /* ignore */ }
  };

  useEffect(() => {
    const onHash = () => {
      const id = idFromHash();
      setLabId(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!picked || labId == null) return;
    const nextLab = labById(labId);
    if (!nextLab || !nextLab.ready) return;
    openLab(nextLab, user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId, picked]);

  useEffect(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lines, editPath]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(false), 900); return () => clearTimeout(t); }, [flash]);
  useEffect(() => {
    if (!justExplain) return;
    const t = setTimeout(() => setJustExplain(null), 6000);
    return () => clearTimeout(t);
  }, [justExplain]);
  const focusCmd = () => {
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };
  useEffect(() => {
    if (!picked || labId == null) return;
    currentTaskRef.current?.scrollIntoView({ block: "nearest" });
  }, [step, picked, labId]);
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const sync = () => {
      const h = vv ? vv.height : window.innerHeight;
      root.style.setProperty("--cl-vvh", `${Math.round(h)}px`);
    };
    sync();
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      root.style.removeProperty("--cl-vvh");
    };
  }, []);

  const goList = () => {
    setLabId(null);
    setEditPath(null);
    setJustExplain(null);
    setListOpen(false);
    try {
      window.history.replaceState(null, "", "#labs");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } catch { /* ignore */ }
    window.scrollTo({ top: 0 });
  };

  const startWithName = () => {
    const name = nameDraft.trim();
    if (!isValidLabUser(name)) { setNameErr(USER_HINT); return; }
    try { localStorage.setItem(USER_KEY, name); } catch { /* ignore */ }
    setUser(name);
    setNameErr("");
    setPicked(true);
  };

  const changeUser = () => {
    try { localStorage.removeItem(USER_KEY); } catch { /* ignore */ }
    setNameDraft(user);
    setNameErr("");
    setPicked(false);
    goList();
  };

  const prompt = promptFor(world);
  const tasksDone = !!(lab && lab.ready && step >= lab.tasks.length);
  const quizDone = !quizLen || quizStep >= quizLen;
  const done = !!(tasksDone && quizDone);
  const cur = lab && lab.ready && !tasksDone ? lab.tasks[step] : null;
  const curCheck = lab && lab.ready && tasksDone && !quizDone ? lab.checks[quizStep] : null;

  const markDone = (msgLines: Line[]) => {
    if (!lab) return;
    const nextStep = step + 1;
    persist({ done: { ...store.done, [String(lab.id)]: nextStep }, quiz: store.quiz });
    if (cur) {
      setExplains((e) => [...e, cur.explain]);
      setJustExplain(`${cur.short}: ${cur.explain}`);
    }
    const lastTask = nextStep >= lab.tasks.length;
    setFeedback({ ok: true, msg: lastTask ? (lab.checks.length ? "Tasks complete. Answer the short check." : "Task complete. Lab finished.") : "Task complete." });
    setShowHint(false);
    setFlash(true);
    setPick(null);
    setRevealed(false);
    setListOpen(false);
    setLines((prev) => [...prev, ...msgLines].slice(-500));
    focusCmd();
  };

  const submitCheck = () => {
    if (!lab || !curCheck || pick == null) return;
    const ok = pick === curCheck.answer;
    setRevealed(true);
    const why = curCheck.options[pick]?.why ?? "";
    if (ok) {
      const last = quizStep + 1 >= lab.checks.length;
      setFeedback({ ok: true, msg: last ? "Check complete. Lab finished." : "Correct." });
      if (last) persist({ done: store.done, quiz: { ...store.quiz, [String(lab.id)]: quizStep + 1 } });
    } else {
      setFeedback({ ok: false, msg: "Not quite. " + why });
    }
  };
  const nextCheck = () => {
    if (!lab) return;
    persist({ done: store.done, quiz: { ...store.quiz, [String(lab.id)]: quizStep + 1 } });
    setPick(null);
    setRevealed(false);
    setFeedback(null);
  };

  const run = () => {
    const cmd = input.trim();
    if (!cmd || !lab) return;
    const newHist = [cmd, ...cmdHist];
    setCmdHist(newHist); setHIdx(-1); setInput("");
    const echo: Line = { text: `${prompt} ${cmd}`, kind: "cmd" };
    const before = world;
    const next = JSON.parse(JSON.stringify(world)) as World;
    const res = courseExecute(next, cmd, newHist);
    setWorld(next);
    if (res.clear) { setLines([]); return; }
    if (res.meta.edit) {
      const p = res.meta.edit;
      const n = next.host ? next.servers[next.host].fs[p] : undefined;
      setEditPath(p);
      setEditText(n?.content ?? "");
    }
    if (cur && passesCourseTask(lab, step, before, next, res)) {
      markDone([echo, ...res.lines]);
      return;
    }
    if (cur) {
      setFeedback({
        ok: false,
        msg: res.lines.some((l) => l.kind === "err") ? "Not quite. Try again or open the hint." : "That ran, but it isn't this task yet.",
      });
    }
    setLines((prev) => [...prev, echo, ...res.lines].slice(-500));
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") run();
    else if (e.key === "Tab") {
      e.preventDefault();
      setInput((v) => completeToken(world, v));
    } else if (e.key === "ArrowUp") { e.preventDefault(); const i = Math.min(hIdx + 1, cmdHist.length - 1); if (i >= 0) { setHIdx(i); setInput(cmdHist[i]); } }
    else if (e.key === "ArrowDown") { e.preventDefault(); const i = hIdx - 1; setHIdx(Math.max(i, -1)); setInput(i >= 0 ? cmdHist[i] : ""); }
  };

  const saveEditor = () => {
    if (!editPath) return;
    const next = JSON.parse(JSON.stringify(world)) as World;
    const err = saveLabFile(next, editPath, editText);
    setWorld(next);
    setEditPath(null);
    const msg: Line[] = err
      ? [{ text: `(sim) Could not save: ${err}`, kind: "err" }]
      : [{ text: `(sim) Saved ${editPath}.`, kind: "sys" }];
    if (!err && lab && cur) {
      const dummy = { lines: msg, meta: { verb: "nano", cmds: "nano " + editPath, edit: editPath } };
      if (passesCourseTask(lab, step, world, next, dummy)) {
        markDone(msg);
        return;
      }
    }
    setLines((prev) => [...prev, ...msg].slice(-500));
  };

  const insert = (t: string) => {
    setInput((v) => (v && !/\s$/.test(v) ? v + " " + t : v + t));
    inputRef.current?.focus({ preventScroll: true });
  };

  const panel: CSSProperties = { background: U.panel, border: `1px solid ${U.edge}`, borderRadius: 18, padding: 16, boxShadow: "0 10px 30px rgba(0,0,0,0.35)" };
  const ghost: CSSProperties = { minHeight: 44, borderRadius: 12, border: `1px solid ${U.edge}`, background: "rgba(255,255,255,0.03)", color: U.soft, fontSize: 15, fontWeight: 600, cursor: "pointer", padding: "0 16px" };
  const colorFor = (k: Line["kind"]) => (k === "sys" ? TT.dim : k === "ok" ? TT.green : k === "err" ? TT.red : k === "cmd" ? TT.cmd : TT.text);


  const progressLabel = lab ? `Tasks ${Math.min(step, lab.tasks.length)}/${lab.tasks.length}` : "Tasks";

  const renderJustExplain = () => (
    justExplain ? <div className="cl-explain" role="status">{justExplain}</div> : null
  );

  const renderHint = () => (
    <div className="cl-hint-wrap">
      <button type="button" className="cl-hint-btn" onClick={() => setShowHint(!showHint)}>{showHint ? "Hide hint" : "Show hint"}</button>
      {showHint && cur && <div className="cl-hint">{cur.hint}</div>}
    </div>
  );

  const renderTaskLine = (i: number) => {
    if (!lab) return null;
    const tsk = lab.tasks[i];
    const state = i < step ? "done" : i === step ? "now" : "next";
    if (state !== "now") {
      return (
        <div key={i} className={"cl-tline cl-tline-" + state}>
          <span className="cl-tmark">{state === "done" ? "\u2713" : i + 1}</span>
          <span className="cl-ttext">{state === "done" ? tsk.short : `${tsk.short}: ${tsk.text}`}</span>
        </div>
      );
    }
    return (
      <div key={i} ref={currentTaskRef} className="cl-tnow">
        <div className="cl-tnow-head">
          <span className="cl-tmark cl-tmark-now">{i + 1}</span>
          <div className="cl-tnow-body">
            <div className="cl-tnow-title">{tsk.short}</div>
            <div className="cl-tnow-text">{tsk.text}</div>
          </div>
        </div>
        {renderHint()}
      </div>
    );
  };

  const renderChecks = () => {
    if (!lab || !tasksDone || lab.checks.length === 0) return null;
    return (
      <div className="cl-checks">
        <div className="cl-checks-label">QUESTION CHECK · {Math.min(quizStep, lab.checks.length)}/{lab.checks.length}</div>
        {lab.checks.map((q, i) => {
          const state = i < quizStep ? "done" : i === quizStep ? "now" : "next";
          if (state === "next") return null;
          if (state === "done") {
            return <div key={i} className="cl-tline cl-tline-done"><span className="cl-tmark">{"\u2713"}</span><span className="cl-ttext">{q.stem}</span></div>;
          }
          return (
            <div key={i}>
              <div className="cl-tnow-text" style={{ fontWeight: 700, marginBottom: 8 }}>{q.stem}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {q.options.map((opt, oi) => {
                  const chosen = pick === oi;
                  const show = revealed && chosen;
                  const good = oi === q.answer;
                  const border = show ? (good ? U.green : U.red) : chosen ? U.cyan : U.edge;
                  return (
                    <button key={oi} type="button" onClick={() => { if (!revealed) { setPick(oi); setFeedback(null); } }}
                      style={{ textAlign: "left", minHeight: 44, borderRadius: 12, border: `1px solid ${border}`, background: show && good ? "rgba(52,211,153,0.1)" : show ? "rgba(248,113,113,0.08)" : chosen ? "rgba(34,211,238,0.08)" : "rgba(255,255,255,0.03)", color: U.ink, font: "inherit", fontSize: 14, lineHeight: 1.4, padding: "8px 10px", cursor: revealed ? "default" : "pointer" }}>
                      <span style={{ fontFamily: mono, fontWeight: 700, marginRight: 8 }}>{String.fromCharCode(65 + oi)}</span>{opt.text}
                    </button>
                  );
                })}
              </div>
              {revealed && pick != null && (
                <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.45, color: U.soft }}>{curCheck && pick === curCheck.answer ? curCheck.options[curCheck.answer].why : curCheck?.options[pick ?? 0]?.why}</div>
              )}
              <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {!revealed && <button type="button" disabled={pick == null} onClick={submitCheck} style={{ ...ghost, minHeight: 40, color: "#04121a", background: pick == null ? U.edge : U.cyan, border: "none", fontWeight: 800 }}>Check answer</button>}
                {revealed && pick === curCheck?.answer && quizStep + 1 < lab.checks.length && (
                  <button type="button" onClick={nextCheck} style={{ ...ghost, minHeight: 40, color: "#04121a", background: U.cyan, border: "none", fontWeight: 800 }}>Next question</button>
                )}
                {revealed && pick !== curCheck?.answer && (
                  <button type="button" onClick={() => { setPick(null); setRevealed(false); setFeedback(null); }} style={{ ...ghost, minHeight: 40 }}>Try again</button>
                )}
              </div>
            </div>
          );
        })}
        {done && <div style={{ marginTop: 10, color: U.green, fontWeight: 700, fontSize: 14 }}>Lab complete. You can restart it, or go back to the list for the next lab.</div>}
      </div>
    );
  };

  const renderTaskList = () => lab ? lab.tasks.map((_, i) => renderTaskLine(i)) : null;

  const renderCurrentCard = () => (
    <div className="cl-current">
      <div className="cl-current-top">
        <button type="button" className="cl-pill" aria-expanded={listOpen} aria-controls="cl-tasksheet" onClick={() => setListOpen((v) => !v)}>
          {progressLabel}
        </button>
        {cur && <div className="cl-current-kicker">Current</div>}
        {tasksDone && !curCheck && done && <div className="cl-current-kicker">Complete</div>}
        {curCheck && <div className="cl-current-kicker">Check</div>}
      </div>
      {listOpen && (
        <div id="cl-tasksheet" className="cl-tasksheet">
          {renderTaskList()}
        </div>
      )}
      {renderJustExplain()}
      {feedback && !feedback.ok && <div className="cl-feed cl-feed-bad">{feedback.msg}</div>}
      {cur && !listOpen && (
        <div className="cl-tnow cl-tnow-solo">
          <div className="cl-tnow-head">
            <span className="cl-tmark cl-tmark-now">{step + 1}</span>
            <div className="cl-tnow-body">
              <div className="cl-tnow-title">{cur.short}</div>
              <div className="cl-tnow-text">{cur.text}</div>
            </div>
          </div>
          {renderHint()}
        </div>
      )}
      {(!listOpen || tasksDone) && renderChecks()}
    </div>
  );

  if (!picked) {
    return (
      <div className="cl-wrap">
        <style>{css}</style>
        <div style={{ ...panel, maxWidth: 520, margin: "0 auto" }}>
          <div style={{ fontSize: 12, letterSpacing: "0.14em", color: U.cyan, fontWeight: 700, marginBottom: 8 }}>COURSE LABS</div>
          <h2 style={{ margin: "0 0 8px", fontSize: 24 }}>Choose a username</h2>
          <p style={{ color: U.soft, fontSize: 15, lineHeight: 1.5 }}>This is the Linux account you will use on the simulated hosts. It stays on this device.</p>
          <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") startWithName(); }}
            placeholder="for example: sam" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            style={{ width: "100%", minHeight: 48, borderRadius: 12, border: `1px solid ${U.edge}`, background: "#0d1117", color: U.ink, fontSize: 16, padding: "0 14px", fontFamily: mono, margin: "8px 0" }} />
          {nameErr && <div style={{ color: U.amber, fontSize: 13, marginBottom: 8 }}>{nameErr}</div>}
          <button type="button" onClick={startWithName} style={{ width: "100%", minHeight: 48, border: "none", borderRadius: 12, fontWeight: 800, fontSize: 16, cursor: "pointer", color: "#04121a", background: `linear-gradient(90deg, ${U.cyan}, ${U.violet})` }}>Continue</button>
        </div>
      </div>
    );
  }

  if (!lab || !lab.ready) {
    const readyCount = COURSE_LABS.filter((l) => l.ready).length;
    return (
      <div className="cl-wrap">
        <style>{css}</style>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 12, letterSpacing: "0.14em", color: U.cyan, fontWeight: 700, marginBottom: 6 }}>SIMULATION</div>
            <h2 style={{ margin: 0, fontSize: 26, letterSpacing: "-0.02em" }}>Course Labs</h2>
            <p style={{ color: U.soft, fontSize: 15, lineHeight: 1.5, margin: "8px 0 0" }}>Fourteen hands-on labs, one per course section, covering all {COURSE_QUESTION_TOTAL} practice questions. Work in the simulated terminal on Chicago (203.0.113.20). Progress is saved on this device. {readyCount} of 14 labs are ready in this preview.</p>
          </div>
          <div style={{ fontSize: 13, color: U.faint }}>Signed in as <span style={{ fontFamily: mono, color: U.soft }}>{user}</span>{" "}
            <button type="button" onClick={changeUser} style={{ background: "none", border: "none", color: U.cyan, cursor: "pointer", font: "inherit", textDecoration: "underline", minHeight: 44 }}>Change name</button>
          </div>
        </div>
        <div className="cl-list">
          {COURSE_LABS.map((l) => {
            const d = store.done[String(l.id)] ?? 0;
            const qz = store.quiz[String(l.id)] ?? 0;
            const total = l.tasks.length;
            const cov = coverageFor(l.id);
            const complete = l.ready && total > 0 && d >= total && (l.checks.length === 0 || qz >= l.checks.length);
            const started = l.ready && (d > 0 || qz > 0) && !complete;
            const progress = !l.ready ? "Coming next" : complete ? "Complete" : started
              ? `${Math.min(d, total)}/${total} tasks` + (l.checks.length ? ` · ${Math.min(qz, l.checks.length)}/${l.checks.length} check` : "")
              : `${total} tasks` + (l.checks.length ? ` · ${l.checks.length} check` : "");
            return (
              <button key={l.id} type="button" disabled={!l.ready} onClick={() => l.ready && openLab(l, user)}
                className="cl-card" style={{
                  ...panel, textAlign: "left", cursor: l.ready ? "pointer" : "default", width: "100%",
                  opacity: l.ready ? 1 : 0.7, color: U.ink,
                  borderColor: complete ? "rgba(52,211,153,0.45)" : U.edge,
                }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                  <div style={{ fontSize: 12, letterSpacing: "0.12em", fontWeight: 700, color: complete ? U.green : l.ready ? U.cyan : U.faint }}>LAB {l.id}</div>
                  <div style={{ fontSize: 12, color: complete ? U.green : U.faint, fontFamily: mono }}>{progress}</div>
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, margin: "6px 0 6px" }}>{l.title}</div>
                <div style={{ fontSize: 13, color: U.cyan, fontFamily: mono, marginBottom: 6 }}>{coverageLabel(l.id)}{cov.loose ? ` · ${cov.loose} loose fit` : ""}</div>
                <div style={{ fontSize: 14, color: U.soft, lineHeight: 1.45 }}>{l.scenario}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="cl-workspace">
      <style>{css}</style>
      <div className="cl-toolbar">
        <div className="cl-toolbar-row">
          <button type="button" onClick={goList} style={ghost}>{"\u2190"} All labs</button>
          <button type="button" onClick={() => openLab(lab, user, 0, true)} style={ghost}>Restart lab</button>
          <span className="cl-sim">SIMULATION</span>
        </div>
        <div className="cl-toolbar-meta">{lab.section} · {coverageLabel(lab.id)}</div>
        <h2 className="cl-toolbar-title">{lab.title}</h2>
      </div>

      <div className="cl-split">
        <aside className="cl-tasks">
          <div className="cl-tasks-label">{progressLabel}</div>
          {renderJustExplain()}
          {feedback && !feedback.ok && <div className="cl-feed cl-feed-bad">{feedback.msg}</div>}
          <div className="cl-tasks-scroll">
            {renderTaskList()}
            {renderChecks()}
          </div>
        </aside>

        <div className="cl-term-col">
          <div className="cl-term" style={{ borderColor: flash ? U.green : U.edge, boxShadow: flash ? "0 0 0 3px rgba(52,211,153,0.25), 0 10px 30px rgba(0,0,0,0.35)" : "0 10px 30px rgba(0,0,0,0.35)" }}>
            <div className="cl-term-bar">
              <span className="cl-dot" style={{ background: "#ff5f57" }} />
              <span className="cl-dot" style={{ background: "#febc2e" }} />
              <span className="cl-dot" style={{ background: "#28c840" }} />
              <span className="cl-term-host">{world.host ? `${world.user}@${SERVERS.find((s) => s.name === world.host)?.ip ?? world.host}` : `${world.user}@laptop`}</span>
              <span className="cl-term-note">Tab completes · output is illustrative</span>
            </div>
            <div ref={scrollRef} className="cl-scroll">
              {lines.map((l, i) => <div key={i} style={{ color: colorFor(l.kind) }}>{l.text}</div>)}
            </div>
            {editPath && (
              <div className="cl-editor">
                <div className="cl-editor-label">Editing {editPath} (simulated)</div>
                <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={6}
                  style={{ width: "100%", borderRadius: 10, border: "1px solid #30363d", background: "#0d1117", color: U.ink, fontFamily: mono, fontSize: 13, padding: 10, resize: "vertical" }} />
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button" onClick={saveEditor} style={{ ...ghost, color: "#04121a", background: U.cyan, border: "none", fontWeight: 800 }}>Save</button>
                  <button type="button" onClick={() => setEditPath(null)} style={ghost}>Cancel</button>
                </div>
              </div>
            )}
            <div className="cl-mobile-task">{renderCurrentCard()}</div>
            <div className="cl-composer">
              <div className="cl-prompt">{prompt}</div>
              <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey}
                aria-label="Command" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off"
                placeholder="type a command" enterKeyHint="go"
                className="cl-input" />
            </div>
            <div className="cl-chips">
              {["Run", ...lab.chips].map((c) => (
                <button key={c} type="button" onClick={() => c === "Run" ? run() : insert(c === "ssh" ? `ssh ${user}@` : c)}
                  className={c === "Run" ? "cl-chip cl-chip-run" : "cl-chip"}>{c}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const css = `
  .cl-wrap{max-width:720px;margin:0 auto}
  .cl-list{display:flex;flex-direction:column;gap:12px}
  .cl-card{font:inherit}
  .cl-workspace{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}
  .cl-toolbar{flex-shrink:0}
  .cl-toolbar-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .cl-toolbar-meta{font-size:11px;letter-spacing:0.14em;color:${U.cyan};font-weight:700;margin-top:6px}
  .cl-toolbar-title{margin:2px 0 0;font-size:18px;letter-spacing:-0.02em;line-height:1.2}
  .cl-sim{font-size:11px;letter-spacing:0.12em;font-weight:700;color:${U.violet};border:1px solid rgba(167,139,250,0.4);background:rgba(167,139,250,0.08);padding:4px 10px;border-radius:999px}
  .cl-split{flex:1;min-height:0;display:flex;flex-direction:column}
  .cl-tasks{display:none}
  .cl-term-col{flex:1;min-height:0;display:flex;flex-direction:column}
  .cl-term{flex:1;min-height:0;display:flex;flex-direction:column;background:${U.panel};border:1px solid ${U.edge};border-radius:16px;overflow:hidden}
  .cl-term-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#161b22;border-bottom:1px solid #30363d;flex-shrink:0}
  .cl-dot{width:10px;height:10px;border-radius:5px;flex-shrink:0}
  .cl-term-host{margin-left:8px;font-size:12px;color:${TT.dim};font-family:${mono};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .cl-term-note{margin-left:auto;font-size:11px;color:${U.faint};white-space:nowrap}
  .cl-scroll{flex:1;min-height:80px;overflow:auto;padding:10px 14px;background:#0d1117;font-family:${mono};font-size:13px;line-height:1.5;white-space:pre-wrap;word-break:break-word;-webkit-overflow-scrolling:touch}
  .cl-editor{padding:10px 12px;border-top:1px solid #30363d;background:#161b22;flex-shrink:0}
  .cl-editor-label{font-size:12px;color:${U.soft};margin-bottom:6px;font-family:${mono}}
  .cl-mobile-task{flex-shrink:0;border-top:1px solid #30363d;background:#161b22}
  .cl-current{padding:8px 12px 10px}
  .cl-current-top{display:flex;align-items:center;gap:8px;margin-bottom:6px}
  .cl-current-kicker{font-size:11px;letter-spacing:0.12em;font-weight:700;color:${U.faint};text-transform:uppercase}
  .cl-pill{min-height:32px;padding:0 12px;border-radius:999px;border:1px solid ${U.edge};background:rgba(34,211,238,0.1);color:${U.cyan};font:700 12px ${mono};cursor:pointer}
  .cl-tasksheet{max-height:32vh;overflow:auto;margin:0 0 8px;padding:6px 0;border:1px solid ${U.edge};border-radius:10px;background:#0d1117}
  .cl-tline{display:flex;gap:8px;align-items:center;padding:6px 10px;font-size:13px;line-height:1.3;min-height:0}
  .cl-tline-done{color:${U.green}}
  .cl-tline-next{color:${U.faint}}
  .cl-ttext{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
  .cl-tmark{width:22px;height:22px;border-radius:11px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:11px;border:2px solid ${U.faint};color:${U.faint}}
  .cl-tline-done .cl-tmark{border-color:${U.green};color:#04121a;background:${U.green}}
  .cl-tmark-now{border-color:${U.cyan};background:${U.cyan};color:#04121a}
  .cl-tnow{padding:4px 0 0}
  .cl-tnow-head{display:flex;gap:8px;align-items:flex-start}
  .cl-tnow-body{min-width:0;flex:1}
  .cl-tnow-title{font-weight:800;font-size:15px;line-height:1.2;color:${U.ink}}
  .cl-tnow-text{font-size:14px;line-height:1.35;color:${U.soft};margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .cl-hint-wrap{margin-top:8px}
  .cl-hint-btn{min-height:36px;padding:0 12px;border-radius:10px;border:1px solid ${U.edge};background:rgba(255,255,255,0.03);color:${U.soft};font:600 14px inherit;cursor:pointer}
  .cl-hint{margin-top:6px;font-size:13px;color:${U.ink};line-height:1.4;padding:8px 10px;border-radius:10px;background:rgba(167,139,250,0.08);border:1px solid rgba(167,139,250,0.3)}
  .cl-explain{margin:4px 0 8px;font-size:13px;line-height:1.4;color:${U.green};background:rgba(52,211,153,0.1);border:1px solid rgba(52,211,153,0.35);border-radius:10px;padding:7px 10px}
  .cl-feed{font-size:13px;line-height:1.35;padding:6px 10px;border-radius:10px;margin:4px 0 8px}
  .cl-feed-bad{color:${U.amber};background:rgba(251,191,36,0.1);border:1px solid rgba(251,191,36,0.35)}
  .cl-checks{margin-top:8px}
  .cl-checks-label{font-size:11px;letter-spacing:0.14em;color:${U.faint};font-weight:700;margin-bottom:8px}
  .cl-composer{display:flex;gap:8px;padding:8px 12px;background:#161b22;border-top:1px solid #30363d;align-items:center;flex-shrink:0}
  .cl-prompt{font-family:${mono};font-size:12px;color:${U.cyan};flex-shrink:0;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .cl-input{flex:1;min-width:0;min-height:44px;border:none;background:transparent;color:${U.ink};font-family:${mono};font-size:16px}
  .cl-chips{display:flex;gap:8px;overflow-x:auto;padding:0 12px 10px;background:#161b22;flex-shrink:0;-webkit-overflow-scrolling:touch}
  .cl-chip{flex:0 0 auto;min-height:40px;min-width:40px;padding:0 12px;border-radius:10px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;font:600 14px ${mono};cursor:pointer}
  .cl-chip-run{background:${U.cyan};color:#04121a;border-color:${U.cyan}}
  @media (min-width:721px){
    .cl-list{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  }
  @media (min-width:900px){
    .cl-split{display:grid;grid-template-columns:minmax(280px, 36%) minmax(0, 1fr);gap:12px;align-items:stretch}
    .cl-tasks{display:flex;flex-direction:column;min-height:0;overflow:hidden;background:${U.panel};border:1px solid ${U.edge};border-radius:16px;padding:12px 12px 10px;box-shadow:0 10px 30px rgba(0,0,0,0.35)}
    .cl-tasks-label{font-size:11px;letter-spacing:0.14em;color:${U.faint};font-weight:700;margin-bottom:8px;flex-shrink:0}
    .cl-tasks-scroll{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch}
    .cl-mobile-task{display:none}
    .cl-tnow{padding:8px 4px;margin:4px 0;border-radius:10px;background:rgba(34,211,238,0.06);border:1px solid rgba(34,211,238,0.25)}
    .cl-tnow-text{-webkit-line-clamp:4}
    .cl-toolbar-title{font-size:20px}
    .cl-term-note{display:inline}
  }
  @media (max-width:899px){
    .cl-term-note{display:none}
    .cl-toolbar-title{font-size:16px}
  }
`;
