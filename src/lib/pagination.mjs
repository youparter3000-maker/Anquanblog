export function pageSize(env = process.env) {
  const n = Number(env.PAGE_SIZE || "10");
  if (!Number.isInteger(n) || n < 1) throw new Error("PAGE_SIZE must be a positive integer");
  return n;
}

export function pageCountFor(total, size) {
  return Math.max(1, Math.ceil(total / size));
}

export function pageItems(items, page, size) {
  const start = (page - 1) * size;
  return items.slice(start, start + size);
}

export function extraPageNumbers(total, size) {
  const count = pageCountFor(total, size);
  const pages = [];
  for (let page = 2; page <= count; page += 1) pages.push(page);
  return pages;
}
