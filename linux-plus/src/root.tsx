import { useEffect, useState } from "react";
import { Lab } from "./lab";
import PracticeTests from "./practice";
import GridGame from "./grid";
import CourseLabs from "./courselabs";

type View = "practice" | "lab" | "labs" | "grid";
const viewFromHash = (): View => {
  if (typeof location === "undefined") return "practice";
  if (location.hash === "#lab") return "lab";
  if (location.hash === "#grid") return "grid";
  if (location.hash === "#labs" || location.hash.startsWith("#labs/")) return "labs";
  return "practice";
};
const inLabFromHash = (): boolean => typeof location !== "undefined" && /^#labs\/\d+/.test(location.hash);
const P = { page: "#070b16", ink: "#e5e9f5", soft: "#9aa6c4", faint: "#6b7796", cyan: "#22d3ee", violet: "#a78bfa", edge: "#1f2a44" };

export default function Root() {
  const [view, setView] = useState<View>(viewFromHash);
  const [inLab, setInLab] = useState<boolean>(inLabFromHash);
  useEffect(() => {
    const onHash = () => {
      setView(viewFromHash());
      setInLab(inLabFromHash());
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const go = (v: View) => {
    setView(v);
    try { history.replaceState(null, "", v === "lab" ? "#lab" : v === "grid" ? "#grid" : v === "labs" ? "#labs" : "#practice"); } catch (_e) { /* ignore */ }
    setInLab(false);
    window.scrollTo({ top: 0 });
  };
  const tab = (v: View, label: string, sub: string) => {
    const on = view === v;
    return (
      <button role="tab" aria-selected={on} onClick={() => go(v)} className="rt-tab"
        style={{ flex: 1, minHeight: inLab ? 36 : 48, borderRadius: 12, border: "none", cursor: "pointer", padding: inLab ? "4px 6px" : "6px 6px", background: on ? `linear-gradient(90deg, ${P.cyan}, ${P.violet})` : "transparent", color: on ? "#04121a" : P.soft, fontWeight: 800, fontSize: inLab ? 13 : 14, lineHeight: 1.15 }}>
        {label}{!inLab && <span className="rt-sub" style={{ display: "block", fontSize: 12, fontWeight: 600, opacity: 0.8 }}>{sub}</span>}
      </button>
    );
  };
  return (
    <div className={inLab ? "rt-shell rt-labpage" : "rt-shell"} style={{ minHeight: "100vh", background: `radial-gradient(1000px 500px at 10% -10%, rgba(34,211,238,0.12), transparent), radial-gradient(900px 500px at 100% 0%, rgba(167,139,250,0.12), transparent), ${P.page}`, color: P.ink, fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif", overflowX: "clip" }}>
      <style>{`
        *,*::before,*::after{box-sizing:border-box}
        html,body{margin:0;background:${P.page};overflow-x:clip;-webkit-text-size-adjust:100%}
        .rt-wrap{max-width:1100px;margin:0 auto;padding:12px 14px 28px}
        .rt-narrow{max-width:720px;margin:0 auto}
        .rt-h1{font-size:26px;font-weight:900;letter-spacing:-0.02em;margin:0;line-height:1.1;background:linear-gradient(90deg, ${P.ink}, ${P.cyan} 60%, ${P.violet});-webkit-background-clip:text;background-clip:text;color:transparent}
        .rt-head{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}
        .rt-head nav{display:flex;flex-wrap:wrap;gap:4px;font-size:14px}
        .rt-head nav a{text-decoration:none;padding:14px 8px}
        .rt-head nav a:first-child{padding-left:0;color:${P.cyan}}
        .rt-head nav a:not(:first-child){color:${P.soft}}
        .rt-tabs{display:flex;gap:4px;padding:5px;border-radius:16px;background:rgba(13,17,30,0.92);border:1px solid ${P.edge};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);margin-bottom:16px}
        @media (min-width:721px){ .rt-wrap{padding:24px 24px 40px} .rt-h1{font-size:34px} }
        .rt-labpage{height:var(--cl-vvh, 100dvh);min-height:0;overflow:hidden;display:flex;flex-direction:column}
        .rt-labpage .rt-wrap{flex:1;min-height:0;max-width:1280px;width:100%;padding:6px 12px 8px;display:flex;flex-direction:column}
        .rt-labpage .rt-head{flex-direction:row;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}
        .rt-labpage .rt-head nav a{padding:4px 6px;font-size:12px}
        .rt-labpage .rt-h1{font-size:16px;line-height:1.2}
        .rt-labpage .rt-tabs{margin-bottom:8px;padding:3px;border-radius:12px}
        .rt-labpage .rt-foot{display:none}
        .rt-labpage main{flex:1;min-height:0;display:flex;flex-direction:column}
        .rt-labs-work{flex:1;min-height:0;display:flex;flex-direction:column}
        @media (max-width:899px){
          .rt-labpage .rt-head nav{display:none}
        }
      `}</style>
      <div className="rt-wrap">
        <header className="rt-head">
          <nav>
            <a href="/">ET Labs</a>
            <a href="/study/">Security+ Study</a>
            <a href="/products">Products</a>
          </nav>
          <h1 className="rt-h1">Linux+ Study</h1>
        </header>
        <div className="rt-tabs" role="tablist" aria-label="Study mode">
          {tab("practice", "Practice", "250 questions")}
          {tab("lab", "Terminal", "10 missions")}
          {tab("labs", "Labs", "14 course labs")}
          {tab("grid", "The Grid", "16 districts")}
        </div>
        <main>{view === "practice" ? <div className="rt-narrow"><PracticeTests /></div> : view === "grid" ? <GridGame /> : view === "labs" ? <div className={inLab ? "rt-labs-work" : "rt-narrow"}><CourseLabs /></div> : <Lab />}</main>
        <footer className="rt-foot" style={{ marginTop: 28, paddingTop: 16, borderTop: `1px solid ${P.edge}`, fontSize: 12, lineHeight: 1.6, color: P.faint, textAlign: "center" }}>
          Not affiliated with or endorsed by CompTIA. CompTIA and Linux+ are trademarks of CompTIA, Inc. Practice questions are original study material, and terminal output in the lab is illustrative.
        </footer>
      </div>
    </div>
  );
}
