#!/usr/bin/env node
// Suggest how many articles a source note should become.
//
// The decision is editorial, but structure carries real evidence. This
// script reads a source document (Markdown or plain text, Chinese or
// English) and reports what the four tests in SKILL.md Step 2 need:
//
//   - how many sections exist and how large each one is
//   - whether any section is a stub (a heading with no body)
//   - how the sections group into concept families, judged by shared
//     vocabulary in the HEADINGS, not the bodies
//
// It does not decide. It prints a recommendation with the evidence, so the
// agent can accept it or override it with a stated reason.
//
// Design note: an earlier version classified sections against a fixed
// keyword table of C topics. That failed on anything outside the table --
// a pointer article came back as "io" because it called printf. Judging by
// heading vocabulary instead keeps the script agnostic about subject matter.
//
// Usage:
//   node analyze-source.mjs <source.md|source.txt>

import fs from "node:fs";

// A section with a heading and almost nothing under it is unfinished, not
// splittable. The threshold is low: a three-sentence section that answers its
// own heading is complete. Only near-empty sections count.
const STUB_CHARS = 25;

// A concept group must carry at least this share of the material to count as
// a topic worth its own article.
const MIN_TOPIC_SHARE = 0.2;

// How much of the material a second article must be able to stand on before a
// split is worth it. One cluster at 55% and another at 25% is a real split:
// both halves are readable on their own. One cluster at 55% and two at 22%
// that share no vocabulary is a single note with tangents, and the tangents
// belong inside the main article rather than on their own pages.
const MIN_SECOND_ARTICLE_SHARE = 0.35;

function normalize(line) {
  return line.replace(/^#+\s*/, "").replace(/\s+/g, " ").trim();
}

function isHeading(line, mode) {
  if (mode === "markdown") return /^#{1,6}\s+/.test(line);
  // Plain text: "1. xxx", "10. xxx", "二、xxx", "3、xxx".
  return /^\s*(\d{1,2}[.、)]|[一二三四五六七八九十]+[、.])\s*\S/.test(line);
}

// A plain-text heading has two possible shapes:
//
//   "1. Setup"                      -> a label; the body follows on later lines
//   "1.创建SLN的项目，暂时使用console"  -> the line IS the whole section
//
// Treating both as a bare label loses the content of the second shape, which
// is how Chinese study notes are usually written: every line starts with a
// number and carries the full point. That produced sections with zero
// characters and a false "everything is a stub" verdict.
//
// So: strip the numbering marker. If a colon separates a short prefix from the
// rest ("快捷键：F6是编译..."), that prefix is a real label -- keep it as the
// title and let the remainder be the body. Otherwise, if what remains is long,
// the line is its own body and the title is a truncated preview.
const LABEL_MAX = 18;

function splitNumberedLine(line) {
  const m = /^\s*(\d{1,2}[.、)]|[一二三四五六七八九十]+[、.])\s*(\S.*)$/.exec(line);
  if (!m) return null;
  return m[2].trim();
}

// "快捷键：F6是编译" -> { label: "快捷键", rest: "F6是编译" }; null if no short label.
function splitLabel(text) {
  const m = /^([^：:]{1,10})[：:]\s*(\S.*)$/.exec(text);
  if (!m) return null;
  return { label: m[1].trim(), rest: m[2].trim() };
}

function splitSections(text) {
  const lines = text.split(/\r?\n/);
  const mode = lines.some((l) => /^#{1,6}\s+/.test(l)) ? "markdown" : "text";

  const sections = [];
  let current = null;

  for (const line of lines) {
    if (isHeading(line, mode)) {
      if (current) sections.push(current);
      if (mode === "markdown") {
        current = { title: normalize(line), body: [], level: headingLevel(line, mode) };
      } else {
        const rest = splitNumberedLine(line) || normalize(line);
        const labelled = splitLabel(rest);
        if (labelled) {
          current = { title: labelled.label, body: [labelled.rest], level: 0 };
        } else if (rest.length <= LABEL_MAX) {
          current = { title: rest, body: [], level: 0 };
        } else {
          current = { title: rest.slice(0, LABEL_MAX), body: [rest], level: 0 };
        }
      }
    } else if (current) {
      current.body.push(line);
    } else {
      if (!sections.length) sections.push({ title: "(preamble)", body: [], level: 0 });
      sections[0].body.push(line);
    }
  }
  if (current) sections.push(current);

  // A leading H1 with an empty body followed by H2s is the document title,
  // not a section. Counting it as a stub would report a false "unfinished"
  // warning on every well-formed Markdown file.
  if (
    mode === "markdown" &&
    sections.length > 1 &&
    sections[0].level === 1 &&
    sections[0].body.join("").trim().length < STUB_CHARS &&
    sections[1].level === 2
  ) {
    sections.shift();
  }

  return sections.map((s) => {
    const body = s.body.join("\n").trim();
    return { title: s.title, chars: body.length, body };
  });
}

function headingLevel(line, mode) {
  if (mode !== "markdown") return 0;
  const m = /^(#{1,6})\s+/.exec(line);
  return m ? m[1].length : 0;
}

// Decide whether two headings name the same concept.
//
// CJK headings have no word boundaries, so n-gram tokenization produces
// fragments ("什么是", "指针与") that fail to match across headings. A
// longest-common-substring test is more reliable: if two headings share a
// content substring of two or more CJK characters, or a Latin word of four
// or more characters, they are about the same thing. "什么是指针" and
// "指针与数组" share "指针" and group together, which is the intended result.
// Longest common substring between two headings.
//
// Note on the implementation: this must keep two rows, not one. An earlier
// version tried to roll a single `prev` array in place with a saved diagonal,
// which is a different (and wrong) recurrence -- it returned "" for every pair
// of unrelated headings AND for related ones, so concept grouping silently
// collapsed into "every section is its own topic" and the script recommended
// splitting one-topic articles into three. Two rows is O(b) memory anyway.
function longestCommon(a, b) {
  if (!a || !b) return "";
  let best = "";
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j += 1) {
      if (a[i - 1] === b[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > best.length) best = a.slice(i - cur[j], i);
      }
    }
    prev = cur;
  }
  return best;
}

// Words that appear in almost every heading of a technical note and carry no
// topic information.
const STOP_SUBSTRINGS = new Set([
  "的", "和", "与", "是", "什么", "如何", "怎么", "一个", "我们", "可以",
  "the", "and", "with", "for", "what", "how", "your",
]);

function related(a, b) {
  const common = longestCommon(a, b);
  if (!common) return false;
  if (STOP_SUBSTRINGS.has(common)) return false;
  // CJK: two characters is a word. Latin: four characters is a stem.
  if (/[\u4e00-\u9fff]/.test(common)) {
    if (common.length < 2) return false;
  } else if (common.length < 4) {
    return false;
  }

  // A short overlap between long headings is usually one shared word rather
  // than a shared topic. Requiring the overlap to be substantial relative to
  // the shorter heading keeps "什么是指针" and "指针与数组" together (2 of 4,
  // 50%) while refusing to chain two long unrelated headings that happen to
  // share a single word.
  const shorter = Math.min(a.length, b.length);
  return common.length / shorter >= 0.3;
}

// Grouping by heading vocabulary only works when headings are short labels.
// Two shapes defeat it:
//
//   - "1. <a whole sentence>" — the heading IS the content (Chinese notes)
//   - "3.Char 8二进制 字符 取值范围" — a short run of keywords, not a phrase
//
// Both are recognisable from the heading itself, so the test is applied per
// section rather than to the document average. A document that mixes labelled
// sections with sentence sections gets a per-section answer instead of one
// verdict that fits none of them.
const LABEL_WORDS_MAX = 3;

function looksLikeSentence(title) {
  // Long, or ending in punctuation that closes a clause.
  return title.length > 24 || /[，。？！,?!]$/.test(title.trim());
}

function looksLikeKeywordRun(title) {
  // Space-separated tokens where at most one is Latin: "Char 8二进制 字符 取值范围".
  // "C语言中的输入和输出 putchar" is a phrase plus a function name, not a run.
  const tokens = title.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < LABEL_WORDS_MAX) return false;
  const latin = tokens.filter((t) => /^[A-Za-z][A-Za-z0-9_.]*$/.test(t)).length;
  return latin <= 1;
}

function headingText(title) {
  return title.toLowerCase().replace(/[^\u4e00-\u9fff a-z0-9]/g, "");
}

// Split the clusters into articles, but only when the material actually
// divides into halves that each stand alone.
//
// The clusters the script finds are "things that are talked about separately",
// which is a lower bound on the number of articles, not the answer. "解引用" at
// 17% of a pointer note reads as a detail of "什么是指针", not its own article.
//
// So the split is only taken when at least two clusters are each large enough
// to be an article on their own (MIN_SECOND_ARTICLE_SHARE). When they are,
// everything smaller is attached to the lightest article as supporting
// sections. When they are not, the material is one article with tangents.
//
// Returns { articles, split } where `split` is false if the result collapsed
// to a single article.
function planArticles(clusters, tail = []) {
  const total = clusters.reduce((sum, c) => sum + c.chars, 0) || 1;
  const sorted = [...clusters].sort((a, b) => b.chars - a.chars);

  const seeds = sorted.filter(
    (c) => c.chars / total >= MIN_SECOND_ARTICLE_SHARE
  );
  const rest = [
    ...sorted.filter((c) => c.chars / total < MIN_SECOND_ARTICLE_SHARE),
    ...tail,
  ];

  if (seeds.length < 2) {
    return { articles: [sorted], split: false };
  }

  const articles = seeds.map((seed) => [seed]);
  for (const cluster of rest) {
    let target = articles[0];
    let lightest = Infinity;
    for (const article of articles) {
      const chars = article.reduce((sum, c) => sum + c.chars, 0);
      if (chars < lightest) {
        lightest = chars;
        target = article;
      }
    }
    target.push(cluster);
  }

  articles.sort(
    (a, b) =>
      b.reduce((sum, x) => sum + x.chars, 0) - a.reduce((sum, x) => sum + x.chars, 0)
  );
  return { articles, split: true };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node analyze-source.mjs <source.md|source.txt>");
    process.exit(1);
  }

  const text = fs.readFileSync(file, "utf8");
  const sections = splitSections(text);
  const real = sections.filter((s) => s.chars >= STUB_CHARS);
  const stubs = sections.filter(
    (s) => s.chars < STUB_CHARS && s.title !== "(preamble)"
  );
  const total = sections.reduce((sum, s) => sum + s.chars, 0);

  console.log(`Total characters: ${total}`);
  console.log(
    `Sections: ${sections.length} (${real.length} substantive, ${stubs.length} stub)\n`
  );

  console.log("Section                                        chars   share");
  console.log("-------------------------------------------------------------");
  for (const s of sections) {
    const share = total ? ((s.chars / total) * 100).toFixed(0) : "0";
    const flag = s.chars < STUB_CHARS ? "  [stub]" : "";
    console.log(
      `${s.title.slice(0, 44).padEnd(44)} ${String(s.chars).padStart(6)}  ` +
        `${share.padStart(4)}%${flag}`
    );
  }

  if (stubs.length) {
    console.log(
      `\nWarning: ${stubs.length} section(s) have under ${STUB_CHARS} characters. ` +
        `These are unfinished, not splittable. Write them before publishing.`
    );
  }

  // Group substantive sections whose headings name the same concept.
  //
  // Grouping by heading vocabulary only works when headings are short labels.
  // Some sections carry sentences or keyword runs instead, and those cannot be
  // grouped this way. The test is per section, so a mixed document gets a
  // mixed answer rather than one verdict that fits nothing.
  const avgTitleLength =
    real.reduce((sum, s) => sum + s.title.length, 0) / (real.length || 1);

  const unlabelable = real.filter(
    (s) => looksLikeSentence(s.title) || looksLikeKeywordRun(s.title)
  );
  const labelable = real.filter(
    (s) => !looksLikeSentence(s.title) && !looksLikeKeywordRun(s.title)
  );

  const headings = labelable.map((s) => headingText(s.title));
  const groups = [];
  const assigned = new Set();

  for (let i = 0; i < labelable.length; i += 1) {
    if (assigned.has(i)) continue;
    const group = [i];
    assigned.add(i);
    // Iterate to a fixed point so a chain of related headings joins one group.
    let changed = true;
    while (changed) {
      changed = false;
      for (let j = 0; j < labelable.length; j += 1) {
        if (assigned.has(j)) continue;
        if (group.some((g) => related(headings[g], headings[j]))) {
          group.push(j);
          assigned.add(j);
          changed = true;
        }
      }
    }
    groups.push(group);
  }

  const scored = groups.map((group) => ({
    sections: group.map((i) => labelable[i]),
    chars: group.reduce((sum, i) => sum + labelable[i].chars, 0),
  }));
  scored.sort((a, b) => b.chars - a.chars);

  console.log("\nConcept groups (sections whose headings share vocabulary):");
  if (!scored.length) {
    console.log("  (none — no section has a label-style heading)");
  }
  for (const { sections: members, chars } of scored) {
    const share = total ? (chars / total) * 100 : 0;
    console.log(`  • ${chars} chars, ${share.toFixed(0)}% of total`);
    for (const s of members) {
      console.log(`      ${s.title.slice(0, 56)} (${s.chars})`);
    }
  }
  if (unlabelable.length) {
    const chars = unlabelable.reduce((sum, s) => sum + s.chars, 0);
    console.log(
      `  • ${chars} chars, ${((chars / (total || 1)) * 100).toFixed(0)}% of total ` +
        `— ungrouped: heading carries content or is a keyword run`
    );
    for (const s of unlabelable) {
      console.log(`      ${s.title.slice(0, 56)} (${s.chars})`);
    }
  }

  const substantive = scored.filter(
    ({ chars }) => chars / (total || 1) >= MIN_TOPIC_SHARE
  );
  const tail = scored.filter(
    ({ chars }) => chars / (total || 1) < MIN_TOPIC_SHARE
  );

  console.log("\nRecommendation:");
  if (stubs.length > 0) {
    console.log(
      "  FINISH FIRST. Stub sections are unfinished work, not separate articles. " +
        "Write them, then re-run this check."
    );
  } else if (unlabelable.length > real.length / 2) {
    // Most headings are sentences or keyword runs, so vocabulary grouping
    // cannot separate topics. Fall back to what the structure can still prove:
    // the size distribution. This check runs BEFORE the split verdict on
    // purpose: when headings cannot be grouped, every section looks like its
    // own topic and a naive count would recommend splitting a single-topic
    // note into three articles.
    const largest = Math.max(
      ...scored.map((s) => s.chars),
      ...unlabelable.map((s) => s.chars)
    );
    console.log(
      `  STRUCTURE IS INCONCLUSIVE. ${unlabelable.length} of ${real.length} headings ` +
        `carry content rather than label it (average heading length ` +
        `${avgTitleLength.toFixed(0)} characters), so concept grouping by heading ` +
        `vocabulary does not apply.`
    );
    console.log(
      `  What the numbers do show: ${real.length} substantive sections, the largest ` +
        `covering ${((largest / (total || 1)) * 100).toFixed(0)}% of the material.`
    );
    console.log(
      `  Read the content and apply the four tests in SKILL.md Step 2 directly. ` +
        `Look for two audiences or two categories; do not decide on length alone.`
    );
    console.log(`\n  Sections, largest first:`);
    const all = [...real].sort((a, b) => b.chars - a.chars);
    for (const s of all) {
      const share = (s.chars / (total || 1)) * 100;
      console.log(`    ${share.toFixed(0).padStart(3)}%  ${s.title.slice(0, 50)}`);
    }
  } else if (substantive.length >= 2) {
    const { articles, split } = planArticles(substantive, tail);
    if (!split) {
      console.log(
        `  KEEP AS ONE article. ${substantive.length} clusters carry at least ` +
          `${(MIN_TOPIC_SHARE * 100).toFixed(0)}% each, but no second cluster reaches ` +
          `${(MIN_SECOND_ARTICLE_SHARE * 100).toFixed(0)}%. Nothing here can stand as ` +
          `an article on its own; the smaller clusters are sections of the main one.`
      );
    } else {
      console.log(
        `  SPLIT into ${articles.length} articles. ${articles.length} clusters each carry ` +
          `at least ${(MIN_SECOND_ARTICLE_SHARE * 100).toFixed(0)}% of the material and ` +
          `their headings do not share vocabulary.`
      );
      articles.forEach((article, n) => {
        const chars = article.reduce((sum, c) => sum + c.chars, 0);
        const share = ((chars / (total || 1)) * 100).toFixed(0);
        console.log(`    Article ${n + 1} — ${chars} chars, ${share}% of the material:`);
        for (const cluster of article) {
          for (const s of cluster.sections) console.log(`      ${s.title}`);
        }
      });
    }
  } else if (tail.length && tail.reduce((sum, c) => sum + c.chars, 0) / (total || 1) >= 0.3) {
    // No single cluster dominates, but there is a substantial tail. Say what
    // the tail is instead of pretending the note is one clean topic.
    const tailChars = tail.reduce((sum, c) => sum + c.chars, 0);
    const main = scored[0];
    console.log(
      `  KEEP AS ONE, BUT CHECK THE TAIL. No cluster reaches ` +
        `${(MIN_TOPIC_SHARE * 100).toFixed(0)}%, yet ${tail.length} small clusters ` +
        `together carry ${((tailChars / (total || 1)) * 100).toFixed(0)}% of the material. ` +
        `That is a sign the note is a grab bag: the main cluster is the article, the ` +
        `tail may be separate posts.`
    );
    if (main && !tail.includes(main)) {
      console.log(
        `    Main cluster (${main.chars} chars): ` +
          `${main.sections.map((s) => s.title).join(" / ")}`
      );
    }
    for (const cluster of tail) {
      console.log(
        `    ${cluster.chars} chars: ${cluster.sections.map((s) => s.title).join(" / ")}`
      );
    }
  } else {
    console.log(
      "  KEEP AS ONE article. The material forms one concept group; the smaller " +
        "sections are details of that concept, not separate topics."
    );
  }

  console.log(
    "\nThis is structural evidence. The four tests in SKILL.md Step 2 are " +
      "authoritative: override this when the audience or category test disagrees, " +
      "and say why in the commit message."
  );
}

main();
