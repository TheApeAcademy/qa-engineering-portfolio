Write a TypeScript function `mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]>` that merges overlapping time ranges.

Rules:
- Each interval is `[start, end]` with `start <= end`. Intervals are half-open: `[1, 3]` covers 1 up to but not including 3.
- Overlapping intervals merge. Intervals that only touch (`[1, 3]` and `[3, 5]`) also merge into `[1, 5]`.
- Zero-length intervals (`[4, 4]`) are dropped unless they fall strictly inside another interval, in which case they are simply absorbed.
- The input may be in any order. Return the merged intervals sorted by start.
- Do not modify the input array or its inner arrays.
- Throw an `Error` if any interval has `start > end` or contains a non-finite number.
