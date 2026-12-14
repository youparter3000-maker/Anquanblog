import fs from "node:fs";
import path from "node:path";
import { assessProductionUnblock } from "../src/lib/indexing-policy.mjs";

const report = assessProductionUnblock();
const out = process.env.EVIDENCE_DIR || path.join("artifacts", "evidence");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "production-unblock.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(report.indexable ? 0 : 2);
