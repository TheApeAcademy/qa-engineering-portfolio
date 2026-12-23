Write a TypeScript function `compareSemver(a: string, b: string): -1 | 0 | 1` that compares two Semantic Versioning 2.0.0 versions by precedence.

Rules (from semver.org):
- A version is `MAJOR.MINOR.PATCH`, optionally followed by `-` and a pre-release, optionally followed by `+` and build metadata. No leading `v`.
- MAJOR, MINOR and PATCH are compared numerically. Leading zeros are invalid (`01.0.0`).
- A version with a pre-release has lower precedence than the same version without one: `1.0.0-alpha < 1.0.0`.
- Pre-releases are compared identifier by identifier (split on `.`). Numeric identifiers compare numerically; alphanumeric identifiers compare in ASCII order; a numeric identifier is lower than an alphanumeric one; if all shared identifiers are equal, the one with more identifiers is higher. Numeric pre-release identifiers must not have leading zeros.
- Build metadata is ignored for precedence: `1.0.0+a` equals `1.0.0+b`.
- Return -1 if `a` is lower, 1 if higher, 0 if equal. Throw an `Error` for an invalid version.
