import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["test/**/*.test.ts"], env: { QA_SCOUT_ALLOW_ANY_PORT: "1" }, testTimeout: 20_000 } });
