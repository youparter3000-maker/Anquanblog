import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { authors } from "./config/authors.mjs";
import { categories } from "./config/categories.mjs";

const articleDir = process.env.ARTICLE_CONTENT_DIR ?? "./src/content/articles";

// The glob loader resolves `base` as a URL. On Windows an absolute path like
// `D:\repo\articles` is not a valid URL, so an override coming from the
// environment has to be converted to a file:// URL first. A relative path is
// left alone; Astro resolves it against the project root.
function resolveContentBase(dir: string) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(dir)) return dir;
  if (path.isAbsolute(dir)) return pathToFileURL(dir).href;
  return dir;
}

const articles = defineCollection({
  loader: glob({ base: resolveContentBase(articleDir), pattern: "**/*.md" }),
  schema: z
    .object({
      title: z.string().min(1),
      description: z.string().min(1),
      slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      category: z.string(),
      authorId: z.string(),
      status: z.enum(["draft", "in_review", "published"]),
      review: z.enum(["pending", "approved"]),
      editorialVersion: z.number().int().positive(),
      publishedAt: z.string().datetime(),
      updatedAt: z.string().datetime(),
      timeZone: z.string().min(1).default("Asia/Shanghai"),
      sources: z
        .array(
          z.object({
            title: z.string().min(1),
            url: z.string().url(),
            accessed: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          }),
        )
        .min(1),
      corrections: z.array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          note: z.string().min(1),
        }),
      ),
      experiment: z
        .object({
          status: z.enum(["complete", "incomplete"]),
          fixture: z.string(),
          runId: z.string(),
          node: z.string(),
          next: z.string(),
          react: z.string(),
          logSha256: z.string(),
        })
        .optional(),
    })
    .superRefine((data, ctx) => {
      if (data.status === "published" && data.review !== "approved") {
        ctx.addIssue({
          code: "custom",
          message: "Unapproved articles cannot be published.",
          path: ["review"],
        });
      }
      if (data.review === "approved" && data.status !== "published") {
        ctx.addIssue({
          code: "custom",
          message: "Approval is only valid when status is published.",
          path: ["review"],
        });
      }
      if (!Object.hasOwn(authors, data.authorId)) {
        ctx.addIssue({
          code: "custom",
          message: `Unknown authorId ${data.authorId}. Do not invent an author.`,
          path: ["authorId"],
        });
      }
      if (!Object.hasOwn(categories, data.category)) {
        ctx.addIssue({
          code: "custom",
          message: `Unknown category ${data.category}.`,
          path: ["category"],
        });
      }
    }),
});

export const collections = { articles };
