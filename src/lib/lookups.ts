import { adsConfig } from "../config/ads.mjs";
import { authors } from "../config/authors.mjs";
import { categories } from "../config/categories.mjs";

export function authorById(id: string) {
  const author = authors[id as keyof typeof authors];
  if (!author) throw new Error(`Unknown author ${id}`);
  return author;
}

export function categoryBySlug(slug: string) {
  const category = categories[slug as keyof typeof categories];
  if (!category) throw new Error(`Unknown category ${slug}`);
  return category;
}

export function adPlacement(id: string) {
  return adsConfig.placements[id as keyof typeof adsConfig.placements];
}
