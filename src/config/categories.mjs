export const categories = {
  "c-basics": {
    slug: "c-basics",
    name: "C Basics",
    description:
      "C fundamentals from the bottom up: data representation, integer types and widths, bases and bit patterns, and what the compiler actually emits.",
    hidden: false,
  },

  "c-toolchain": {
    slug: "c-toolchain",
    name: "C Toolchain",
    description:
      "Setting up and driving a C toolchain: Visual Studio projects, build and debug shortcuts, the compile and link pipeline, and what the IDE is hiding from you.",
    hidden: false,
  },

  // Archived category. The only article under it is a Next.js experiment
  // note that does not belong to the current C/C++ direction. The entry
  // stays in the table because the schema validates the category of every
  // article file, including drafts, but `hidden: true` keeps it out of the
  // navigation. A category page is still generated for it.
  "app-router": {
    slug: "app-router",
    name: "App Router",
    description:
      "Notes on Next.js App Router production behavior.",
    hidden: true,
  },
};
