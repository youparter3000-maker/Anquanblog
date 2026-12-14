import type { APIRoute } from "astro";
import { indexingPolicy } from "../lib/indexing-policy.mjs";

export const prerender = true;

export const GET: APIRoute = () => {
  return new Response(JSON.stringify(indexingPolicy(), null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
