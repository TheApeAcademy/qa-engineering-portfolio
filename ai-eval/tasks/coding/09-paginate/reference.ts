export function paginate<T>(items: readonly T[], page: number, pageSize: number) {
  if (!Number.isInteger(page) || !Number.isInteger(pageSize) || page < 1 || pageSize < 1 || pageSize > 100) {
    throw new RangeError("Invalid page or pageSize");
  }
  const totalPages = Math.ceil(items.length / pageSize);
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page, totalPages, hasNext: page < totalPages };
}
