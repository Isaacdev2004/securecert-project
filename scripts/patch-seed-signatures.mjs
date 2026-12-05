import { readFileSync, writeFileSync } from "fs";

const p = "src/lib/ledger/seed.ts";
let s = readFileSync(p, "utf8");
s = s.replace(
  /merkleRoot: "[^"]+",\n    issuedAt:/g,
  (m) =>
    m.replace(
      ",\n    issuedAt:",
      ",\n    signature: null,\n    signingKeyId: null,\n    signingAlg: null,\n    issuedAt:",
    ),
);
writeFileSync(p, s);
console.log("patched", (s.match(/signature: null/g) || []).length);
