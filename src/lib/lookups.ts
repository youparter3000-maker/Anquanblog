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
