import {
  SERVERS,
  execute,
  homeOf,
  makeWorld,
  type FNode,
  type Line,
  type Meta,
  type SState,
  type World,
} from "./lab";

export const COURSE_STORAGE_KEY = "etlabs-linux-plus-courselabs-v1";
export const CHI_IP = "203.0.113.20";
export const CHI_HOST = "Chicago";

export type CourseCtx = {
  verb: string;
  cmds: string[];
  ok: boolean;
  host: string | null;
  prevHost: string | null;
  cwd: string;
  st: SState | null;
  w: World;
  meta: Meta;
};

export type CourseTask = {
  short: string;
  text: string;
  hint: string;
  explain: string;
  check: (c: CourseCtx) => boolean;
  solve: string[];
};

export type CourseLab = {
  id: number;
  title: string;
  section: string;
  scenario: string;
  ready: boolean;
  chips: string[];
  plant?: (w: World) => void;
  tasks: CourseTask[];
};

const MT = "Dec  1 10:00";
const chi = (w: World): SState => w.servers[CHI_HOST];
const F = (c: CourseCtx, p: string): FNode | undefined => c.st?.fs[p];
const listed = (c: CourseCtx): string[] => (c.meta.listed ?? "").split("|");
const cmd = (c: CourseCtx, re: RegExp): boolean => c.cmds.some((x) => re.test(x));
const modeOf = (n: FNode | undefined): number => (n ? n.mode & 0o7777 : 0);

function ensureDir(st: SState, path: string, mode = 0o755, owner = "root", group = owner): void {
  const parts = path.split("/").filter(Boolean);
  let cur = "";
  for (const p of parts) {
    cur += "/" + p;
    if (!st.fs[cur]) st.fs[cur] = { type: "dir", content: "", mode, owner, group, attrs: "", mtime: MT };
  }
}

function putFile(st: SState, path: string, content: string, mode = 0o644, owner = "root", group = owner, attrs = ""): void {
  const i = path.lastIndexOf("/");
  if (i > 0) ensureDir(st, path.slice(0, i));
  st.fs[path] = { type: "file", content, mode, owner, group, attrs, mtime: MT };
}

function manPage(name: string, section: string, summary: string, flags: string): string {
  return `${name.toUpperCase()}(${section})                    User Commands\n\nNAME\n       ${name} - ${summary}\n\nSYNOPSIS\n       ${name} [OPTION]... [ARGUMENT]...\n\nDESCRIPTION\n       (sim) ${flags}\n\n       This is a short simulated page, not a full manual.\n`;
}

function plantMan(st: SState): void {
  ensureDir(st, "/usr/share/man/man1");
  ensureDir(st, "/usr/share/man/man8");
  putFile(st, "/usr/share/man/man1/ls.1", manPage("ls", "1", "list directory contents", "List files and folders. -l is a long listing (permissions, owner, size, date). -a includes names that start with a dot. Combine them as ls -la."));
  putFile(st, "/usr/share/man/man1/pwd.1", manPage("pwd", "1", "print the working directory", "Print the full path of the folder you are in. No options are required for this practice."));
  putFile(st, "/usr/share/man/man8/sudo.8", manPage("sudo", "8", "run a command as another user", "sudo runs one command as root after you are allowed in the sudoers configuration. sudo -l lists the commands your account may run."));
}

function plantBase(w: World): void {
  const st = chi(w);
  plantMan(st);
  ensureDir(st, "/etc/sudoers.d", 0o755);
  putFile(st, "/etc/sudoers.d/ops", "%ops ALL=(ALL) ALL\n", 0o440);
}

export function ctxFrom(before: World, after: World, res: { lines: Line[]; meta: Meta }): CourseCtx {
  return {
    verb: res.meta.verb ?? "",
    cmds: (res.meta.cmds ?? "").split("\n"),
    ok: !res.lines.some((l) => l.kind === "err"),
    host: after.host,
    prevHost: before.host,
    cwd: after.cwd,
    st: after.host ? after.servers[after.host] : null,
    w: after,
    meta: res.meta,
  };
}

export function courseExecute(w: World, raw: string, hist: string[]): { lines: Line[]; meta: Meta; clear: boolean } {
  return execute(w, raw, hist);
}

export function makeCourseWorld(user: string, lab: CourseLab): World {
  const w = makeWorld(user);
  plantBase(w);
  lab.plant?.(w);
  return w;
}

export function replaySolved(w: World, lab: CourseLab, done: number, hist: string[]): string[] {
  const h = hist.slice();
  const n = Math.max(0, Math.min(done, lab.tasks.length));
  for (let i = 0; i < n; i++) {
    for (const c of lab.tasks[i].solve) {
      const cmd = fillSolve(c, w.user);
      h.unshift(cmd);
      courseExecute(w, cmd, h);
    }
  }
  return h;
}

export function passesCourseTask(lab: CourseLab, step: number, before: World, after: World, res: { lines: Line[]; meta: Meta }): boolean {
  const task = lab.tasks[step];
  if (!task) return false;
  return task.check(ctxFrom(before, after, res));
}

export type CourseStore = { done: Record<string, number> };

export function emptyCourseStore(): CourseStore {
  return { done: {} };
}

export function loadCourseStore(storage: { getItem(k: string): string | null }): CourseStore {
  try {
    const raw = storage.getItem(COURSE_STORAGE_KEY);
    if (!raw) return emptyCourseStore();
    const p = JSON.parse(raw) as CourseStore;
    if (!p || typeof p !== "object" || typeof p.done !== "object" || !p.done) return emptyCourseStore();
    const done: Record<string, number> = {};
    for (const [k, v] of Object.entries(p.done)) {
      if (Number.isFinite(v) && (v as number) >= 0) done[k] = Math.floor(v as number);
    }
    return { done };
  } catch {
    return emptyCourseStore();
  }
}

export function saveCourseStore(storage: { setItem(k: string, v: string): void }, store: CourseStore): void {
  try { storage.setItem(COURSE_STORAGE_KEY, JSON.stringify(store)); } catch { /* ignore */ }
}

/* ================= Labs ================= */

const lab1: CourseLab = {
  id: 1,
  title: "Basic Linux Concepts",
  section: "Lab 1 of 14",
  scenario: "A new lab host in Chicago (203.0.113.20) was just assigned to you. Sign in, look around, and confirm you can run privileged commands. Output here is simulated; nothing connects to a real server.",
  ready: true,
  chips: ["ssh", "whoami", "pwd", "ls", "man", "mkdir", "cp", "sudo"],
  tasks: [
    {
      short: "Sign in",
      text: "Log into the Chicago lab host at 203.0.113.20.",
      hint: "Use ssh with your username, an @, and the host's IP address.",
      explain: "ssh starts a remote shell. The form is username@address. In this practice the password is accepted automatically and labeled as simulated.",
      check: (c) => c.prevHost === null && c.host === CHI_HOST,
      solve: ["ssh USER@203.0.113.20"],
    },
    {
      short: "Who",
      text: "Print the account you are using on the host.",
      hint: "whoami prints the username of the current account.",
      explain: "whoami answers “who am I?” and prints your username. It is a quick check that you logged in as the account you expected.",
      check: (c) => c.host === CHI_HOST && c.verb === "whoami" && !c.meta.sudo,
      solve: ["whoami"],
    },
    {
      short: "Where",
      text: "Print the full path of the folder you are in.",
      hint: "pwd stands for print working directory.",
      explain: "pwd shows your current location in the filesystem. After an SSH login you usually start in your home directory, /home/yourname.",
      check: (c) => c.host === CHI_HOST && c.verb === "pwd",
      solve: ["pwd"],
    },
    {
      short: "List",
      text: "List everything in your home folder in long format, including hidden names that start with a dot.",
      hint: "ls lists names. -l is the long format. -a includes hidden (dot) files. You can combine them as ls -la or ls -al, and you can add a path such as ~.",
      explain: "ls -l shows permissions, owner, size, and date. -a includes names like .bashrc. Together they are the usual first look at a home directory.",
      check: (c) => c.verb === "ls" && !!c.meta.long && !!c.meta.all && listed(c).includes(homeOf(c.w.user)),
      solve: ["ls -la"],
    },
    {
      short: "Manual",
      text: "Open the manual page for ls.",
      hint: "man followed by a command name shows that command's manual. Try man ls.",
      explain: "man opens a manual page. In this practice a short simulated page is enough. On a real system, type q to leave the pager. Tab completion (the Tab key) also helps you finish command and file names.",
      check: (c) => c.ok && c.verb === "man" && cmd(c, /^man\s+ls$/),
      solve: ["man ls"],
    },
    {
      short: "Folder",
      text: "Create a directory named practice in your home folder.",
      hint: "mkdir creates a directory. From your home folder, mkdir practice is enough. mkdir ~/practice also works.",
      explain: "mkdir makes a new folder. Paths that start with ~ mean “my home directory,” so the new folder ends up at /home/yourname/practice.",
      check: (c) => F(c, homeOf(c.w.user) + "/practice")?.type === "dir",
      solve: ["mkdir practice"],
    },
    {
      short: "Copy",
      text: "Copy notes.txt from your home folder into the new practice directory.",
      hint: "cp copies a file. Give the source first, then the destination directory: cp notes.txt practice/",
      explain: "cp source dest copies a file. When the destination is a directory, the file keeps its name inside that directory.",
      check: (c) => (F(c, homeOf(c.w.user) + "/practice/notes.txt")?.content ?? "") === (F(c, homeOf(c.w.user) + "/notes.txt")?.content ?? "missing"),
      solve: ["cp notes.txt practice/"],
    },
    {
      short: "sudo",
      text: "List the commands your account is allowed to run with sudo.",
      hint: "sudo -l (or sudo --list) prints your sudo privileges. You may be asked for a password; in this practice it is accepted automatically.",
      explain: "sudo runs a single command as root if your account is allowed. sudo -l shows the rules that apply to you. Those rules come from /etc/sudoers and files in /etc/sudoers.d.",
      check: (c) => c.ok && cmd(c, /^sudo\s+(-l|--list)\b/),
      solve: ["sudo -l"],
    },
  ],
};

const lab2: CourseLab = {
  id: 2,
  title: "Users and Groups",
  section: "Lab 2 of 14",
  scenario: "A contractor named patel is joining the operations team on Chicago (203.0.113.20) for a 90-day engagement. Create the account, set password policy, put them in the right group, and confirm how privileged access is configured.",
  ready: true,
  chips: ["ssh", "sudo", "useradd", "chage", "passwd", "locale", "groupadd", "usermod", "gpasswd", "visudo"],
  tasks: [
    {
      short: "Sign in",
      text: "Log into the Chicago lab host at 203.0.113.20.",
      hint: "ssh username@203.0.113.20",
      explain: "User and group changes are made on the host itself, so start by opening a session on Chicago.",
      check: (c) => c.prevHost === null && c.host === CHI_HOST,
      solve: ["ssh USER@203.0.113.20"],
    },
    {
      short: "useradd",
      text: "Create a user named patel with a home directory.",
      hint: "useradd adds an account. -m creates the home folder. This needs sudo: sudo useradd -m patel.",
      explain: "useradd creates the account and a matching primary group. -m creates /home/patel. Without sudo the command cannot update /etc/passwd.",
      check: (c) => !!c.st?.users.patel && !!F(c, "/home/patel"),
      solve: ["sudo useradd -m patel"],
    },
    {
      short: "chage",
      text: "Set the maximum password age for patel to 90 days.",
      hint: "chage changes password aging. -M sets the maximum number of days. Use sudo chage -M 90 patel. chage -l patel reviews the result.",
      explain: "chage -M 90 means the password must be changed at least every 90 days. Other useful flags include -m (minimum days) and -l (list the current policy).",
      check: (c) => c.st?.users.patel?.maxDays === 90,
      solve: ["sudo chage -M 90 patel"],
    },
    {
      short: "passwd",
      text: "Lock patel's password until they start work.",
      hint: "passwd -l locks an account (root only). usermod -L does the same. Try sudo passwd -l patel. passwd -S shows the status; passwd -u unlocks later.",
      explain: "passwd -l (or usermod -L) locks the password so interactive logins fail until you unlock it with passwd -u or usermod -U. The account still exists.",
      check: (c) => c.st?.users.patel?.locked === true,
      solve: ["sudo passwd -l patel"],
    },
    {
      short: "locale",
      text: "Show the current system locale.",
      hint: "locale prints the LANG and LC_* variables. localectl status (or just localectl) shows the systemd view. localectl set-locale LANG=en_US.UTF-8 would change it.",
      explain: "Locale settings control language, date, and character encoding. locale shows the variables in your session. localectl talks to the system-wide default.",
      check: (c) => c.ok && (c.verb === "locale" || c.verb === "localectl"),
      solve: ["locale"],
    },
    {
      short: "groupadd",
      text: "Create a group named ops.",
      hint: "sudo groupadd ops",
      explain: "groupadd creates a group entry in /etc/group. You can then add users to it with usermod -aG or gpasswd -a.",
      check: (c) => !!c.st && "ops" in c.st.groups,
      solve: ["sudo groupadd ops"],
    },
    {
      short: "Membership",
      text: "Add patel to the ops group as a supplementary group.",
      hint: "sudo usermod -aG ops patel appends the group (-a is important, or you may replace existing groups). sudo gpasswd -a patel ops does the same.",
      explain: "usermod -aG group user adds a supplementary group and keeps the ones already there. gpasswd -a user group is the older equivalent. Check with id patel or getent group ops.",
      check: (c) => !!c.st?.users.patel?.groups.includes("ops"),
      solve: ["sudo usermod -aG ops patel"],
    },
    {
      short: "Your group",
      text: "Add your own account to the ops group as well.",
      hint: "Same command, but use your username: sudo usermod -aG ops $USER or type your name. gpasswd -a works too.",
      explain: "Group membership is not applied to a session that is already open until you log in again on a real system. In this practice the change is visible right away with groups or id.",
      check: (c) => !!c.st?.users[c.w.user]?.groups.includes("ops"),
      solve: ["sudo usermod -aG ops USER"],
    },
    {
      short: "sudoers.d",
      text: "List the files in /etc/sudoers.d, then display the ops drop-in with sudo.",
      hint: "ls /etc/sudoers.d then sudo cat /etc/sudoers.d/ops. Ordinary accounts cannot read that file.",
      explain: "Drop-in files in /etc/sudoers.d are included by the main sudoers file. They let you add rules without editing /etc/sudoers directly. A typical line like %ops ALL=(ALL) ALL grants the ops group full sudo.",
      check: (c) => c.ok && (cmd(c, /cat\s+\/etc\/sudoers\.d\/ops/) || (c.verb === "cat" && (c.cmds.join(" ").includes("/etc/sudoers.d/ops")))),
      solve: ["sudo cat /etc/sudoers.d/ops"],
    },
    {
      short: "visudo",
      text: "Run the command that edits /etc/sudoers safely and checks the syntax before saving.",
      hint: "The command combines sudo with a syntax-checking editor. It is visudo (you can also type sudo visudo).",
      explain: "visudo opens /etc/sudoers and refuses to save a broken file, which could lock out admin access. Prefer visudo (or a carefully named drop-in under /etc/sudoers.d) over editing the file with a plain editor.",
      check: (c) => c.cmds.some((x) => /(^|\s)visudo$/.test(x.trim())),
      solve: ["sudo visudo"],
    },
  ],
};

function plantLab3(w: World): void {
  const st = chi(w);
  const me = w.user;
  if (!st.groups.staff) st.groups.staff = 4001;
  if (!st.users.morgan) {
    st.users.morgan = { uid: 2002, gid: "morgan", groups: [], home: "/home/morgan", shell: "/bin/bash", gecos: "Morgan", maxDays: 99999, minDays: 0, locked: false };
    st.groups.morgan = 2002;
  }
  ensureDir(st, "/srv/share", 0o777, "root", "root");
  ensureDir(st, "/srv/share/drop", 0o777, "root", "root");
  putFile(st, "/srv/share/policy.txt", "Change control policy (sim)\n", 0o644, "root", "root", "i");
  putFile(st, "/srv/share/ledger", "Q4 figures (sim)\n", 0o600, "root", "root");
  putFile(st, "/usr/local/bin/idcheck", "#!/bin/bash\necho idcheck (sim)\n", 0o755, "root", "root");
  void me;
}

const lab3: CourseLab = {
  id: 3,
  title: "Permissions",
  section: "Lab 3 of 14",
  scenario: "A shared folder /srv/share on Chicago (203.0.113.20) is world-writable and owned by root. Tighten ownership and modes, set the special bits that belong there, and grant one extra person access with an ACL.",
  ready: true,
  chips: ["ssh", "sudo", "ls", "chown", "chmod", "lsattr", "chattr", "getfacl", "setfacl"],
  plant: plantLab3,
  tasks: [
    {
      short: "Sign in",
      text: "Log into the Chicago lab host at 203.0.113.20.",
      hint: "ssh username@203.0.113.20",
      explain: "Permission changes are made on the host, so open a session on Chicago first.",
      check: (c) => c.prevHost === null && c.host === CHI_HOST,
      solve: ["ssh USER@203.0.113.20"],
    },
    {
      short: "chown",
      text: "Change the owner and group of /srv/share so it is owned by root and the staff group.",
      hint: "chown can set both at once: sudo chown root:staff /srv/share. The staff group already exists.",
      explain: "chown user:group path sets ownership. Directories do not automatically change the files inside unless you also pass -R, which this task does not require.",
      check: (c) => F(c, "/srv/share")?.owner === "root" && F(c, "/srv/share")?.group === "staff",
      solve: ["sudo chown root:staff /srv/share"],
    },
    {
      short: "SGID",
      text: "Set /srv/share to mode 2775 so staff can work in it and new files inherit the staff group.",
      hint: "chmod accepts an absolute mode such as 2775, or you can set 775 and then add the setgid bit with chmod g+s /srv/share. Use sudo.",
      explain: "2775 means rwxrwsr-x: the group can write, and the setgid bit (2 in the high digit, or g+s) makes new files inherit the directory's group. That is the usual pattern for a shared project folder.",
      check: (c) => F(c, "/srv/share")?.group === "staff" && modeOf(F(c, "/srv/share")) === 0o2775,
      solve: ["sudo chmod 2775 /srv/share"],
    },
    {
      short: "Sticky",
      text: "Set the sticky bit on /srv/share/drop, leaving it writable (mode 1777 is fine).",
      hint: "chmod 1777 /srv/share/drop or chmod +t /srv/share/drop, with sudo. The sticky bit shows as a t in the other-execute position, as on /tmp.",
      explain: "The sticky bit on a writable directory means users can only delete their own files, even if the directory is world-writable. It is what makes /tmp safe to share.",
      check: (c) => (modeOf(F(c, "/srv/share/drop")) & 0o1000) !== 0 && (modeOf(F(c, "/srv/share/drop")) & 0o022) !== 0,
      solve: ["sudo chmod 1777 /srv/share/drop"],
    },
    {
      short: "SUID",
      text: "Make /usr/local/bin/idcheck setuid root so it runs with the owner's privileges.",
      hint: "sudo chmod u+s /usr/local/bin/idcheck or sudo chmod 4755 /usr/local/bin/idcheck. ls -l will then show an s in the owner-execute place.",
      explain: "The setuid bit (4 in the high digit, or u+s) makes a program run as its owner, often root. That is why /usr/bin/passwd can update /etc/shadow. Only do this for programs that are written to be safe that way.",
      check: (c) => F(c, "/usr/local/bin/idcheck")?.owner === "root" && (modeOf(F(c, "/usr/local/bin/idcheck")) & 0o4000) !== 0,
      solve: ["sudo chmod u+s /usr/local/bin/idcheck"],
    },
    {
      short: "lsattr",
      text: "Show the file attributes of /srv/share/policy.txt.",
      hint: "lsattr lists chattr flags. Look for an i, which means immutable.",
      explain: "lsattr shows extra flags that live outside the usual rwx bits. The immutable flag (i) blocks changes, including chmod and delete, until it is cleared.",
      check: (c) => c.ok && c.verb === "lsattr" && cmd(c, /lsattr\s+\/srv\/share\/policy\.txt/),
      solve: ["lsattr /srv/share/policy.txt"],
    },
    {
      short: "chattr",
      text: "Clear the immutable flag on /srv/share/policy.txt so the file can be changed again.",
      hint: "sudo chattr -i /srv/share/policy.txt. A later lsattr should no longer show the i flag.",
      explain: "chattr -i removes the immutable flag; chattr +i sets it. This is a way to protect a file even from accidental root edits.",
      check: (c) => !((F(c, "/srv/share/policy.txt")?.attrs ?? "").includes("i")),
      solve: ["sudo chattr -i /srv/share/policy.txt"],
    },
    {
      short: "getfacl",
      text: "Display the ACL on /srv/share/ledger.",
      hint: "getfacl /srv/share/ledger shows user, group, and any named ACL entries.",
      explain: "getfacl prints the access control list. A + at the end of an ls -l mode string also hints that an ACL is present.",
      check: (c) => c.ok && c.verb === "getfacl" && cmd(c, /getfacl\s+\/srv\/share\/ledger/),
      solve: ["getfacl /srv/share/ledger"],
    },
    {
      short: "Applied",
      text: "Keep root as the owner of /srv/share/ledger, set its mode to 640, and grant user morgan read access with an ACL (do not change the owner).",
      hint: "sudo chmod 640 /srv/share/ledger and sudo setfacl -m u:morgan:r /srv/share/ledger. getfacl should then show user:morgan:r. You can set the group with chown if you want, but do not change the owner away from root.",
      explain: "Standard mode 640 is owner read/write, group read, no world access. An ACL named-user entry grants one extra account access without making them the owner. This mix of ownership, mode, and ACL is a common identity-and-access pattern.",
      check: (c) => {
        const n = F(c, "/srv/share/ledger");
        if (!n || n.owner !== "root") return false;
        if ((n.mode & 0o777) !== 0o640) return false;
        return (n.acl ?? []).some((e) => e.startsWith("user:morgan:") && e.includes("r"));
      },
      solve: ["sudo chmod 640 /srv/share/ledger", "sudo setfacl -m u:morgan:r /srv/share/ledger"],
    },
  ],
};

function plantLab4(w: World): void {
  const st = chi(w);
  const me = w.user;
  ensureDir(st, "/var/log/inbox", 0o755, me, me);
  ensureDir(st, "/var/log/inbox/archive", 0o755, me, me);
  ensureDir(st, "/var/log/inbox/jobs", 0o755, me, me);
  ensureDir(st, "/var/log/inbox/tmp", 0o755, me, me);
  ensureDir(st, "/var/log/inbox/deep/nested", 0o755, me, me);
  putFile(st, "/var/log/inbox/.hidden-note", "ignore me (sim)\n", 0o644, me, me);
  putFile(st, "/var/log/inbox/archive/old.txt", "old run (sim)\n", 0o644, me, me);
  putFile(st, "/var/log/inbox/tmp/junk.dat", "scratch (sim)\n", 0o644, me, me);
  putFile(st, "/var/log/inbox/deep/nested/findme.txt", "Quarterly inventory is complete. (sim)\n", 0o644, me, me);
  const lines = [
    "run 441 start (sim)",
    "checking disks",
    "mounted /var",
    "sync ok",
    "WARNING: queue depth high",
    "worker 1 idle",
    "worker 2 busy",
    "flush buffers",
    "ERROR: disk full",
    "retry scheduled",
    "worker 1 idle",
    "queue draining",
    "still waiting",
    "partial write",
    "retry 2",
    "space freed",
    "queue normal",
    "worker 2 idle",
    "run 441 almost done",
    "run 441 end (sim)",
  ];
  putFile(st, "/var/log/inbox/jobs/run-441.log", lines.join("\n") + "\n", 0o644, me, me);
  putFile(st, "/var/log/inbox/jobs/run-440.log", "run 440 clean (sim)\n", 0o644, me, me);
}

const lab4: CourseLab = {
  id: 4,
  title: "File Management",
  section: "Lab 4 of 14",
  scenario: "Overnight jobs left a mess under /var/log/inbox on Chicago (203.0.113.20). Find the error report, measure it, and file a clean copy in your home directory.",
  ready: true,
  chips: ["ssh", "ls", "mkdir", "find", "grep", "head", "tail", "wc", "cp", "mv", "rm"],
  plant: plantLab4,
  tasks: [
    {
      short: "Sign in",
      text: "Log into the Chicago lab host at 203.0.113.20.",
      hint: "ssh username@203.0.113.20",
      explain: "The files live on Chicago, so open a session there first.",
      check: (c) => c.prevHost === null && c.host === CHI_HOST,
      solve: ["ssh USER@203.0.113.20"],
    },
    {
      short: "ls",
      text: "List /var/log/inbox, including hidden names.",
      hint: "ls -a /var/log/inbox (add -l if you want the long format).",
      explain: "ls -a shows every name, including those that start with a dot. That is how you notice files that a plain ls would hide.",
      check: (c) => c.ok && c.verb === "ls" && !!c.meta.all && listed(c).some((p) => p === "/var/log/inbox" || p.endsWith("/inbox")),
      solve: ["ls -a /var/log/inbox"],
    },
    {
      short: "mkdir",
      text: "Create a directory named inbox-out in your home folder.",
      hint: "mkdir ~/inbox-out or, from your home folder, mkdir inbox-out.",
      explain: "mkdir creates the destination you will copy finished work into, so the original inbox can stay as-is until you clean it.",
      check: (c) => F(c, homeOf(c.w.user) + "/inbox-out")?.type === "dir",
      solve: ["mkdir inbox-out"],
    },
    {
      short: "find",
      text: "Find the file named findme.txt under /var/log/inbox.",
      hint: "find /var/log/inbox -name findme.txt searches by name, including in subfolders.",
      explain: "find walks a tree. -name matches the filename (use quotes if the pattern has a wildcard). You can also filter with -type f, -user, or -size.",
      check: (c) => c.ok && c.verb === "find" && cmd(c, /find\s+\/var\/log\/inbox\b/) && /findme\.txt/.test(c.cmds.join(" ")),
      solve: ["find /var/log/inbox -name findme.txt"],
    },
    {
      short: "grep",
      text: "Search under /var/log/inbox for lines that contain ERROR.",
      hint: "grep -R ERROR /var/log/inbox or grep ERROR /var/log/inbox/jobs/run-441.log. -n adds line numbers; -R (or -r) walks directories.",
      explain: "grep prints lines that match a pattern. When you point it at a directory, add -R so it walks the tree. That is how you locate an error in a pile of logs.",
      check: (c) => c.ok && (c.verb === "grep" || cmd(c, /\|?\s*grep\b/)) && /ERROR/.test(c.cmds.join(" ")),
      solve: ["grep -R ERROR /var/log/inbox"],
    },
    {
      short: "head",
      text: "Show the first 5 lines of /var/log/inbox/jobs/run-441.log.",
      hint: "head -n 5 /var/log/inbox/jobs/run-441.log (head -5 is the older form).",
      explain: "head prints the start of a file. -n sets the line count. It is a fast way to see how a log begins without opening the whole file.",
      check: (c) => c.ok && c.verb === "head" && cmd(c, /head\s+(-n\s*5|-5)\s+\/var\/log\/inbox\/jobs\/run-441\.log/),
      solve: ["head -n 5 /var/log/inbox/jobs/run-441.log"],
    },
    {
      short: "tail",
      text: "Show the last 3 lines of /var/log/inbox/jobs/run-441.log.",
      hint: "tail -n 3 /var/log/inbox/jobs/run-441.log (tail -3 also works).",
      explain: "tail prints the end of a file, which is usually where the latest log lines are. tail -f would follow a live file; that is not needed here.",
      check: (c) => c.ok && c.verb === "tail" && cmd(c, /tail\s+(-n\s*3|-3)\s+\/var\/log\/inbox\/jobs\/run-441\.log/),
      solve: ["tail -n 3 /var/log/inbox/jobs/run-441.log"],
    },
    {
      short: "wc",
      text: "Count the lines, words, and bytes in /var/log/inbox/jobs/run-441.log.",
      hint: "wc /var/log/inbox/jobs/run-441.log. -l, -w, and -c select lines, words, or bytes if you only want one column.",
      explain: "wc reports line, word, and byte counts. A bare wc with a filename prints all three, which is what this task asks for.",
      check: (c) => c.ok && c.verb === "wc" && cmd(c, /wc\s+\/var\/log\/inbox\/jobs\/run-441\.log/),
      solve: ["wc /var/log/inbox/jobs/run-441.log"],
    },
    {
      short: "cp",
      text: "Copy findme.txt into ~/inbox-out/.",
      hint: "cp /var/log/inbox/deep/nested/findme.txt ~/inbox-out/",
      explain: "cp places a copy in the destination folder and leaves the original in place. Use the path that find printed.",
      check: (c) => (F(c, homeOf(c.w.user) + "/inbox-out/findme.txt")?.content ?? "") === "Quarterly inventory is complete. (sim)\n",
      solve: ["cp /var/log/inbox/deep/nested/findme.txt inbox-out/"],
    },
    {
      short: "mv / rm",
      text: "Rename ~/inbox-out/findme.txt to ~/inbox-out/report.txt, then delete /var/log/inbox/tmp/junk.dat.",
      hint: "mv ~/inbox-out/findme.txt ~/inbox-out/report.txt and rm /var/log/inbox/tmp/junk.dat. mv is also how you move a file between folders.",
      explain: "mv renames a file when the destination is a new name in the same folder, and it moves a file when the destination is another directory. rm deletes a file; it does not go to a trash can, so double-check the path.",
      check: (c) => (F(c, homeOf(c.w.user) + "/inbox-out/report.txt")?.content ?? "") === "Quarterly inventory is complete. (sim)\n" && !F(c, "/var/log/inbox/tmp/junk.dat"),
      solve: ["mv inbox-out/findme.txt inbox-out/report.txt", "rm /var/log/inbox/tmp/junk.dat"],
    },
  ],
};

function plantLab5(w: World): void {
  const st = chi(w);
  const me = w.user;
  ensureDir(st, "/opt/appdata/data", 0o755, me, me);
  putFile(st, "/opt/appdata/config.yml", "app: inventory\nmode: prod\n", 0o644, me, me);
  putFile(st, "/opt/appdata/data/records.txt", "id,item,qty\n1,bolt,40\n2,nut,80\n", 0o644, me, me);
  putFile(st, "/tmp/scratch.txt", "scratch data (sim)\n", 0o644, me, me);
  const archive = "GRIDTAR\n" + JSON.stringify({
    files: [{ path: "note.txt", mode: 0o644, owner: me, content: "Restored from the test archive. (sim)\n" }],
  });
  ensureDir(st, "/opt/restore", 0o755, me, me);
  putFile(st, "/opt/restore/hold.tgz", archive, 0o644, me, me);
  ensureDir(st, homeOf(me) + "/awkward", 0o755, me, me);
  putFile(st, homeOf(me) + "/awkward/-draft", "The leading dash was the problem. (sim)\n", 0o644, me, me);
  putFile(st, homeOf(me) + "/secret.notes", "keep this private (sim)\n", 0o644, me, me);
}

const lab5: CourseLab = {
  id: 5,
  title: "Text Files and Backup",
  section: "Lab 5 of 14",
  scenario: "A change window is coming for /opt/appdata on Chicago (203.0.113.20). Write a small backup script, pack and restore archives, fix a stubborn filename, and lock down a secret file.",
  ready: true,
  chips: ["ssh", "nano", "echo", "chmod", "bash", "tar", "gzip", "cat", "umask"],
  plant: plantLab5,
  tasks: [
    {
      short: "Sign in",
      text: "Log into the Chicago lab host at 203.0.113.20.",
      hint: "ssh username@203.0.113.20",
      explain: "The files you will back up live on Chicago, so sign in there first.",
      check: (c) => c.prevHost === null && c.host === CHI_HOST,
      solve: ["ssh USER@203.0.113.20"],
    },
    {
      short: "Script",
      text: "In your home directory, create a script named backup.sh that copies /opt/appdata/config.yml to /opt/appdata/config.yml.bak.",
      hint: "You can open nano backup.sh or vim backup.sh and type the commands, or write it with echo and redirection. A typical script is a shebang line plus: cp /opt/appdata/config.yml /opt/appdata/config.yml.bak",
      explain: "A backup script is just a text file of commands. echo '…' > backup.sh and an editor are both fine. The shebang #!/bin/bash tells the system which interpreter to use when the file is executed.",
      check: (c) => {
        const body = F(c, homeOf(c.w.user) + "/backup.sh")?.content ?? "";
        return /cp/.test(body) && /\/opt\/appdata\/config\.yml/.test(body) && /config\.yml\.bak/.test(body);
      },
      solve: ["echo '#!/bin/bash' > backup.sh", "echo 'cp /opt/appdata/config.yml /opt/appdata/config.yml.bak' >> backup.sh"],
    },
    {
      short: "Run it",
      text: "Make backup.sh executable and run it so /opt/appdata/config.yml.bak exists.",
      hint: "chmod +x backup.sh and ./backup.sh. bash backup.sh also runs it without the execute bit.",
      explain: "chmod +x sets the execute bit so you can run ./backup.sh. bash backup.sh runs the file through Bash even if that bit is off. After a successful run, the .bak copy should match the original.",
      check: (c) => (F(c, "/opt/appdata/config.yml.bak")?.content ?? "") === (F(c, "/opt/appdata/config.yml")?.content ?? "missing"),
      solve: ["chmod +x backup.sh", "bash backup.sh"],
    },
    {
      short: "tar.gz",
      text: "Create a gzip-compressed tar archive of /opt/appdata at /tmp/appdata.tar.gz.",
      hint: "tar -czf /tmp/appdata.tar.gz /opt/appdata. -c create, -z gzip, -f the archive name (put f last, right before the filename).",
      explain: "tar collects files into one archive. -z filters it through gzip (a .tar.gz or .tgz). -j would use bzip2 (.tar.bz2) and -J would use xz (.tar.xz).",
      check: (c) => !!F(c, "/tmp/appdata.tar.gz") && /c/.test(c.meta.tarc ?? "") && /z/.test(c.meta.tarc ?? ""),
      solve: ["tar -czf /tmp/appdata.tar.gz /opt/appdata"],
    },
    {
      short: "gzip / xz",
      text: "Compress /tmp/scratch.txt with gzip, bzip2, or xz, leaving a compressed file in /tmp.",
      hint: "gzip /tmp/scratch.txt creates /tmp/scratch.txt.gz and removes the original. bzip2 makes .bz2; xz makes .xz. Add -k if you want to keep the original.",
      explain: "gzip, bzip2, and xz compress a single file. gzip is the most common; xz usually shrinks more and is slower; bzip2 sits in between. To pack a whole directory, prefer tar with -z, -j, or -J.",
      check: (c) => !!(F(c, "/tmp/scratch.txt.gz") || F(c, "/tmp/scratch.txt.bz2") || F(c, "/tmp/scratch.txt.xz")),
      solve: ["gzip /tmp/scratch.txt"],
    },
    {
      short: "Restore",
      text: "Extract /opt/restore/hold.tgz into /tmp/restored so the file note.txt appears there.",
      hint: "mkdir -p /tmp/restored and tar -xzf /opt/restore/hold.tgz -C /tmp/restored. -t lists an archive without extracting; -x extracts; -C picks the destination folder.",
      explain: "tar -x extracts. -z matches a gzip archive, and -C sets the directory to extract into. Listing first with -t is a good habit so you know what will be written.",
      check: (c) => (F(c, "/tmp/restored/note.txt")?.content ?? "") === "Restored from the test archive. (sim)\n",
      solve: ["mkdir -p /tmp/restored", "tar -xzf /opt/restore/hold.tgz -C /tmp/restored"],
    },
    {
      short: "Troubleshoot",
      text: "A file in ~/awkward is named -draft. Display its contents.",
      hint: "A name that starts with a dash looks like an option. Use cat ./-draft or cat -- -draft, from that folder or with a full path that includes ./ before the name.",
      explain: "Commands treat words that start with - as options. ./ hides the dash from option parsing, and -- tells the command that options are finished and names follow. Spaces in names have a similar fix: wrap the name in quotes.",
      check: (c) => c.ok && c.verb === "cat" && (
        cmd(c, /cat\s+--\s+-draft\b/)
        || cmd(c, /cat\s+\.\/-draft\b/)
        || cmd(c, /cat\s+(\.[\w./]*\/)?awkward\/-draft\b/)
        || cmd(c, /cat\s+--\s+(\.[\w./]*\/)?awkward\/-draft\b/)
        || cmd(c, /cat\s+\/home\/\S+\/awkward\/-draft\b/)
      ),
      solve: ["cat ./awkward/-draft"],
    },
    {
      short: "Secure",
      text: "secret.notes in your home folder is world-readable. Set its mode to 600, then set your umask to 077 so new files default to private.",
      hint: "chmod 600 ~/secret.notes and umask 077. 600 is owner read/write only. umask 077 turns a default 666 file into 600 and a default 777 directory into 700.",
      explain: "chmod 600 removes group and world access, which is the usual mode for a private file. umask subtracts bits from the default mode for new files, so a 077 umask keeps them private unless you chmod them later.",
      check: (c) => (modeOf(F(c, homeOf(c.w.user) + "/secret.notes")) & 0o777) === 0o600 && c.w.umask === 0o077,
      solve: ["chmod 600 secret.notes", "umask 077"],
    },
  ],
};

const upcoming = (id: number, title: string, scenario: string): CourseLab => ({
  id,
  title,
  section: `Lab ${id} of 14`,
  scenario,
  ready: false,
  chips: [],
  tasks: [],
});

export const COURSE_LABS: CourseLab[] = [
  lab1,
  lab2,
  lab3,
  lab4,
  lab5,
  upcoming(6, "Software", "Install and query packages with dnf/rpm and apt/dpkg, and work with repositories. Coming in the next update."),
  upcoming(7, "Storage", "Partition and format disks, mount filesystems, persist them in /etc/fstab, and use LVM. Coming in the next update."),
  upcoming(8, "Kernel and Processes", "Inspect and control processes, priorities, and job control, and read basic CPU and memory info. Coming in the next update."),
  upcoming(9, "Services", "Manage systemd services, timers, cron, and boot targets, and deploy a simple service. Coming in the next update."),
  upcoming(10, "Networking", "Configure addressing and host names, use SSH and file copy tools, and work with a firewall and packet capture. Coming in the next update."),
  upcoming(11, "Security", "Harden sshd and service posture, work with OpenSSL certificates, and manage SELinux. Coming in the next update."),
  upcoming(12, "Installing Linux", "Protect GRUB2, choose systemd boot targets, and walk through install and partitioning choices. Coming in the next update."),
  upcoming(13, "Scripting and Git", "Write Bash scripts, use Git locally, and tie a small script to an application. Coming in the next update."),
  upcoming(14, "Containers and Ansible", "Run containers with docker or podman, and automate a host with Ansible. Coming in the next update."),
];

export function labById(id: number): CourseLab | undefined {
  return COURSE_LABS.find((l) => l.id === id);
}

export function fillSolve(cmd: string, user: string): string {
  return cmd.replaceAll("USER", user);
}
