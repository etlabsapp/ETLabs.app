import { execute, homeOf, isValidLabUser, makeWorld, promptFor } from "./lab";

export const GRID_HOST = "Grid";
export const GRID_IP = "203.0.113.60";
export const GRID_CLIENT_IP = "203.0.113.70";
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
  zone?: 1 | 2;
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
  {
    id: "storm",
    place: "The Storm",
    district: "Sector 9",
    zone: 2,
    topic: "ps, grep, and kill",
    path: "/grid/storm",
    goal: "A rogue process is tearing through this sector. Identify it, stop it, then look for what it drops.",
    hints: [
      "The trouble is a process running in this sector, not a file waiting in the open.",
      "ps and grep will find it. kill (or pkill) stops it. Then look around again.",
    ],
    explain: "ps lists processes; ps aux (or ps -ef) shows every process and its full command. Pipe that into grep to find one name in the list. The first column after the user is the PID, a number. kill PID sends SIGTERM and stops it; pkill name and killall name do the same by name. In this district the process was holding a token, and it only appears after the process is gone.",
    key: "FLX-KILL-R3VN",
    chips: ["ps aux", "grep", "pkill", "ls"],
    solve: ["ps aux | grep ion-storm", "kill 2214", "pkill ion-storm", "killall ion-storm", "cat afterimage"],
  },
  {
    id: "signal-tower",
    place: "Signal Tower",
    district: "Sector 10",
    zone: 2,
    topic: "systemctl and journalctl",
    path: "/grid/signal-tower",
    goal: "The beacon in this tower is dark. Bring the service up, then read the journal it writes — the district key is in those logs, not in a file.",
    hints: [
      "This sector is about a service unit, not a regular file in the folder.",
      "systemctl can show status and start a unit. journalctl reads its log. Starting it needs sudo.",
    ],
    explain: "systemctl status name shows whether a unit is active. sudo systemctl start name starts it (sudo is required because it changes system state). journalctl -u name reads that unit's journal. The log is empty until the service has actually started.",
    key: "FLX-JRNL-T8KQ",
    chips: ["systemctl", "journalctl", "ls"],
    solve: ["systemctl status beacon", "sudo systemctl start beacon", "journalctl -u beacon"],
  },
  {
    id: "reef",
    place: "The Reef",
    district: "Sector 11",
    zone: 2,
    topic: "ip addr, ss, and a listening port",
    path: "/grid/reef",
    goal: "Something in this reef is listening. Find the unusual port, then talk to it. The key is in the reply, not in a file on disk.",
    hints: [
      "Look at this host's addresses and at which sockets are listening.",
      "ip addr shows addresses. ss lists sockets. nc can connect to a port.",
    ],
    explain: "ip addr (or ip a) shows this host's addresses. ss -tulpn (TCP/UDP, listening, numeric ports, process names) is how you see what is listening and on which port. nc host port (or nc -vz host port) opens a connection. Here an extra listener on 40113 answers with the key.",
    key: "FLX-PORT-H5YM",
    chips: ["ip addr", "ss", "nc"],
    solve: ["ip addr", "ss -tulpn", "nc 127.0.0.1 40113", "nc 203.0.113.60 40113", "nc -vz 127.0.0.1 40113"],
  },
  {
    id: "vein",
    place: "The Privileged Vein",
    district: "Sector 12",
    zone: 2,
    topic: "SUID and find -perm",
    path: "/grid/vein",
    goal: "A privileged binary is hidden in this vein. It isn't the usual passwd helper. Find the one with the setuid bit, then read it.",
    hints: [
      "The token is in a special-permission file somewhere under this sector, not in the obvious folder listing.",
      "find can match permissions. -perm -4000 means the setuid bit is on.",
    ],
    explain: "The setuid bit (4000) makes a program run as its owner, often root. ls -l shows it as s in the owner's execute place, like -rwsr-x-r-x. find /path -perm -4000 -type f lists every file with that bit. /usr/bin/passwd is a normal SUID helper; the district key is in the unusual one you find under this vein.",
    key: "FLX-SUID-D4WP",
    chips: ["ls -l", "find", "cat"],
    solve: ["find /grid/vein -perm -4000", "find /grid/vein -type f -perm -4000", "find / -perm -4000 -type f", "cat /grid/vein/bin/.keeper"],
  },
  {
    id: "cargo",
    place: "Cargo Hold",
    district: "Sector 13",
    zone: 2,
    topic: "tar extract, then read a file",
    path: "/grid/cargo",
    goal: "A packed archive sits in this hold. Unpack it, then read what was inside — the key is a couple of folders down.",
    hints: [
      "The token is not in the archive file itself; it's packed inside.",
      "tar lists or extracts archives. -x extracts, -z is gzip, -f names the file, -t lists.",
    ],
    explain: "tar is the usual way to pack and unpack folders. -x extracts, -z handles gzip (.tgz / .tar.gz), -f must come right before the archive name, and -t lists without extracting. Paths inside the archive are relative to your current directory unless you pass -C.",
    key: "FLX-TARB-L7CX",
    chips: ["ls", "tar", "cat"],
    solve: ["tar -tzf hold.tgz", "tar -xzf hold.tgz", "tar xzf hold.tgz", "cat crate/inner/note.txt"],
  },
  {
    id: "shelf",
    place: "The Mounted Shelf",
    district: "Sector 14",
    zone: 2,
    topic: "lsblk, df, and mount",
    path: "/grid/shelf",
    goal: "The key is on a disk that isn't mounted yet. Find the unused volume, mount it on the empty shelf under /mnt, then read what appears.",
    hints: [
      "This sector is about a block device and a mount point, not a file already in this folder.",
      "lsblk and df show disks and mounts. mount attaches a device to a folder, and it needs sudo.",
    ],
    explain: "lsblk lists disks, partitions and their mount points. df -h shows mounted filesystems and space. An unused partition has no mount point yet. sudo mount /dev/device /mnt/folder attaches it; the folder must already exist. After a mount, ls that folder to see the files that came with the volume.",
    key: "FLX-MNTS-J2QF",
    chips: ["lsblk", "df -h", "mount", "ls"],
    solve: ["lsblk", "df -h", "sudo mount /dev/sdd1 /mnt/shelf", "cat /mnt/shelf/token"],
  },
  {
    id: "clockworks",
    place: "The Clockworks",
    district: "Sector 15",
    zone: 2,
    topic: "cron jobs",
    path: "/grid/clockworks",
    goal: "A scheduled job has already run in this clockwork. Find the job, see where it writes, and read that output.",
    hints: [
      "Look at the system crontab directories, not only this folder.",
      "Jobs live under /etc/cron.d (or crontab -l). The file they write to is the thing to open.",
    ],
    explain: "cron runs commands on a schedule. User jobs show up in crontab -l; system jobs often live as files in /etc/cron.d. Each line is minute, hour, day, month, weekday, then the user and the command. The command here appends to a log; that log already holds the key from a previous run.",
    key: "FLX-CRON-V6HB",
    chips: ["ls", "cat", "crontab"],
    solve: ["ls /etc/cron.d", "cat /etc/cron.d/pulse-job", "cat /var/grid/pulse/last.log"],
  },
  {
    id: "cipher-well",
    place: "The Cipher Well",
    district: "Sector 16",
    zone: 2,
    topic: "grep, sed, and base64",
    path: "/grid/cipher-well",
    goal: "A drop file in this well has one encoded field. Pull that field out, then decode it. The key is not in plain text.",
    hints: [
      "The token is encoded inside a drop file here, not written in plain words.",
      "grep can isolate the line. sed can peel a prefix. base64 -d decodes it.",
    ],
    explain: "base64 is a text encoding, not encryption — it just hides bytes as letters. grep isolates the line you want, sed 's/pattern//' peels a prefix, and a pipe sends that text into base64 -d (or base64 --decode). You can also put the encoded file on base64's command line.",
    key: "FLX-CIPH-P9ZA",
    chips: ["ls", "grep", "sed", "base64"],
    solve: ["grep payload drop.txt | sed 's/^payload: //' | base64 -d", "grep payload drop.txt | sed 's/payload: //' | base64 --decode"],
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

function plantGrid(st: { fs: Record<string, any>; procs: any[]; services: Record<string, any>; kv: Record<string, string>; nextPid: number }, user: string) {
  const fs = st.fs;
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

  /* Zone 2 */
  putDir(fs, "/grid/vein/bin", 0o755, "root");
  putDir(fs, "/grid/vein/bin/.hidden", 0o755, "root");
  putFile(fs, "/grid/vein/bin/.keeper", "setuid token\nFLX-SUID-D4WP\n", 0o4755, "root");
  putFile(fs, "/grid/vein/notes.txt", "Only a privileged tool can carry the token.\n", 0o644, user);

  const cargo = {
    files: [
      { path: "crate/readme.txt", mode: 0o644, owner: user, content: "Packed cargo. Look one level deeper.\n" },
      { path: "crate/inner/note.txt", mode: 0o644, owner: user, content: "The packed token:\nFLX-TARB-L7CX\n" },
    ],
  };
  putFile(fs, "/grid/cargo/hold.tgz", "GRIDTAR\n" + JSON.stringify(cargo), 0o644, user);
  putFile(fs, "/grid/cargo/packers-log.txt", "hold.tgz came in on the last haul.\n", 0o644, user);

  putDir(fs, "/mnt", 0o755, "root");
  putDir(fs, "/mnt/shelf", 0o755, "root");
  putFile(fs, "/grid/shelf/notice.txt", "The shelf under /mnt is empty until a volume is attached.\n", 0o644, user);

  putDir(fs, "/etc/cron.d", 0o755, "root");
  putDir(fs, "/var/grid", 0o755, "root");
  putDir(fs, "/var/grid/pulse", 0o755, "root");
  putFile(fs, "/etc/cron.d/pulse-job", "*/5 * * * * root /usr/local/bin/pulse-write.sh >> /var/grid/pulse/last.log\n", 0o644, "root");
  putFile(fs, "/var/grid/pulse/last.log", "pulse run 04:10\ntoken=FLX-CRON-V6HB\n", 0o644, "root");
  putFile(fs, "/grid/clockworks/idle.txt", "The clocks here are quiet. The jobs live with the system scheduler.\n", 0o644, user);

  putFile(fs, "/grid/cipher-well/drop.txt", "noise=ack\nretry=1\npayload: RkxYLUNJUEgtUDlaQQo=\nnoise=hold\n", 0o644, user);
  putFile(fs, "/grid/cipher-well/readme.txt", "One field is encoded. The rest is noise.\n", 0o644, user);

  putFile(fs, "/grid/storm/warning.txt", "An ion storm is in progress. It will not drop the token until it is stopped.\n", 0o644, user);
  putFile(fs, "/grid/signal-tower/plaque.txt", "The beacon unit is called beacon. It is dark.\n", 0o644, user);
  putFile(fs, "/grid/reef/notice.txt", "Something listens here besides ssh and http.\n", 0o644, user);

  st.kv.grid_peer = "203.0.113.70";
  st.kv.grid_port = "40113";
  st.kv.grid_banner = "relay-banner FLX-PORT-H5YM";
  st.kv.grid_disk = "/dev/sdd1";
  st.kv.grid_mnt_name = "token";
  st.kv.grid_mnt_body = "shelf token\nFLX-MNTS-J2QF\n";
  st.kv.storm_armed = "1";
  st.kv.jlog_beacon = "Nov 18 10:14:01 grid systemd[1]: Starting Grid beacon transmitter...\nNov 18 10:14:02 grid systemd[1]: Started Grid beacon transmitter.\nNov 18 10:14:03 grid beacon[2240]: cipher ready: FLX-JRNL-T8KQ";

  st.services.beacon = { desc: "Grid beacon transmitter", active: false, enabled: false, masked: false, pid: 0, bin: "/usr/local/sbin/beacon", since: "08:02:11" };
  st.procs.push({ pid: 2214, ppid: 1, user, name: "ion-storm", cmd: "/usr/local/bin/ion-storm --sector storm", cpu: 81.4, mem: 2.2, tty: "?", stat: "R", start: "10:02", time: "12:08", ni: 0 });
  st.nextPid = Math.max(st.nextPid, 2300);

  void home;
  void stack;
}

export function makeGridWorld(user: string) {
  const name = isValidLabUser(user) ? user : "student";
  const w = makeWorld(name);
  const st = structuredClone(w.servers.Chicago);
  st.kv.ip = GRID_IP;
  st.kv.hn = "grid";
  plantGrid(st, name);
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
  if (w.host === GRID_HOST || w.servers[GRID_HOST]) {
    const st = w.servers[GRID_HOST];
    if (st && st.kv.storm_armed === "1" && !st.procs.some((pr: { name: string }) => pr.name === "ion-storm")) {
      st.fs["/grid/storm/afterimage"] = { type: "file", content: "The storm settles.\nFLX-KILL-R3VN\n", mode: 0o644, owner: w.user, group: w.user, attrs: "", mtime: "Nov 18 10:14" };
      st.kv.storm_armed = "0";
      res.lines.push({ text: "The ion storm stops. Something landed in /grid/storm.", kind: "sys" });
    }
    if (w.host === GRID_HOST) {
      for (const line of res.lines) {
        if (line.text.includes("10.0.0.12")) line.text = line.text.split("10.0.0.12").join("203.0.113.70");
      }
    }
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
