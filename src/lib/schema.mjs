import { SITE_NAME, absoluteUrl } from "./url-policy.mjs";
import { authorPath, categoryPath } from "./paths.mjs";

export function breadcrumbNode(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function homeGraph(description) {
  const origin = absoluteUrl("/");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: SITE_NAME,
        url: origin,
        description,
      },
      {
        "@type": "CollectionPage",
        name: SITE_NAME,
        description,
        url: origin,
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: origin },
      },
    ],
  };
}

export function collectionGraph({ name, description, path }) {
  const url = absoluteUrl(path);
  const home = absoluteUrl("/");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name,
        description,
        url,
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: home },
      },
      breadcrumbNode([
        { name: "Home", path: "/" },
        { name, path },
      ]),
    ],
  };
}

export function articleGraph({ article, author, category }) {
  const url = absoluteUrl(`/articles/${article.slug}/`);
  const home = absoluteUrl("/");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: article.title,
        description: article.description,
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        url,
        mainEntityOfPage: url,
        author: {
          "@type": author.type === "Person" ? "Person" : "Organization",
          name: author.name,
          url: absoluteUrl(authorPath(author.id)),
        },
        publisher: {
          "@type": "Organization",
          name: SITE_NAME,
          url: home,
        },
        articleSection: category.name,
      },
      breadcrumbNode([
        { name: "Home", path: "/" },
        { name: category.name, path: categoryPath(category.slug) },
        { name: article.title, path: `/articles/${article.slug}/` },
      ]),
    ],
  };
}
