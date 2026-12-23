Write a TypeScript function `isValidCardNumber(input: string): boolean` that checks a payment card number with the Luhn algorithm.

Rules:
- Single spaces between digit groups are allowed and ignored (`"4539 1488 0343 6467"`). Any other character, including hyphens, tabs, double spaces, or leading/trailing spaces, makes the input invalid.
- After removing spaces, the number must be 12 to 19 digits long.
- Return true only if the length is valid and the Luhn checksum is correct.
