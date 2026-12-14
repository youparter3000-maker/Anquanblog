import { TEMPORARY_ORIGIN, resolveOrigin } from "./url-policy.mjs";

export function assessProductionUnblock(env = process.env) {
  let origin = TEMPORARY_ORIGIN;
  try {
    origin = resolveOrigin(env);
  } catch {
    origin = env.SITE_ORIGIN || TEMPORARY_ORIGIN;
  }
  const host = (() => {
    try {
      return new URL(origin).hostname;
    } catch {
      return "";
    }
  })();
  const temporary =
    host === "origin.invalid" ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".test") ||
    host.endsWith(".invalid");

  // The domain gate is the conjunction of "the host is a real host" and
  // "a human confirmed it". It is not a separate hardcoded blocker.
  const domainOk = !temporary && env.PRODUCTION_ORIGIN_CONFIRMED === "yes";

  const gates = [
    {
      id: "production_domain",
      status: domainOk ? "PASS" : "PRODUCTION_PENDING",
      ok: domainOk,
      detail: domainOk
        ? `${host} is a confirmed production domain.`
        : temporary
          ? "No production domain is approved. SITE_ORIGIN is a temporary origin."
          : "The host is real, but PRODUCTION_ORIGIN_CONFIRMED=yes has not been set.",
    },
    {
      id: "origin_not_temporary",
      status: temporary ? "PRODUCTION_PENDING" : "PASS",
      ok: !temporary,
      detail: temporary
        ? `${host || "unset"} is not a confirmed production host.`
        : `${host} is not a reserved temporary host.`,
    },
    {
      id: "origin_confirmed",
      status: env.PRODUCTION_ORIGIN_CONFIRMED === "yes" ? "PASS" : "PRODUCTION_PENDING",
      ok: env.PRODUCTION_ORIGIN_CONFIRMED === "yes",
      detail:
        env.PRODUCTION_ORIGIN_CONFIRMED === "yes"
          ? "PRODUCTION_ORIGIN_CONFIRMED=yes is set by the operator."
          : "PRODUCTION_ORIGIN_CONFIRMED=yes is an explicit human confirmation. It is not set.",
    },
    {
      id: "search_console",
      status: env.SEARCH_CONSOLE_CONFIRMED === "yes" ? "PASS" : "BLOCKED",
      ok: env.SEARCH_CONSOLE_CONFIRMED === "yes",
      detail:
        env.SEARCH_CONSOLE_CONFIRMED === "yes"
          ? "The Search Console property is verified by the operator."
          : "Search Console is unauthorized. No property, verification file, or sitemap submission is created.",
    },
    {
      id: "dns",
      status: env.DOMAIN_DNS_CONFIRMED === "yes" ? "PASS" : "BLOCKED",
      ok: env.DOMAIN_DNS_CONFIRMED === "yes",
      detail:
        env.DOMAIN_DNS_CONFIRMED === "yes"
          ? "The production domain resolves to this deployment."
          : "DNS changes are unauthorized. No records were read or written.",
    },
  ];
  const allOk = gates.every((gate) => gate.ok);
  return {
    status: allOk ? "PASS" : "PRODUCTION_PENDING",
    indexable: allOk,
    origin,
    gates,
  };
}

export function indexingPolicy(env = process.env) {
  const mode = env.SITE_MODE === "production" ? "production" : "staging";
  const unblock = assessProductionUnblock(env);

  if (mode === "staging") {
    return {
      mode,
      robots: "noindex, nofollow",
      reason: "staging",
      indexable: false,
      unblockStatus: "not-applied",
    };
  }

  // Production only becomes indexable when every gate passes. The explicit
  // human confirmation (PRODUCTION_ORIGIN_CONFIRMED=yes) is the last gate,
  // so a production build cannot silently start indexing just because
  // SITE_MODE was set to production.
  const blocked = unblock.gates.filter((gate) => !gate.ok);
  if (blocked.length > 0) {
    return {
      mode,
      robots: "noindex, nofollow",
      reason: "production-unblock-pending",
      indexable: false,
      unblockStatus: unblock.status,
      blockedGates: blocked.map((gate) => gate.id),
    };
  }

  return {
    mode,
    robots: "index, follow",
    reason: "production-confirmed",
    indexable: true,
    unblockStatus: "PASS",
  };
}
