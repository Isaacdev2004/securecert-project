import fs from "fs";
import { execSync } from "child_process";

execSync("git checkout HEAD -- src/lib/ledger/seed.ts", { stdio: "inherit" });
const p = "src/lib/ledger/seed.ts";
let s = fs.readFileSync(p, "utf8");
s = s.replace(
  /issuedAt: "([^"]+)",/g,
  'issuedAt: "$1",\n    expiresAt: null,\n    renewalReminderEnabled: false,\n    lastReminderAt: null,',
);
fs.writeFileSync(p, s);
console.log("patched", (s.match(/expiresAt: null/g) || []).length);
