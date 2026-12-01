/**
 * Playthrough of Linux+ Course Labs 1-5 (plain hands-on labs).
 * Run from linux-plus/: npm test
 */
import {
  CHI_HOST,
  CHI_IP,
  COURSE_LABS,
  COURSE_MAP,
  COURSE_QUESTION_TOTAL,
  COURSE_STORAGE_KEY,
  courseExecute,
  coverageFor,
  coverageLabel,
  fillSolve,
  labById,
  loadCourseStore,
  makeCourseWorld,
  passesCourseTask,
  questionsForLab,
  replaySolved,
  saveCourseStore,
} from "../linux-plus/src/coursedata.ts";
import practice from "../linux-plus/practice-tests.json";

const failures = [];
function check(name, ok, detail) {
  if (!ok) failures.push(name + (detail ? ": " + detail : ""));
  else console.log("ok", name);
}

function allText(res) {
  return (res.lines || []).map((l) => l.kind + " " + l.text).join(" | ");
}

check("fourteen labs", COURSE_LABS.length === 14, String(COURSE_LABS.length));
check("ids 1-14", COURSE_LABS.every((l, i) => l.id === i + 1));
check("labs 1-5 ready", COURSE_LABS.slice(0, 5).every((l) => l.ready && l.tasks.length >= 8));
check("labs 6-14 upcoming", COURSE_LABS.slice(5).every((l) => !l.ready && l.tasks.length === 0));
check("titles", COURSE_LABS.map((l) => l.title).join(" | ") === [
  "Basic Linux Concepts",
  "Users and Groups",
  "Permissions",
  "File Management",
  "Text Files and Backup",
  "Software",
  "Storage",
  "Kernel and Processes",
  "Services",
  "Networking",
  "Security",
  "Installing Linux",
  "Scripting and Git",
  "Containers and Ansible",
].join(" | "));

const src = JSON.stringify(COURSE_LABS.map((l) => ({ title: l.title, scenario: l.scenario, tasks: l.tasks.map((t) => ({ s: t.short, t: t.text, h: t.hint, e: t.explain, sol: t.solve })) })));
check("no travis in lab copy", !/travis/i.test(src));
check("chicago ip", CHI_IP === "203.0.113.20" && src.includes(CHI_IP));
check("no private class ips as hosts", !/(?:^|[^0-9])(?:10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(src));
check("every ready task has hint and explain", COURSE_LABS.filter((l) => l.ready).every((l) => l.tasks.every((t) => t.hint.length > 10 && t.explain.length > 40 && t.solve.length >= 1)));
check("storage key", COURSE_STORAGE_KEY === "etlabs-linux-plus-courselabs-v2");
check("labById", labById(3)?.title === "Permissions" && !labById(99));

const mem = new Map();
const storage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, v); },
};
saveCourseStore(storage, { done: { "1": 3, "2": 0 }, quiz: { "1": 2 } });
const loaded = loadCourseStore(storage);
check("progress saved", loaded.done["1"] === 3 && loaded.done["2"] === 0 && loaded.quiz["1"] === 2, JSON.stringify(loaded));

function play(lab, user, extras) {
  const w = makeCourseWorld(user, lab);
  const hist = [];
  const notes = [];
  for (let i = 0; i < lab.tasks.length; i++) {
    const task = lab.tasks[i];
    const cmds = (extras && extras[i]) ? extras[i] : task.solve.map((c) => fillSolve(c, user));
    let passed = false;
    let last = "";
    for (const c of cmds) {
      const before = structuredClone(w);
      hist.unshift(c);
      const res = courseExecute(w, c, hist);
      last = allText(res);
      if (passesCourseTask(lab, i, before, w, res)) passed = true;
    }
    if (!passed) notes.push(`task ${i + 1} (${task.short}) failed after: ${cmds.join(" && ")} :: ${last}`);
  }
  return notes;
}

const user = "sam";
for (const lab of COURSE_LABS.filter((l) => l.ready)) {
  const notes = play(lab, user);
  check(`play ${lab.id} ${lab.title}`, notes.length === 0, notes.join(" | "));
}

// Equivalents
function oneTask(labId, step, cmds, userName = "sam") {
  const lab = labById(labId);
  const w = makeCourseWorld(userName, lab);
  replaySolved(w, lab, step, []);
  let passed = false;
  let last = "";
  const hist = [];
  for (const c of cmds) {
    const before = structuredClone(w);
    hist.unshift(c);
    const res = courseExecute(w, c, hist);
    last = allText(res);
    if (passesCourseTask(lab, step, before, w, res)) passed = true;
  }
  return { passed, last, w };
}

let eq = oneTask(2, 1, ["ssh sam@203.0.113.20", "sudo useradd patel"]);
check("useradd without -m still creates home", eq.passed && !!eq.w.servers.Chicago.users.patel, eq.last);

eq = oneTask(2, 6, ["sudo gpasswd -a patel ops"]);
check("gpasswd equivalent of usermod -aG", eq.passed, eq.last);

eq = oneTask(2, 3, ["sudo usermod -L patel"]);
check("usermod -L equivalent of passwd -l", eq.passed, eq.last);

eq = oneTask(2, 4, ["localectl status"]);
check("localectl status equivalent of locale", eq.passed, eq.last);

eq = oneTask(3, 4, ["sudo chmod 4755 /usr/local/bin/idcheck"]);
check("chmod 4755 equivalent of u+s", eq.passed, eq.last);

eq = oneTask(5, 4, ["bzip2 /tmp/scratch.txt"]);
check("bzip2 equivalent of gzip", eq.passed && !!eq.w.servers.Chicago.fs["/tmp/scratch.txt.bz2"], eq.last);

eq = oneTask(5, 6, ["cat -- awkward/-draft"]);
check("cat -- awkward/-draft accepted", eq.passed, eq.last);

eq = oneTask(1, 7, ["sudo --list"]);
check("sudo --list equivalent of sudo -l", eq.passed, eq.last);

// A wrong command should not pass the current task
eq = oneTask(1, 1, ["pwd"]);
check("pwd does not satisfy whoami", !eq.passed, eq.last);

eq = oneTask(4, 4, ["grep ERROR /var/log/inbox/jobs/run-441.log"]);
check("grep on the log file accepted", eq.passed, eq.last);

// Resume replay leaves later state in place
{
  const lab = labById(2);
  const w = makeCourseWorld("sam", lab);
  replaySolved(w, lab, 6, []);
  check("replay creates patel and ops", !!w.servers[CHI_HOST].users.patel && "ops" in w.servers[CHI_HOST].groups && w.host === CHI_HOST, `host=${w.host}`);
}

// Login banner uses documentation-range IP
{
  const lab = labById(1);
  const w = makeCourseWorld("sam", lab);
  const res = courseExecute(w, "ssh sam@203.0.113.20", []);
  check("login banner uses 203.0.113.70", /203\.0\.113\.70/.test(allText(res)) && !/10\.0\.0\.12/.test(allText(res)), allText(res));
}

// ACL actually grants read after setfacl (can() honors ACL)
{
  const lab = labById(3);
  const w = makeCourseWorld("sam", lab);
  replaySolved(w, lab, lab.tasks.length, []);
  const res = courseExecute(w, "sudo setfacl -m u:sam:r /srv/share/ledger", []);
  const cat = courseExecute(w, "cat /srv/share/ledger", []);
  check("ACL lets the named user read ledger", /Q4 figures/.test(allText(cat)), allText(res) + " :: " + allText(cat));
}

check("fillSolve substitutes user", fillSolve("ssh USER@203.0.113.20", "sam") === "ssh sam@203.0.113.20");

// ---- practice-question mapping ----
check("map total is 250", COURSE_MAP.total === 250 && COURSE_QUESTION_TOTAL === 250 && COURSE_MAP.questions.length === 250);
const practiceIds = practice.questions.map((q) => q.id);
check("practice bank has 250 unique ids", practice.questions.length === 250 && new Set(practiceIds).size === 250);
const mapIds = COURSE_MAP.questions.map((q) => q.id);
check("map covers every practice id", practiceIds.every((id) => mapIds.includes(id)) && mapIds.every((id) => practiceIds.includes(id)));
check("map ids are unique", new Set(mapIds).size === 250);
check("every map row has lab 1-14 and strong|loose", COURSE_MAP.questions.every((q) => q.lab >= 1 && q.lab <= 14 && (q.fit === "strong" || q.fit === "loose") && q.topic.length > 2));
const sumLabs = COURSE_MAP.labs.reduce((n, l) => n + l.count, 0);
check("lab counts sum to 250", sumLabs === 250 && COURSE_MAP.labs.length === 14, String(sumLabs));
check("lab counts match questions", COURSE_MAP.labs.every((l) => questionsForLab(l.id).length === l.count && l.strong + l.loose === l.count));
check("coverage labels", coverageLabel(1).includes("of 250") && coverageFor(1).count === questionsForLab(1).length);

for (const lab of COURSE_LABS.filter((l) => l.ready)) {
  check(`lab ${lab.id} has 3-5 checks`, lab.checks.length >= 3 && lab.checks.length <= 5, String(lab.checks.length));
  const mapped = new Set(questionsForLab(lab.id).map((q) => q.id));
  check(`lab ${lab.id} check sources belong to the lab`, lab.checks.every((c) => mapped.has(c.sourceId)), lab.checks.map((c) => c.sourceId).join(","));
  for (const c of lab.checks) {
    const src = practice.questions.find((q) => q.id === c.sourceId);
    const srcStem = (src?.stem || []).filter((b) => b.t === "p").map((b) => b.v).join(" ").replace(/\s+/g, " ").trim();
    const chk = c.stem.replace(/\s+/g, " ").trim();
    check(`lab ${lab.id} check ${c.sourceId} is reworded`, chk !== srcStem && chk.length > 20, chk.slice(0, 60));
    const bankOpts = new Set((src?.options || []).map((o) => o.text.replace(/\s+/g, " ").trim()));
    const copied = c.options.some((o) => bankOpts.has(o.text.replace(/\s+/g, " ").trim()));
    check(`lab ${lab.id} check ${c.sourceId} options are reworded`, !copied);
    check(`lab ${lab.id} check ${c.sourceId} has 4 options and a valid answer`, c.options.length === 4 && c.answer >= 0 && c.answer < 4 && c.options.every((o) => o.why.length > 15));
  }
}

const emptyLabs = [6, 7, 8, 9, 10, 11, 12, 13, 14].every((id) => (labById(id)?.checks.length ?? 0) === 0);
check("upcoming labs have no checks yet", emptyLabs);

if (failures.length) {
  console.error("\nFAILED:");
  for (const f of failures) console.error(" -", f);
  process.exit(1);
}
console.log("\nAll course lab checks passed.");
