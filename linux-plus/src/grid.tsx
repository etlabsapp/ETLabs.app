import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { isValidLabUser } from "./lab";
import {
  BANDIT_CREDIT,
  BANDIT_CREDIT_URL,
  GRID_IP,
  LEVELS,
  emptyProgress,
  gridExecute,
  gridPrompt,
  keyInLines,
  keyMatches,
  loadProgress,
  makeGridWorld,
  saveProgress,
  sshChip,
  travelTo,
  unlockLevel,
  type GridLine,
  type GridProgress,
} from "./wargame";

type World = ReturnType<typeof makeGridWorld>;
type Screen = "gate" | "map" | "district";

const C = {
  bg: "#02040a",
  ink: "#d7fbff",
  dim: "#6fd0d8",
  mute: "#3d6a72",
  cyan: "#00f3ff",
  orange: "#ff6a00",
  magenta: "#ff2bd6",
  line: "rgba(0,243,255,0.18)",
};

function useStorage(): Storage | null {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

export default function GridGame() {
  const storage = useStorage();
  const [progress, setProgress] = useState<GridProgress>(() => loadProgress(storage));
  const [name, setName] = useState(progress.name);
  const [nameErr, setNameErr] = useState("");
  const [world, setWorld] = useState<World | null>(null);
  const [level, setLevel] = useState(0);
  const [screen, setScreen] = useState<Screen>(progress.name ? "map" : "gate");
  const [lines, setLines] = useState<GridLine[]>([]);
  const [hist, setHist] = useState<string[]>([]);
  const [cmd, setCmd] = useState("");
  const [keyIn, setKeyIn] = useState("");
  const [keyErr, setKeyErr] = useState("");
  const [hints, setHints] = useState(0);
  const [justSolved, setJustSolved] = useState(false);
  const [foundKey, setFoundKey] = useState(false);
  const [openZone, setOpenZone] = useState<1 | 2>(progress.unlocked >= 8 ? 2 : 1);
  const termRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const lv = LEVELS[level];
  const unlocked = progress.unlocked;
  const loggedIn = !!world?.host;

  useEffect(() => { saveProgress(storage, progress); }, [progress, storage]);
  useEffect(() => { if (progress.unlocked >= 8) setOpenZone(2); }, [progress.unlocked]);
  useEffect(() => {
    const el = termRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, justSolved]);

  const persist = (next: GridProgress) => setProgress(next);

  const bootWorld = (user: string, announce: boolean) => {
    const w = makeGridWorld(user);
    setWorld(w);
    setHist([]);
    setJustSolved(false);
    setFoundKey(false);
    setHints(0);
    setKeyIn("");
    setKeyErr("");
    const hello: GridLine[] = [
      { text: "GRID LINK // browser-only simulation. No real SSH. Host 203.0.113.60 is fictional.", kind: "sys" },
      { text: `Operator: ${user}. Type ssh ${user}@${GRID_IP} to jack in.`, kind: "sys" },
    ];
    if (announce) setLines(hello);
    return w;
  };

  const start = (e?: FormEvent) => {
    e?.preventDefault();
    const user = name.trim().toLowerCase();
    if (!isValidLabUser(user)) {
      setNameErr("Use a lowercase Linux username: start with a letter, then letters, digits, _ or -, up to 32 characters. Reserved names like root aren't allowed.");
      return;
    }
    setNameErr("");
    setName(user);
    persist({ ...emptyProgress(user), name: user, unlocked: progress.name === user ? progress.unlocked : 0, solved: progress.name === user ? progress.solved : [] });
    bootWorld(user, true);
    setLevel(0);
    setScreen("map");
  };

  const enterDistrict = (i: number) => {
    if (i > unlocked) return;
    setLevel(i);
    setHints(0);
    setJustSolved(false);
    setFoundKey(false);
    setKeyIn("");
    setKeyErr("");
    setScreen("district");
    if (!world) {
      if (!progress.name) return;
      const w = bootWorld(progress.name, true);
      const err = travelTo(w, i);
      if (err) setLines((prev) => [...prev, { text: err, kind: "err" }]);
      else setLines((prev) => [...prev, { text: `-- arrived at ${LEVELS[i].place} (${LEVELS[i].path}) --`, kind: "sys" }]);
      return;
    }
    if (!world.host) {
      setLines((prev) => [...prev, { text: `Jack in first: ssh ${progress.name || name}@${GRID_IP}`, kind: "sys" }]);
      return;
    }
    const err = travelTo(world, i);
    setLines((prev) => [...prev, err ? { text: err, kind: "err" as const } : { text: `-- arrived at ${LEVELS[i].place} (${LEVELS[i].path}) --`, kind: "sys" }]);
  };

  const applyUnlock = (i: number) => {
    persist(unlockLevel(progress, i));
    setJustSolved(true);
    setFoundKey(true);
    setKeyErr("");
  };

  const run = (raw: string) => {
    const text = raw.trim();
    if (!text || !world) return;
    const w = world;
    const res = gridExecute(w, text, hist);
    setWorld({ ...w });
    setHist((h) => [text, ...h].slice(0, 100));
    const shown: GridLine[] = [...lines, { text, kind: "cmd" }, ...res.lines];
    const submitted = res.submitted ?? "";
    if (submitted && keyMatches(lv, submitted)) {
      shown.push({ text: "District unlocked. The path ahead lights up.", kind: "ok" });
      applyUnlock(level);
    } else if (submitted) {
      shown.push({ text: "That key doesn't open this district.", kind: "err" });
      setKeyErr("That key doesn't open this district.");
    }
    if (keyInLines(lv, res.lines)) setFoundKey(true);
    setLines(shown);
    setCmd("");
  };

  const onSubmitCmd = (e?: FormEvent) => { e?.preventDefault(); run(cmd); };

  const submitKey = (e?: FormEvent) => {
    e?.preventDefault();
    if (!keyMatches(lv, keyIn)) {
      setKeyErr("That key doesn't open this district.");
      return;
    }
    setLines((prev) => [...prev, { text: `submit ${lv.key}`, kind: "cmd" }, { text: "District unlocked. The path ahead lights up.", kind: "ok" }]);
    applyUnlock(level);
    setKeyIn("");
  };

  const resetAll = () => {
    const next = emptyProgress();
    persist(next);
    setName("");
    setWorld(null);
    setLines([]);
    setHist([]);
    setLevel(0);
    setScreen("gate");
    setJustSolved(false);
    setFoundKey(false);
  };

  return (
    <div className="gx-root">
      <style>{css}</style>
      <div className="gx-floor" aria-hidden="true" />
      {screen === "gate" && (
        <section className="gx-card">
          <p className="gx-kicker">Linux+ Study // The Grid</p>
          <h2 className="gx-title">Jack in</h2>
          <p className="gx-lead">A Tron-style world for Linux+ practice. The filesystem is the world, <code>/</code> is the top, and the terminal is your controller. Each district is a place you travel to. Everything runs in your browser — no real SSH, no real servers.</p>
          <form onSubmit={start} className="gx-form">
            <label htmlFor="gx-name">Your operator name</label>
            <input id="gx-name" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" enterKeyHint="go" placeholder="lowercase, like sam" />
            {nameErr && <p className="gx-err">{nameErr}</p>}
            <button type="submit" className="gx-btn gx-btn-go">Enter the Grid</button>
          </form>
          <p className="gx-credit"><a href={BANDIT_CREDIT_URL} target="_blank" rel="noreferrer">{BANDIT_CREDIT}</a>. Original levels for CompTIA Linux+ (XK0-006).</p>
        </section>
      )}

      {screen !== "gate" && (
        <>
          <header className="gx-top">
            <button className="gx-link" onClick={() => setScreen("map")}>Grid map</button>
            <span className="gx-op">{progress.name || name}{loggedIn ? ` @ ${GRID_IP}` : " // offline"}</span>
            <button className="gx-link" onClick={resetAll}>New operator</button>
          </header>
        </>
      )}

      {screen === "map" && (
        <section className="gx-card">
          <p className="gx-kicker">District map</p>
          <h2 className="gx-title">The Grid</h2>
          <p className="gx-lead">Two zones, sixteen districts. Unlock the next by finding its key and submitting it. You're {loggedIn ? "jacked in" : "still on your laptop"}.</p>
          {!loggedIn && progress.name && (
            <button className="gx-btn gx-btn-go" onClick={() => { if (!world) bootWorld(progress.name, true); setLevel(0); setScreen("district"); }}>Open terminal to jack in</button>
          )}
          {([1, 2] as const).map((z) => {
            const rows = LEVELS.map((d, i) => ({ d, i })).filter(({ d }) => (d.zone ?? 1) === z);
            const clearedN = rows.filter(({ d }) => progress.solved.includes(d.id)).length;
            const zoneOpen = z === 1 || unlocked >= 8;
            const expanded = openZone === z;
            const title = z === 1 ? "Zone 1 — The Core" : "Zone 2 — The Outer Grid";
            return (
              <div key={z} className="gx-zone">
                <button type="button" className="gx-zone-head" onClick={() => setOpenZone(z)} disabled={!zoneOpen && z === 2} aria-expanded={expanded}>
                  <span>{title}</span>
                  <span className="gx-zone-meta">{!zoneOpen ? "locked" : `${clearedN}/${rows.length} cleared`}{expanded ? " ▾" : " ▸"}</span>
                </button>
                {expanded && zoneOpen && (
                  <ol className="gx-map">
                    {rows.map(({ d, i }) => {
                      const open = i <= unlocked;
                      const cleared = progress.solved.includes(d.id);
                      return (
                        <li key={d.id}>
                          <button className={`gx-node ${open ? "is-open" : "is-lock"} ${cleared ? "is-clear" : ""} ${i === level && screen === "district" ? "is-here" : ""}`} disabled={!open} onClick={() => enterDistrict(i)}>
                            <span className="gx-node-id">{String(i + 1).padStart(2, "0")}</span>
                            <span className="gx-node-name">{d.place}</span>
                            <span className="gx-node-meta">{cleared ? "cleared" : open ? d.topic : "locked"}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            );
          })}
          <p className="gx-credit"><a href={BANDIT_CREDIT_URL} target="_blank" rel="noreferrer">{BANDIT_CREDIT}</a></p>
        </section>
      )}

      {screen === "district" && lv && (
        <section className="gx-play">
          <div className="gx-brief">
            <div className="gx-brief-top">
              <p className="gx-kicker">{lv.district} // {lv.place}</p>
              <button className="gx-link" onClick={() => setScreen("map")}>All districts</button>
            </div>
            <h2 className="gx-place">{lv.place}</h2>
            <p className="gx-goal">{lv.goal}</p>
            <div className="gx-hints">
              {hints < 1 && <button className="gx-chip" onClick={() => setHints(1)}>Reveal hint 1</button>}
              {hints >= 1 && <p className="gx-hint"><strong>Hint 1.</strong> {lv.hints[0]}</p>}
              {hints === 1 && <button className="gx-chip" onClick={() => setHints(2)}>Reveal hint 2</button>}
              {hints >= 2 && <p className="gx-hint"><strong>Hint 2.</strong> {lv.hints[1]}</p>}
            </div>
            {justSolved && (
              <div className="gx-solved">
                <p className="gx-kicker">District cleared</p>
                <p>{lv.explain}</p>
                {level < LEVELS.length - 1 ? (
                  <button className="gx-btn gx-btn-go" onClick={() => enterDistrict(level + 1)}>Travel to {LEVELS[level + 1].place}</button>
                ) : (
                  <p className="gx-lead">You cleared the Grid. The map will remember this on this phone.</p>
                )}
              </div>
            )}
          </div>

          <div className="gx-term-wrap">
            <div className="gx-term-head">
              <span>{world ? gridPrompt(world) : `${progress.name || "operator"}@laptop ~ %`}</span>
              <span className="gx-path">{world?.cwd || "offline"}</span>
            </div>
            <div className="gx-term" ref={termRef} role="log" aria-live="polite">
              {lines.map((l, i) => (
                <pre key={i} className={`gx-line is-${l.kind}`}>{l.kind === "cmd" ? `$ ${l.text}` : l.text}</pre>
              ))}
            </div>
            <form className="gx-composer" onSubmit={onSubmitCmd}>
              <label className="gx-sr" htmlFor="gx-cmd">Command</label>
              <input
                id="gx-cmd"
                ref={inputRef}
                value={cmd}
                onChange={(e) => setCmd(e.target.value)}
                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "ArrowUp" && hist[0]) { e.preventDefault(); setCmd(hist[0]); } }}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
                enterKeyHint="go"
                inputMode="text"
                placeholder={loggedIn ? "Type a command…" : `ssh ${progress.name || name}@${GRID_IP}`}
              />
              <button type="submit" className="gx-btn">Run</button>
            </form>
            <div className="gx-chips">
              {(!loggedIn ? [sshChip(progress.name || name)] : lv.chips).map((c) => (
                <button key={c} type="button" className="gx-chip" onClick={() => run(c)}>{c}</button>
              ))}
            </div>
            <form className="gx-keybar" onSubmit={submitKey}>
              <label className="gx-sr" htmlFor="gx-key">District key</label>
              <input id="gx-key" value={keyIn} onChange={(e) => { setKeyIn(e.target.value); setKeyErr(""); }} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="done" placeholder="Paste key" />
              {foundKey && !justSolved && <button type="button" className="gx-btn" onClick={() => { setKeyIn(lv.key); setKeyErr(""); }}>Use found key</button>}
              <button type="submit" className="gx-btn gx-btn-go">Submit</button>
            </form>
            {keyErr && <p className="gx-err">{keyErr}</p>}
          </div>
        </section>
      )}
    </div>
  );
}

const css = `
  .gx-root{position:relative;color:${C.ink};font-family:Inter,ui-sans-serif,system-ui,-apple-system,sans-serif;padding:0 0 16px;min-height:70vh;overflow:hidden}
  .gx-root, .gx-root *{box-sizing:border-box}
  .gx-floor{pointer-events:none;position:absolute;inset:auto 0 -20% 0;height:42%;background:
    linear-gradient(rgba(0,243,255,0.16) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0,243,255,0.16) 1px, transparent 1px);
    background-size:28px 28px;transform:perspective(500px) rotateX(62deg);transform-origin:center top;opacity:.55;mask-image:linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)}
  .gx-root{background:
    radial-gradient(1200px 400px at 50% -10%, rgba(0,243,255,0.16), transparent 55%),
    radial-gradient(800px 300px at 100% 0%, rgba(255,106,0,0.12), transparent 50%),
    linear-gradient(rgba(0,243,255,0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0,243,255,0.05) 1px, transparent 1px),
    ${C.bg};background-size:auto,auto,22px 22px,22px 22px,auto}
  .gx-kicker{margin:0 0 6px;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:${C.cyan};font-weight:800}
  .gx-title,.gx-place{margin:0 0 10px;font-size:28px;letter-spacing:.04em;text-transform:uppercase;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(0,243,255,0.45)}
  .gx-lead,.gx-goal{margin:0 0 14px;color:${C.dim};line-height:1.5;font-size:15px}
  .gx-card{position:relative;border:1px solid ${C.line};background:rgba(2,8,16,0.78);padding:16px;border-radius:16px;box-shadow:0 0 0 1px rgba(0,243,255,0.05), 0 0 40px rgba(0,243,255,0.08)}
  .gx-form label{display:block;font-size:13px;color:${C.dim};margin-bottom:6px}
  .gx-form input,.gx-composer input,.gx-keybar input{width:100%;min-height:48px;border-radius:10px;border:1px solid ${C.line};background:#010308;color:${C.ink};padding:10px 12px;font-size:16px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  .gx-form input:focus,.gx-composer input:focus,.gx-keybar input:focus{outline:2px solid ${C.cyan};outline-offset:1px}
  .gx-btn{min-height:48px;padding:0 16px;border-radius:10px;border:1px solid ${C.cyan};background:transparent;color:${C.cyan};font-weight:800;letter-spacing:.04em;text-transform:uppercase;cursor:pointer}
  .gx-btn-go{background:linear-gradient(90deg, ${C.cyan}, #7af6ff);color:#021016;border:none;box-shadow:0 0 24px rgba(0,243,255,0.35)}
  .gx-form .gx-btn{width:100%;margin-top:12px}
  .gx-err{color:#ff8a6a;font-size:13px;margin:8px 0 0}
  .gx-credit{margin:16px 0 0;font-size:12px;color:${C.mute};line-height:1.5}
  .gx-credit a{color:${C.cyan}}
  .gx-top{position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;font-size:12px;color:${C.dim}}
  .gx-op{font-family:ui-monospace,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .gx-link{background:none;border:none;color:${C.cyan};cursor:pointer;min-height:44px;padding:0 4px;font-weight:700}
  .gx-zone{margin-top:12px}
  .gx-zone-head{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid ${C.line};background:rgba(0,243,255,0.06);color:${C.cyan};font-weight:800;letter-spacing:.06em;text-transform:uppercase;font-size:12px;cursor:pointer}
  .gx-zone-head:disabled{opacity:.45;cursor:not-allowed;color:${C.mute}}
  .gx-zone-meta{font-weight:600;letter-spacing:.04em;color:${C.dim};text-transform:none}
  .gx-map{list-style:none;margin:8px 0 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:6px}
  .gx-node{width:100%;min-height:58px;text-align:left;border-radius:10px;border:1px solid ${C.line};background:rgba(0,20,28,0.8);color:${C.ink};padding:7px 8px;cursor:pointer;display:flex;flex-direction:column;gap:1px}
  .gx-node.is-lock{opacity:.4;cursor:not-allowed;color:${C.mute}}
  .gx-node.is-open{box-shadow:0 0 16px rgba(0,243,255,0.12)}
  .gx-node.is-clear{border-color:rgba(255,106,0,0.7);box-shadow:0 0 16px rgba(255,106,0,0.2)}
  .gx-node.is-here{border-color:${C.cyan}}
  .gx-node-id{font-size:10px;letter-spacing:.16em;color:${C.cyan};font-weight:800}
  .gx-node-name{font-weight:800;font-size:13px;line-height:1.2}
  .gx-node-meta{font-size:11px;color:${C.dim}}
  .gx-play{position:relative;display:flex;flex-direction:column;gap:12px}
  .gx-brief{border:1px solid ${C.line};background:rgba(2,8,16,0.78);padding:14px;border-radius:16px}
  .gx-brief-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .gx-hints{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin-top:4px}
  .gx-hint{margin:0;font-size:14px;line-height:1.45;color:${C.ink};background:rgba(0,243,255,0.06);border-left:3px solid ${C.cyan};padding:8px 10px;border-radius:0 8px 8px 0}
  .gx-solved{margin-top:12px;padding:12px;border-radius:12px;border:1px solid rgba(255,106,0,0.6);background:rgba(255,106,0,0.08)}
  .gx-solved p{margin:0 0 10px;line-height:1.5;color:${C.ink}}
  .gx-term-wrap{border:1px solid ${C.line};border-radius:16px;background:#010308;overflow:hidden;box-shadow:inset 0 0 40px rgba(0,243,255,0.05)}
  .gx-term-head{display:flex;justify-content:space-between;gap:8px;padding:8px 12px;font-size:11px;color:${C.cyan};font-family:ui-monospace,Menlo,monospace;border-bottom:1px solid ${C.line};background:rgba(0,243,255,0.05)}
  .gx-path{color:${C.dim};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .gx-term{height:240px;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;line-height:1.45}
  .gx-line{margin:0 0 2px;white-space:pre-wrap;word-break:break-word}
  .gx-line.is-cmd{color:${C.cyan};font-weight:700}
  .gx-line.is-out{color:${C.ink}}
  .gx-line.is-ok{color:#7cffb2}
  .gx-line.is-err{color:#ff8a6a}
  .gx-line.is-sys{color:${C.orange}}
  .gx-composer,.gx-keybar{display:flex;gap:8px;padding:8px 10px;border-top:1px solid ${C.line}}
  .gx-composer input,.gx-keybar input{flex:1;min-width:0;text-overflow:ellipsis}
  .gx-keybar{flex-wrap:wrap}
  .gx-keybar input{flex:1 1 140px}
  .gx-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 10px 10px}
  .gx-chip{min-height:36px;padding:0 10px;border-radius:999px;border:1px solid ${C.line};background:rgba(0,243,255,0.06);color:${C.cyan};font-family:ui-monospace,Menlo,monospace;font-size:12px;cursor:pointer}
  .gx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}
  code{font-family:ui-monospace,Menlo,monospace;color:${C.cyan}}
  @media (min-width:721px){
    .gx-play{display:grid;grid-template-columns:minmax(240px,1fr) minmax(280px,1.2fr);align-items:start}
    .gx-term{height:360px}
    .gx-title{font-size:36px}
  }
`;
