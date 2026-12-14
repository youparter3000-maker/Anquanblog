<?php
declare(strict_types=1);

require __DIR__ . "/run-slice.php";

const SOURCE = "/workspace/src/content/articles/nextjs-app-router-cookies-prerender.md";
const POST_ID = "6";
const PAGE = "http://127.0.0.1:8743/nextjs-app-router-cookies-prerender/";

$startedAt = date(DATE_ATOM);
$runDir = "/workspace/artifacts/wordpress/runs/table-fidelity";
if (!is_dir($runDir)) {
    mkdir($runDir, 0775, true);
}

$source = (string) file_get_contents(SOURCE);
$sourceHash = hash("sha256", $source);
$body = preg_replace("/^---\\n.*?\\n---\\n/s", "", $source) ?? $source;
$html = markdown_to_html($source);
$provenance = "<p>The experiment byline remains the organizational editorial record. The WordPress accounts in this slice are fixture roles for access tests, not expert identities.</p>\n";
$stored = $provenance . $html;
file_put_contents($runDir . "/converted.html", $stored);

$update = wp_cli(["post", "update", POST_ID, $runDir . "/converted.html"]);
if ($update["code"] !== 0) {
    throw new RuntimeException("post update failed");
}

if (!is_dir(RUNTIME . "/figures")) {
    mkdir(RUNTIME . "/figures", 0755, true);
}
copy(
    "/workspace/public/figures/app-router-route-table.svg",
    RUNTIME . "/figures/app-router-route-table.svg"
);
copy(__DIR__ . "/mu-plugins/staging-noindex.php", RUNTIME . "/wp-content/mu-plugins/staging-noindex.php");

$expectedRows = [];
foreach (preg_split("/\\n/", $body) ?: [] as $line) {
    if (!str_starts_with(trim($line), "|")) {
        continue;
    }
    $cells = array_map("trim", explode("|", trim(trim($line), "|")));
    $isRule = $cells !== [] && array_reduce($cells, fn ($carry, $cell) => $carry && preg_match("/^:?-{3,}:?$/", $cell) === 1, true);
    if (!$isRule) {
        $expectedRows[] = $cells;
    }
}
$expectedCodes = [];
if (preg_match_all("/```[a-z]*\\n(.*?)```/s", $body, $codeMatches)) {
    $expectedCodes = $codeMatches[1];
}
preg_match("/logSha256:\\s*(\\S+)/", $source, $shaMatch);
$logSha = $shaMatch[1] ?? "";

$ch = curl_init(PAGE);
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20]);
$page = (string) curl_exec($ch);
$status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
curl_close($ch);
file_put_contents($runDir . "/public-page.html", $page);

$dom = new DOMDocument();
@$dom->loadHTML($page);
$xpath = new DOMXPath($dom);
$renderedRows = [];
foreach ($xpath->query("//table") as $table) {
    foreach ($xpath->query(".//tr", $table) as $tr) {
        $cells = [];
        foreach ($xpath->query("./th|./td", $tr) as $cell) {
            $cells[] = trim(preg_replace("/\\s+/", " ", $cell->textContent) ?? "");
        }
        if ($cells !== []) {
            $renderedRows[] = $cells;
        }
    }
}
$renderedCodes = [];
foreach ($xpath->query("//pre/code") as $code) {
    $renderedCodes[] = $code->textContent;
}
$headings = [];
foreach ($xpath->query("//h2|//h3") as $heading) {
    $headings[] = $heading->nodeName . ":" . trim($heading->textContent);
}

$displayRows = array_map(
    fn ($row) => array_map(fn ($cell) => trim($cell, "`"), $row),
    $expectedRows
);
$tableMatches = $renderedRows === $displayRows;
$codeElements = [];
foreach ($xpath->query("//table//code") as $code) {
    $codeElements[] = trim($code->textContent);
}
$expectedInline = ["/", "/_not-found", "/prerendered", "/reads-cookies"];
$inlineMatches = $codeElements === $expectedInline;
$codesMatch = $expectedCodes !== [] && array_map("rtrim", $expectedCodes) === array_map("rtrim", array_slice($renderedCodes, 0, count($expectedCodes)));
$sentence = str_contains($page, "This run did not use a production host.");
$hashPresent = $logSha !== "" && str_contains($page, $logSha);
$linkPresent = str_contains($page, 'href="https://nextjs.org/docs/messages/blocking-prerender-dynamic"');
$imagePresent = str_contains($page, 'src="/figures/app-router-route-table.svg"');

$finishedAt = date(DATE_ATOM);
$report = [
    "runId" => "table-fidelity",
    "runIdMeaning" => "Non-time label. startedAt and finishedAt are the VM clock, which is UTC.",
    "startedAt" => $startedAt,
    "finishedAt" => $finishedAt,
    "clockNote" => "Labels such as browser-20261109T1740 and gate-20261109T1710 were chosen as run names in a timestamp-like shape. They were not read from the system clock and are not claimed as UTC instants. This record uses date(DATE_ATOM) at process start and finish.",
    "sourceSha256" => $sourceHash,
    "httpStatus" => $status,
    "expectedRows" => $expectedRows,
    "renderedRows" => $renderedRows,
    "tableMatchesSource" => $tableMatches,
    "tableInlineCodeMatchesSource" => $inlineMatches,
    "codeBlocksMatchSource" => $codesMatch,
    "sentencePresent" => $sentence,
    "sourceLogSha256Present" => $hashPresent,
    "sourceLogSha256" => $logSha,
    "externalLinkPresent" => $linkPresent,
    "figureSrcPresent" => $imagePresent,
    "headings" => $headings,
    "status" => $status === 200 && $tableMatches && $inlineMatches && $codesMatch && $sentence && $hashPresent && $linkPresent ? "PASS" : "FAIL",
];
file_put_contents($runDir . "/fidelity.json", json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo $report["status"], " rows ", count($renderedRows), " started ", $startedAt, " finished ", $finishedAt, "\n";
exit($report["status"] === "PASS" ? 0 : 1);
