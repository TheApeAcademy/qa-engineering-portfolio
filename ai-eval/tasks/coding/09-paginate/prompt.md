Write a TypeScript function:

```ts
paginate<T>(items: readonly T[], page: number, pageSize: number): { items: T[]; page: number; totalPages: number; hasNext: boolean }
```

Rules:
- Pages are numbered from 1. Page 1 holds items 0 to pageSize - 1.
- `totalPages` is the number of pages needed for all items. An empty list has `totalPages` 0.
- A page beyond the last returns an empty `items` array with `hasNext` false (not an error).
- `hasNext` is true only when a later page has items.
- Throw a `RangeError` if `page` or `pageSize` is not an integer, if `page < 1`, or if `pageSize < 1` or `pageSize > 100`.
- Return a new array; do not return or modify the input array.
