Write a TypeScript function `romanToInt(numeral: string): number` that converts a Roman numeral to an integer, accepting only standard (canonical) numerals from 1 to 3999.

Rules:
- Symbols: I=1, V=5, X=10, L=50, C=100, D=500, M=1000. Uppercase only.
- Only these subtractive pairs are allowed: IV, IX, XL, XC, CD, CM.
- A numeral is valid only if it is exactly the standard way of writing its value. Throw an `Error` for anything else, for example `"IIII"`, `"VV"`, `"IL"`, `"IC"`, `"XM"`, `"VX"`, `"IIV"`, `"MMMM"`, `"iv"`, `""`, or any other character.
