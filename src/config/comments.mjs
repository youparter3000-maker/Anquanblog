// Giscus comment configuration.
//
// Comments are stored as GitHub Discussions in this repository, so there is no
// database, no third-party comment hosting, and no moderation UI to maintain.
//
// `repoId` is the GitHub GraphQL node ID of this repository and does not change.
// `categoryId` is the node ID of the Discussions category that holds comments.
// Both are public identifiers; neither is a secret.
//
// To enable comments:
//   1. Enable Discussions in Settings -> Features on the GitHub repository.
//   2. Create a category named "General" (Discussion format) if it does not exist.
//   3. Open https://giscus.app, enter the repository, and copy the generated
//      `data-category-id` value into `categoryId` below.
//   4. Commit and push. Comments appear on every published article.
//
// While `categoryId` is empty, no comment UI or third-party script is emitted,
// so builds stay clean and nothing is loaded for visitors.

const repo = "youparter3000-maker/Anquanblog";
const repoId = "R_kgDOWTGpog";
const category = "General";

// Category ID for the "General" category, from giscus.app.
const categoryId = "DIC_kwDOWTGpos4DNtVO";

export const commentsConfig = {
  enabled: categoryId.trim().length > 0,
  repo,
  repoId,
  category,
  categoryId,
  theme: "light",
  lang: "en",
  lazy: true,
};
