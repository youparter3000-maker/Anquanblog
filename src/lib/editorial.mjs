export function isPublicArticle(data) {
  return data.status === "published" && data.review === "approved";
}
