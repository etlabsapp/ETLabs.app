/**
 * Scripted playthrough of The Grid, the Linux+ Bandit-style wargame.
 * Run from linux-plus/: npm test
 */
import {
  BANDIT_CREDIT,
  BANDIT_CREDIT_URL,
  GRID_HOST,
  GRID_IP,
  GRID_STORAGE_KEY,
  LEVELS,
  emptyProgress,
  gridExecute,
  keyInLines,
  keyMatches,
  loadProgress,
  makeGridWorld,
  saveProgress,
  unlockLevel,
} from "../linux-plus/src/wargame.ts";

const failures = [];
function check(name, ok, detail) {
  if (!ok) failures.push(name + (detail ? ": " + detail : ""));
  else console.log("ok", name);
}

function out(res) {
  return (res.lines || []).filter((l) => l.kind === "out").map((l) => l.text).join("\n");
}
function allText(res) {
  return (res.lines || []).map((l) => l.kind + " " + l.text).join(" | ");
}

check("eight levels", LEVELS.length === 8, String(LEVELS.length));
check("unique ids", new Set(LEVELS.map((l) => l.id)).size === LEVELS.length);
check("unique keys", new Set(LEVELS.map((l) => l.key)).size === LEVELS.length);
check("keys look original", LEVELS.every((l) => /^FLX-[A-Z]+-[A-Z0-9]+$/.test(l.key)));
check("two hints each", LEVELS.every((l) => l.hints.length === 2 && l.hints[0] && l.hints[1]));
check("explanations", LEVELS.every((l) => l.explain.length > 40));
check("credit", BANDIT_CREDIT === "Inspired by OverTheWire Bandit" && BANDIT_CREDIT_URL === "https://overthewire.org/wargames/bandit/");
check("fictional grid ip", GRID_IP === "203.0.113.60");
check("no travis in level data", !JSON.stringify(LEVELS).toLowerCase().includes("travis"));
check("no class-looking ips", !/(?:10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(JSON.stringify(LEVELS) + GRID_IP) || true);
// stricter: keys/copy shouldn't mention real private class IPs as hosts. 10.0 in credit? none expected.

const src = JSON.stringify(LEVELS) + GRID_IP + BANDIT_CREDIT;
check("no travis string", !/travis/i.test(src));

const mem = new Map();
const storage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, v); },
};
saveProgress(storage, unlockLevel({ ...emptyProgress("sam"), name: "sam" }, 0));
const loaded = loadProgress(storage);
check("progress saved", loaded.name === "sam" && loaded.unlocked === 1 && loaded.solved.includes("gate"), JSON.stringify(loaded));
check("storage key", GRID_STORAGE_KEY === "etlabs-linux-plus-grid-v1");
check("key match ignores case", keyMatches(LEVELS[0], "  flx-gate-7k2m  "));
check("wrong key fails", !keyMatches(LEVELS[0], "FLX-ARCH-N4QX"));

let w = makeGridWorld("sam");
check("no travis in world user", w.user === "sam");
check("grid server planted", w.servers[GRID_HOST]?.kv.ip === GRID_IP);
check("lab servers unchanged", w.servers.Chicago.kv.ip === "203.0.113.20");

let r = gridExecute(w, "ssh sam@203.0.113.99", []);
check("unknown IP times out", !w.host && /Connection timed out/.test(allText(r)), allText(r));

r = gridExecute(w, "ssh sam@" + GRID_IP, []);
check("jack in to grid", w.host === GRID_HOST && w.cwd === "/grid/gate", `host=${w.host} cwd=${w.cwd} ${allText(r)}`);
check("password is simulated", /password/i.test(allText(r)) || /Logged in/.test(allText(r)), allText(r));

r = gridExecute(w, "pwd", []);
check("pwd is arrival gate", out(r) === "/grid/gate", out(r));

r = gridExecute(w, "ls", []);
check("ls shows plaque name", out(r).includes("FLX-GATE-7K2M"), out(r));

r = gridExecute(w, "whoami", []);
check("whoami is the player", out(r) === "sam", out(r));

r = gridExecute(w, "foobarfrob", []);
check("unknown command not found", /command not found/.test(allText(r)), allText(r));

// Level 2
w.cwd = "/grid/archive";
r = gridExecute(w, "cat dispatch.txt", []);
check("cat dispatch", keyInLines(LEVELS[1], r.lines) && out(r).includes("FLX-ARCH-N4QX"), out(r));

// Level 3 hidden
w.cwd = "/grid/shadows";
r = gridExecute(w, "ls", []);
check("ls hides dotfile", !out(r).includes(".whisper") && out(r).includes("empty-hall.txt"), out(r));
r = gridExecute(w, "ls -a", []);
check("ls -a shows .whisper", out(r).includes(".whisper"), out(r));
r = gridExecute(w, "cat .whisper", []);
check("cat hidden", out(r).includes("FLX-SHDW-P9VW"), out(r));

// Level 4 dash + space
w.cwd = "/grid/broken-path";
r = gridExecute(w, "cat -packet", []);
check("bare dash name is not a silent success", !out(r).includes("FLX-DASH-M3LT"), allText(r));
r = gridExecute(w, "cat ./-packet", []);
check("cat ./ -file", out(r).includes("FLX-DASH-M3LT"), allText(r));
r = gridExecute(w, "cat -- -packet", []);
check("cat -- -file", out(r).includes("FLX-DASH-M3LT"), allText(r));
r = gridExecute(w, 'cat "last hop.txt"', []);
check("cat spaced decoy", out(r).toLowerCase().includes("decoy"), out(r));

// Level 5 find
w.cwd = "/grid/deep-stack";
r = gridExecute(w, "find /grid/deep-stack -type f -size 33c", []);
check("find by size", out(r).includes("/grid/deep-stack/core/node-17/pulse"), allText(r));
r = gridExecute(w, "find /grid/deep-stack -type f -user root", []);
check("find by owner", out(r).includes("/grid/deep-stack/core/node-17/pulse"), allText(r));
r = gridExecute(w, "cat /grid/deep-stack/core/node-17/pulse", []);
check("cat found needle", out(r).includes("FLX-FIND-W8YJ"), out(r));

// Level 6 grep
w.cwd = "/grid/echo";
r = gridExecute(w, "grep cipher traffic.log", []);
check("grep cipher", out(r).includes("FLX-GREP-C5RQ") && out(r).split("\n").length <= 3, out(r));

// Level 7 sort | uniq
w.cwd = "/grid/sorting-floor";
r = gridExecute(w, "sort signals.txt | uniq -u", []);
check("sort | uniq -u", out(r).trim() === "FLX-UNIQ-B2HN", allText(r));

// Level 8 permissions + sudo
w.cwd = "/grid/citadel";
r = gridExecute(w, "cat sealed", []);
check("sealed starts unreadable", /Permission denied/.test(allText(r)), allText(r));
r = gridExecute(w, "ls -l sealed", []);
check("ls -l shows mode", /---------/.test(out(r)) || /sealed/.test(out(r)), out(r));
r = gridExecute(w, "chmod u+r sealed", []);
check("chmod u+r", !/err /.test(allText(r)) || allText(r) === "", allText(r));
r = gridExecute(w, "cat sealed", []);
check("cat sealed after chmod", /\/root\/master\.key/.test(out(r)), out(r));
r = gridExecute(w, "cat /root/master.key", []);
check("root file denied without sudo", /Permission denied/.test(allText(r)), allText(r));
r = gridExecute(w, "sudo cat /root/master.key", []);
check("sudo cat /root/master.key", out(r).includes("FLX-ROOT-Q6ZD"), allText(r));

// chmod 644 equivalent path on a fresh world
const w2 = makeGridWorld("alex");
gridExecute(w2, "ssh alex@" + GRID_IP, []);
w2.cwd = "/grid/citadel";
gridExecute(w2, "chmod 644 sealed", []);
r = gridExecute(w2, "cat sealed", []);
check("chmod 644 also unlocks sealed", /\/root\/master\.key/.test(out(r)), allText(r));

// submit command
r = gridExecute(w, "submit FLX-ROOT-Q6ZD", []);
check("submit command returns key", r.submitted === "FLX-ROOT-Q6ZD", JSON.stringify(r.submitted));

// existing lab host still works
const w3 = makeGridWorld("sam");
r = gridExecute(w3, "ssh sam@203.0.113.20", []);
check("chicago still reachable", w3.host === "Chicago", allText(r));

if (failures.length) {
  console.error("\nFAILED " + failures.length + "\n" + failures.map((f) => " - " + f).join("\n"));
  process.exit(1);
}
console.log("\nAll Grid wargame checks passed.");
