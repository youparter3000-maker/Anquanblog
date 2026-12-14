import { getCollection } from "astro:content";
import { isPublicArticle } from "./editorial.mjs";

export async function getPublicArticles() {
  const all = await getCollection("articles");
  return all
    .filter((entry) => {
      if (entry.id !== entry.data.slug) {
        throw new Error(`Article id ${entry.id} does not match slug ${entry.data.slug}`);
      }
      return isPublicArticle(entry.data);
    })
    .sort((a, b) => (a.data.publishedAt < b.data.publishedAt ? 1 : -1));
}
