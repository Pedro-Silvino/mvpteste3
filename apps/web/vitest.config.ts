import { defineConfig } from "vitest/config";

// Next.js compiles JSX itself (tsconfig keeps "preserve"); tests that render a component need it compiled here.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
});
