import { execute, homeOf, isValidLabUser, makeWorld, promptFor } from "./lab";

export const GRID_HOST = "Grid";
export const GRID_IP = "203.0.113.60";
export const GRID_STORAGE_KEY = "etlabs-linux-plus-grid-v1";
export const BANDIT_CREDIT_URL = "https://overthewire.org/wargames/bandit/";
export const BANDIT_CREDIT = "Inspired by OverTheWire Bandit";

export type GridLine = { text: string; kind: "sys" | "cmd" | "out" | "ok" | "err" };
export type GridProgress = { name: string; unlocked: number; solved: string[] };

export type GridLevel = {
  id: string;
  place: string;
  district: string;
  topic: string;
  path: string;
  goal: string;
  hints: [string, string];
  explain: string;
  key: string;
  chips: string[];
  /** Documented solving commands (shown in tests / report, not in the UI spoiler). */
  solve: string[];
};

export const LEVELS: GridLevel[] = [
  {
    id: "gate",
    place: "Arrival Gate",
    district: "Sector 1",
    topic: "ssh-style login, pwd, ls",
    path: "/grid/gate",
    goal: "Jack into the Grid, confirm where you are standing, and look around. The gate code is etched on a plaque you can see without opening it.",
    hints: [
      "From your laptop, log in with ssh, then your-name@ and the Grid's IP. After you're in, pwd says where you are and ls lists what's here.",
      "ls prints names. You don't need to open the plaque to read the code on it.",
    ],
    explain: "ssh opens a remote shell: username before the @, host after it. Here the host is a fictional address, 203.0.113.60, and nothing leaves your browser. pwd prints your working directory — the folder you're standing in. ls lists the names in that folder. A path that starts with / is absolute and always starts from the top of the world.",
    key: "FLX-GATE-7K2M",
    chips: ["pwd", "ls", "whoami"],
    solve: ["ssh <name>@203.0.113.60", "pwd", "ls"],
  },
  {
    id: "archive",
    place: "I/O Tower",
    district: "Sector 2",
    topic: "cat a file",
    path: "/grid/archive",
    goal: "A dispatch is waiting in this tower. Open it and read the district key inside.",
    hints: [
      "ls shows the file name. cat prints a file's contents to the screen.",
      "Type cat, a space, then the file name: cat dispatch.txt",
    ],
    explain: "cat concatenates files and writes them to standard output, which in this case is your terminal. Give it one file and it simply prints that file. Use it when you want to read a short text file all at once.",
    key: "FLX-ARCH-N4QX",
    chips: ["ls", "cat dispatch.txt", "pwd"],
    solve: ["cat dispatch.txt"],
  },
  {
    id: "shadows",
    place: "The Shadows",
    district: "Sector 3",
    topic: "hidden dotfiles (ls -a)",
    path: "/grid/shadows",
    goal: "This district looks empty, but something is hidden. Names that start with a dot stay invisible until you ask to see all files.",
    hints: [
      "ls hides names that start with a dot. ls -a shows all of them, including . and ..",
      "Once you see the hidden file, open it with cat .whisper",
    ],
    explain: "On Linux, a name that starts with a dot is a hidden file, often used for settings. ls skips those names by default so everyday listings stay tidy. ls -a (all) includes them. . is the folder you're in; .. is the parent.",
    key: "FLX-SHDW-P9VW",
    chips: ["ls", "ls -a", "cat .whisper"],
    solve: ["ls -a", "cat .whisper"],
  },
  {
    id: "broken-path",
    place: "The Broken Path",
    district: "Sector 4",
    topic: "files with spaces or a leading dash",
    path: "/grid/broken-path",
    goal: "Two odd names sit on this path. One has a space in it and is a decoy. The key is in the file whose name starts with a dash.",
    hints: [
      "A leading dash looks like a command option. Point at it as a path: cat ./-packet — or tell cat that options are over: cat -- -packet",
      "Names with spaces need quotes: cat \"last hop.txt\". That file is a decoy.",
    ],
    explain: "The shell splits words on spaces, so a name with a space must be quoted or escaped. A name that starts with a dash is worse: many commands treat it as flags. Two safe patterns are to prefix the path with ./ (this folder) or to put -- before the name, which means \"options stop here.\"",
    key: "FLX-DASH-M3LT",
    chips: ["ls", "cat ./-packet", "cat -- -packet", "cat \"last hop.txt\""],
    solve: ["cat ./-packet", "cat -- -packet"],
  },
  {
    id: "deep-stack",
    place: "The Deep Stack",
    district: "Sector 5",
    topic: "find by size, owner, or type",
    path: "/grid/deep-stack",
    goal: "A needle is buried in this stack of folders. The key file is a regular file, 33 bytes long, owned by root. Find it, then read it.",
    hints: [
      "find starts at a folder and walks everything under it. Try find /grid/deep-stack -type f -size 33c",
      "You can also search by owner: find /grid/deep-stack -type f -user root. Then cat the path it prints.",
    ],
    explain: "find walks a directory tree and prints paths that match tests you give it. -type f means a regular file (not a folder). -size 33c means exactly 33 bytes (the c is for characters/bytes). -user names the owner. find prints the path; you still use cat to read the file.",
    key: "FLX-FIND-W8YJ",
    chips: ["ls", "find /grid/deep-stack -type f -size 33c", "find /grid/deep-stack -type f -user root"],
    solve: ["find /grid/deep-stack -type f -size 33c", "find /grid/deep-stack -type f -user root"],
  },
  {
    id: "echo",
    place: "Echo Chamber",
    district: "Sector 6",
    topic: "grep in a big file",
    path: "/grid/echo",
    goal: "A long traffic log fills this chamber. The district key is on one line that contains the word cipher. Search; don't scroll.",
    hints: [
      "grep prints only the lines that match a pattern: grep cipher traffic.log",
      "You can also search for the key prefix: grep FLX traffic.log",
    ],
    explain: "grep searches text for a pattern and prints the matching lines. It's the right tool when a file is too big to read by eye. The first argument is the pattern; the next is the file. You can also pipe another command's output into grep.",
    key: "FLX-GREP-C5RQ",
    chips: ["ls", "grep cipher traffic.log", "grep FLX traffic.log"],
    solve: ["grep cipher traffic.log", "grep FLX traffic.log"],
  },
  {
    id: "sorting-floor",
    place: "Sorting Floor",
    district: "Sector 7",
    topic: "sort and uniq",
    path: "/grid/sorting-floor",
    goal: "signals.txt is full of repeated pings. Sort it, then keep only the line that appears once. That unique line is the key.",
    hints: [
      "uniq only collapses lines that sit next to each other, so sort first: sort signals.txt | uniq -u",
      "-u means unique: lines that appear exactly once. uniq -c counts each group if you want to inspect the pile.",
    ],
    explain: "sort puts lines in order, which groups identical lines together. uniq then collapses those neighbors. A pipe (|) sends the output of one command into the next. uniq -u prints lines that appeared exactly once; uniq -c prints a count in front of each group.",
    key: "FLX-UNIQ-B2HN",
    chips: ["ls", "sort signals.txt | uniq -u", "sort signals.txt | uniq -c"],
    solve: ["sort signals.txt | uniq -u"],
  },
  {
    id: "citadel",
    place: "The Citadel",
    district: "Sector 8",
    topic: "permissions, chmod, and sudo / root",
    path: "/grid/citadel",
    goal: "A sealed note in this district won't open until you fix its permissions. It points at the admin's home, /root, which you can only read in god mode.",
    hints: [
      "ls -l shows the mode string. sealed is likely ----------. Give yourself read with chmod u+r sealed or chmod 644 sealed, then cat sealed.",
      "The note points at /root/master.key. Regular users can't enter /root. Put sudo in front of the command: sudo cat /root/master.key. sudo runs one command as root, the admin.",
    ],
    explain: "ls -l shows permissions as a string like -rw-r--r--: owner, group, and everyone else, each with r, w, or x. chmod changes that mode; u+r adds read for the owner, and a number like 644 sets the bits directly. /root is the root user's home — a private room off the top of the world, not the same thing as /. sudo runs a single command as root after a password check. In this sim the password is accepted and nothing you type is stored.",
    key: "FLX-ROOT-Q6ZD",
    chips: ["ls -l", "chmod u+r sealed", "cat sealed", "sudo cat /root/master.key"],
    solve: ["chmod u+r sealed", "chmod 644 sealed", "sudo cat /root/master.key"],
  },
];

const OLD = "Nov 18 08:14";

function putDir(fs: Record<string, { type: string; content: string; mode: number; owner: string; group: string; attrs: string; mtime: string; size?: number }>, path: string, mode = 0o755, owner = "root") {
  fs[path] = { type: "dir", content: "", mode, owner, group: owner, attrs: "", mtime: OLD };
}

function putFile(
  fs: Record<string, { type: string; content: string; mode: number; owner: string; group: string; attrs: string; mtime: string; size?: number }>,
  path: string,
  content: string,
  mode = 0o644,
  owner = "root",
  size?: number,
) {
  fs[path] = { type: "file", content, mode, owner, group: owner, attrs: "", mtime: OLD, size };
}

function ensureParents(fs: Record<string, { type: string; content: string; mode: number; owner: string; group: string; attrs: string; mtime: string; size?: number }>, path: string) {
  const parts = path.split("/").filter(Boolean);
  let cur = "";
  for (let i = 0; i < parts.length - 1; i++) {
    cur += "/" + parts[i];
    if (!fs[cur]) putDir(fs, cur);
  }
}

function plantGrid(fs: Record<string, any>, user: string) {
  const home = homeOf(user);
  putDir(fs, "/grid", 0o755, "root");
  for (const lv of LEVELS) putDir(fs, lv.path, 0o755, "root");

  putFile(fs, "/grid/gate/FLX-GATE-7K2M", "The gate code is the name of this plaque.\n", 0o644, user);

  putFile(fs, "/grid/archive/dispatch.txt", "Dispatch from the I/O Tower.\nDistrict key: FLX-ARCH-N4QX\n", 0o644, user);

  putFile(fs, "/grid/shadows/.whisper", "A voice in the dark:\nFLX-SHDW-P9VW\n", 0o644, user);
  putFile(fs, "/grid/shadows/empty-hall.txt", "Nothing to see in the open.\n", 0o644, user);

  putFile(fs, "/grid/broken-path/last hop.txt", "This is a decoy. The key is in the file whose name starts with a dash.\n", 0o644, user);
  putFile(fs, "/grid/broken-path/-packet", "Captured packet payload:\nFLX-DASH-M3LT\n", 0o644, user);

  const stack = "/grid/deep-stack";
  const decoys: [string, string, number][] = [
    ["/grid/deep-stack/core/node-03/idle", "idle\n", 100],
    ["/grid/deep-stack/core/node-09/idle", "idle\n", 100],
    ["/grid/deep-stack/core/node-17/noise", "noise-noise-noise\n", 80],
    ["/grid/deep-stack/rim/cache/a.bin", "aaaaaaaa\n", 200],
    ["/grid/deep-stack/rim/cache/b.bin", "bbbbbbbb\n", 200],
    ["/grid/deep-stack/rim/notes.txt", "lots of empty shelves in this stack\n", 64],
    ["/grid/deep-stack/core/node-11/spark", "spark\n", 12],
  ];
  for (const [p] of decoys) ensureParents(fs, p);
  ensureParents(fs, "/grid/deep-stack/core/node-17/pulse");
  for (const [p, c, sz] of decoys) putFile(fs, p, c, 0o644, user, sz);
  putFile(fs, "/grid/deep-stack/core/node-17/pulse", "FLX-FIND-W8YJ\n", 0o644, "root", 33);

  const noiseWords = ["ack", "syn", "retry", "ping", "drop", "hold", "route", "idle"];
  const logLines: string[] = [];
  for (let i = 0; i < 180; i++) {
    const w = noiseWords[i % noiseWords.length];
    logLines.push(`pkt=${String(i).padStart(4, "0")} src=203.0.113.${(i % 50) + 10} ${w} ttl=${(i % 40) + 20}`);
    if (i === 113) logLines.push("pkt=0113 src=203.0.113.60 cipher=FLX-GREP-C5RQ ttl=64");
  }
  putFile(fs, "/grid/echo/traffic.log", logLines.join("\n") + "\n", 0o644, user);

  const signals: string[] = [];
  for (let i = 0; i < 24; i++) signals.push("ping");
  for (let i = 0; i < 18; i++) signals.push("ack");
  for (let i = 0; i < 11; i++) signals.push("retry");
  signals.splice(17, 0, "FLX-UNIQ-B2HN");
  putFile(fs, "/grid/sorting-floor/signals.txt", signals.join("\n") + "\n", 0o644, user);

  putFile(fs, "/grid/citadel/sealed", "The master key is kept in the admin's home: /root/master.key\n", 0o000, user);
  putFile(fs, "/root/master.key", "Citadel master key:\nFLX-ROOT-Q6ZD\n", 0o600, "root");

  void home;
  void stack;
}

export function makeGridWorld(user: string) {
  const name = isValidLabUser(user) ? user : "student";
  const w = makeWorld(name);
  const st = structuredClone(w.servers.Chicago);
  st.kv.ip = GRID_IP;
  st.kv.hn = "grid";
  plantGrid(st.fs, name);
  w.servers[GRID_HOST] = st;
  return w;
}

export function gridPrompt(w: Parameters<typeof promptFor>[0]): string {
  if (w.host === GRID_HOST) {
    const cwd = w.cwd === homeOf(w.user) ? "~" : w.cwd;
    return `[${w.user}@grid ${cwd}]$`;
  }
  return promptFor(w);
}

export function travelTo(w: ReturnType<typeof makeGridWorld>, levelIndex: number): string | null {
  const lv = LEVELS[levelIndex];
  if (!lv) return "No such district.";
  if (!w.host) return "Jack into the Grid first.";
  if (w.host !== GRID_HOST) return "You're on the wrong host. Exit, then ssh into the Grid.";
  w.prevDir = w.cwd;
  w.cwd = lv.path;
  return null;
}

export function emptyProgress(name = ""): GridProgress {
  return { name, unlocked: 0, solved: [] };
}

export function loadProgress(storage: { getItem(k: string): string | null } | null | undefined): GridProgress {
  if (!storage) return emptyProgress();
  try {
    const raw = storage.getItem(GRID_STORAGE_KEY);
    if (!raw) return emptyProgress();
    const p = JSON.parse(raw) as GridProgress;
    const name = typeof p.name === "string" && isValidLabUser(p.name) ? p.name : "";
    const unlocked = Math.max(0, Math.min(LEVELS.length, Number(p.unlocked) || 0));
    const solved = Array.isArray(p.solved) ? p.solved.filter((id) => LEVELS.some((l) => l.id === id)) : [];
    return { name, unlocked, solved };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(storage: { setItem(k: string, v: string): void } | null | undefined, progress: GridProgress): void {
  if (!storage) return;
  storage.setItem(GRID_STORAGE_KEY, JSON.stringify(progress));
}

export function normalizeKey(s: string): string {
  return s.trim().replace(/^district key:\s*/i, "").replace(/^.*\b(key|code):\s*/i, "").trim();
}

export function keyMatches(level: GridLevel, submitted: string): boolean {
  const got = normalizeKey(submitted).toUpperCase();
  return got === level.key.toUpperCase();
}

export function unlockLevel(progress: GridProgress, levelIndex: number): GridProgress {
  const lv = LEVELS[levelIndex];
  if (!lv) return progress;
  const solved = progress.solved.includes(lv.id) ? progress.solved : [...progress.solved, lv.id];
  const unlocked = Math.max(progress.unlocked, levelIndex + 1);
  return { ...progress, solved, unlocked };
}

type World = ReturnType<typeof makeGridWorld>;

export function gridExecute(w: World, raw: string, hist: string[]): { lines: GridLine[]; meta: Record<string, string>; clear: boolean; submitted?: string } {
  const trimmed = raw.trim();
  const sub = trimmed.match(/^submit\s+(\S.*)$/i);
  if (sub) {
    return { lines: [{ text: "Key held. Use the Submit key field, or it will be checked now.", kind: "sys" }], meta: {}, clear: false, submitted: normalizeKey(sub[1]) };
  }
  const beforeHost = w.host;
  const res = execute(w, raw, hist);
  if (!beforeHost && w.host === GRID_HOST) {
    w.cwd = "/grid/gate";
    w.prevDir = homeOf(w.user);
    res.lines.push({ text: "You materialize at the Arrival Gate (/grid/gate). Type pwd and ls to look around.", kind: "sys" });
  }
  return res;
}

export function keyInLines(level: GridLevel, lines: GridLine[]): boolean {
  const k = level.key.toUpperCase();
  return lines.some((l) => (l.kind === "out" || l.kind === "ok") && l.text.toUpperCase().includes(k));
}

export function sshChip(name: string): string {
  return `ssh ${name}@${GRID_IP}`;
}
