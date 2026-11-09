import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Next.js compiles JSX itself (tsconfig keeps "preserve"); tests that render a component need it compiled here.
// "@/" is the same alias as in tsconfig.json, so server actions can be imported as they are.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
