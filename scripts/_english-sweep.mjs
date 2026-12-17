import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";

const ROOT = process.cwd();
const BACKUP = process.env.SWEEP_BACKUP || "C:/Users/mahen/AppData/Local/Temp/opencode/hinglish-backup";
const PROTECTED = new Set([
  "app/globals.css",
  "components/os/leads/LeadBoard.tsx",
  "components/os/owner/OwnerShell.tsx",
  "components/os/staff/StaffBoard.tsx",
  "lib/os/lead-schema.ts",
  "lib/os/pdf.tsx",
]);

// Longest phrases first. Hinglish -> English.
const MAP = [
  ["Order place nahi hua", "Order could not be placed"],
  ["order place nahi hua", "order could not be placed"],
  ["load nahi hue", "failed to load"],
  ["load nahi hua", "failed to load"],
  ["load nahi hui", "failed to load"],
  ["save nahi hua", "could not be saved"],
  ["save nahi hui", "could not be saved"],
  ["update nahi hua", "could not be updated"],
  ["update nahi hui", "could not be updated"],
  ["delete nahi hua", "could not be deleted"],
  ["submit nahi hua", "could not be submitted"],
  ["cancel nahi hua", "could not be cancelled"],
  ["confirm nahi hua", "could not be confirmed"],
  ["generate nahi hui", "could not be generated"],
  ["send nahi hua", "could not be sent"],
  ["mil nahi raha", "is not available"],
  ["nahi mila", "not found"],
  ["nahi mili", "not found"],
  ["available nahi hai", "is not available"],
  ["possible nahi hai", "is not possible"],
  ["allowed nahi hai", "is not allowed"],
  ["zaroori hai", "is required"],
  ["zaruri hai", "is required"],
  ["khali hai", "is empty"],
  ["galat hai", "is incorrect"],
  ["sahi nahi hai", "is invalid"],
  ["bahut zyada", "too many"],
  ["thoda wait karo", "please wait"],
  ["wait karo", "please wait"],
  ["dobara try karo", "please try again"],
  ["try karo", "try again"],
  ["phir se koshish", "try again"],
  ["phir se", "again"],
  ["dobara", "again"],
  ["wapas", "back"],
  ["ke baad", "after"],
  ["ke andar", "within"],
  ["ke liye", "for"],
  ["ki zaroorat", "is required"],
  ["ho gaya", "is done"],
  ["ho gayi", "is done"],
  ["ho chuka hai", "has already been done"],
  ["ho chuki hai", "has already been done"],
  ["nahi ho sakta", "cannot be done"],
  ["nahi ho sakti", "cannot be done"],
  ["nahi kar sakta", "cannot"],
  ["nahi kar sakte", "cannot"],
  ["nahi kar sakti", "cannot"],
  ["nahi ja sakta", "cannot proceed"],
  ["add karo", "add"],
  ["select karo", "select"],
  ["enter karo", "enter"],
  ["upload karo", "upload"],
  ["check karo", "check"],
  ["delete karo", "delete"],
  ["save karo", "save"],
  ["band karo", "close"],
  ["hatao", "remove"],
  ["hata do", "remove"],
  ["daalo", "add"],
  ["likho", "enter"],
  ["batao", "tell us"],
  ["kholo", "open"],
  ["lagao", "apply"],
  ["rakho", "keep"],
  ["bhejo", "send"],
  ["karein", "do"],
  ["karo", "do"],
  ["karna", "do"],
  ["karke", "and"],
  ["karne", "to"],
  ["chahiye", "is required"],
  ["chahiya", "is required"],
  ["sakta hai", "can"],
  ["sakte hain", "can"],
  ["sakti hai", "can"],
  ["jaata hai", "is"],
  ["jata hai", "is"],
  ["gaya", "done"],
  ["gayi", "done"],
  ["diya", "given"],
  ["liya", "taken"],
  ["raha hai", "is"],
  ["rahi hai", "is"],
  ["rahe hain", "are"],
  ["hai", "is"],
  ["hain", "are"],
  ["hua", "done"],
  ["hui", "done"],
  ["hoga", "will be"],
  ["hogi", "will be"],
  ["tha", "was"],
  ["thi", "was"],
  ["the", "were"],
  ["nahi", "not"],
  ["mat ", "do not "],
  ["kuch", "something"],
  ["koi", "any"],
  ["sab ", "all "],
  ["sirf", "only"],
  ["bhi", "also"],
  ["abhi", "now"],
  ["pehle", "first"],
  ["baad", "after"],
  ["warna", "otherwise"],
  ["kyunki", "because"],
  ["mein", "in"],
  ["se ", "from "],
  ["par ", "on "],
  ["ka ", "of "],
  ["ki ", "of "],
  ["ke ", "of "],
  ["yeh", "this"],
  ["ye ", "this "],
  ["wo ", "that "],
  ["jab", "when"],
  ["tab", "then"],
  ["agar", "if"],
  ["sahi", "correct"],
  ["galat", "wrong"],
  ["naya", "new"],
  ["nayi", "new"],
  ["purana", "old"],
  ["bada", "large"],
  ["chhota", "small"],
  ["jaldi", "quickly"],
  ["dhyaan", "attention"],
  ["dhyan", "attention"],
  ["bharo", "fill"],
  ["bhara", "filled"],
  ["dikhega", "will show"],
  ["dikhe", "shows"],
  ["milega", "will get"],
  ["mila", "found"],
  ["padta", "is"],
  ["padti", "is"],
  ["sakte", "can"],
  ["sakta", "can"],
  ["sakti", "can"],
  ["rakha", "kept"],
  ["rakhi", "kept"],
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const MAP_SORTED = [...MAP].sort((a, b) => b[0].length - a[0].length);
const WORD = (p) => new RegExp(`(?<![A-Za-z0-9_])${esc(p)}(?![A-Za-z0-9_])`, "gi");

function translate(segment) {
  let s = segment;
  for (const [from, to] of MAP_SORTED) {
    s = s.replace(WORD(from), to);
  }
  return s;
}

function sweepFile(text) {
  let replaced = 0;
  // Split into lines, keep line endings.
  const lines = text.split(/\r?\n/);
  const out = lines.map((line) => {
    const trimmed = line.trimStart();
    // Comments: full-line // or * or /* ... */
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
      const next = translate(line);
      if (next !== line) replaced++;
      return next;
    }
    let next = line;
    // String literals: '...' "..." `...`
    next = next.replace(/(["'`])((?:\\.|(?!\1).)*)\1/g, (m, quote, inner) => {
      const tr = translate(inner);
      if (tr !== inner) replaced++;
      return quote + tr + quote;
    });
    // JSX text nodes: >text<
    next = next.replace(/>([^<>{}]+)</g, (m, inner) => {
      if (!/[A-Za-z]{3}/.test(inner)) return m;
      const tr = translate(inner);
      if (tr !== inner) replaced++;
      return `>${tr}<`;
    });
    return next;
  });
  return { text: out.join("\n"), replaced };
}

const files = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "components")), ...walk(join(ROOT, "lib"))];
let changed = 0;
let total = 0;
const report = [];
for (const file of files) {
  const rel = relative(ROOT, file).split("\\").join("/");
  if (PROTECTED.has(rel)) continue;
  const text = readFileSync(file, "utf8");
  const { text: next, replaced } = sweepFile(text);
  if (replaced > 0) {
    const backupPath = join(BACKUP, rel);
    mkdirSync(dirname(backupPath), { recursive: true });
    copyFileSync(file, backupPath);
    writeFileSync(file, next);
    changed++;
    total += replaced;
    report.push([rel, replaced]);
  }
}
report.sort((a, b) => b[1] - a[1]);
for (const [rel, n] of report.slice(0, 25)) console.log(`${n}\t${rel}`);
console.log(`FILES_CHANGED: ${changed}  REPLACEMENTS: ${total}  BACKUP: ${BACKUP}`);
