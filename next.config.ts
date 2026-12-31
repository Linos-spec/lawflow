import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // pdf-parse (pdf.js) must not be bundled — it breaks the module's interop.
  // Load it from node_modules at runtime instead.
  // The renderer loads its worker and the platform-specific canvas dynamically.
  outputFileTracingIncludes: {
    "/api/v1/firm/test-invoice": [
      "./node_modules/pdf-parse/dist/pdf-parse/*/pdf.worker.mjs",
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
      "./node_modules/@napi-rs/canvas*/**/*",
    ],
  },
  serverExternalPackages: ["pdf-parse", "pdfmake"],
};

export default nextConfig;
