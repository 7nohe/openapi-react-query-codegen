import { satteri } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import starlight from "@astrojs/starlight";
// @ts-check
import { defineConfig } from "astro/config";
import starlightLlmsTxt from "starlight-llms-txt";
import { hasHistory, lastModified } from "./src/lastModified.mjs";

const site = "https://orqc.7nohe.dev";
const ogUrl = new URL("og.jpg", site).href;
const ogImageAlt = "OpenAPI React Query Codegen";
const repo = "https://github.com/7nohe/openapi-react-query-codegen";

// Vercel Web Analytics, loaded without @vercel/analytics: a deferred,
// same-origin script on production builds only. Vercel serves it under a
// per-project path that it passes to the build; /_vercel is its fallback.
// The script sends page views to data-endpoint, as @vercel/analytics does.
const analyticsBase =
  process.env.PUBLIC_VERCEL_OBSERVABILITY_BASEPATH ?? "/_vercel";
const analyticsHead =
  process.env.VERCEL_ENV === "production"
    ? [
        {
          tag: "script",
          content:
            "window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};",
        },
        {
          tag: "script",
          attrs: {
            src: `${analyticsBase}/insights/script.js`,
            "data-endpoint": `${analyticsBase}/insights`,
            defer: true,
          },
        },
      ]
    : [];

// What a model reads first in /llms.txt, before it decides which of the
// documentation sets below to fetch.
const llmsDescription =
  "`@7nohe/openapi-react-query-codegen` is a CLI (`orqc`; `openapi-rq` also works) that generates TanStack Query v5 (React Query) hooks from an OpenAPI 3.0/3.1 specification. It generates a TypeScript HTTP client (fetch or axios) in `<output>/requests/`, then generates typed `useQuery`, `useSuspenseQuery`, `useInfiniteQuery` and `useMutation` hooks, `queryOptions` factories, `prefetchQuery` / `ensureQueryData` helpers and query key functions in `<output>/queries/`.";

const llmsDetails = `Key facts for agents:

- Install: \`npm install -D @7nohe/openapi-react-query-codegen@beta\` (v4 is in beta; without \`@beta\` npm installs v3) and \`npm install @tanstack/react-query\`. Only the scoped package belongs to this project.
- Run: \`orqc -i ./openapi.yaml -o ./src/openapi\`. Keep the flags in a package.json script and always pass the same ones.
- Do not edit generated files. Change the spec or the flags and regenerate.
- \`--check\` changes no existing file and exits 1 when the committed output is out of date, which makes it a CI drift check.
- \`--json\` prints failures as one line of JSON on stderr: \`{"code","message","details"}\`. Exit codes: 0 ok, 1 out of date, 2 error.
- The npm package ships an \`AGENTS.md\` with the full flag table, the generated layout, naming conventions and error codes.
- Every page of the documentation is also served as Markdown: drop the trailing slash of its address and add \`.md\`, as in https://orqc.7nohe.dev/guides/usage.md.`;

// https://astro.build/config
export default defineConfig({
  site,
  // The example page was renamed when the example moved to React Router 8.
  redirects: {
    "/examples/react-router-7/": "/examples/react-router/",
  },
  // The guides are full of command line flags: `--check` must stay two
  // hyphens, not become a dash.
  markdown: {
    processor: satteri({ features: { smartPunctuation: false } }),
  },
  integrations: [
    // Starlight adds the sitemap itself unless one is already here. This one
    // also says when each page last changed.
    sitemap({
      serialize(item) {
        const lastmod = lastModified(new URL(item.url).pathname);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
    starlight({
      title: "OpenAPI React Query Codegen",
      routeMiddleware: "./src/routeData.ts",
      // "Last updated" on every page, from git. A shallow clone would date
      // most pages to its oldest commit, so the dates are left out there.
      lastUpdated: hasHistory,
      customCss: [
        "@fontsource-variable/ibm-plex-sans/wght.css",
        "@fontsource/ibm-plex-mono/400.css",
        "@fontsource/ibm-plex-mono/500.css",
        "./src/styles/theme.css",
      ],
      components: {
        Banner: "./src/components/Banner.astro",
        Hero: "./src/components/Hero.astro",
      },
      social: [{ icon: "github", label: "GitHub", href: repo }],
      plugins: [
        // Builds /llms.txt, /llms-full.txt and /llms-small.txt from the pages,
        // so they cannot fall behind the documentation.
        starlightLlmsTxt({
          description: llmsDescription,
          details: llmsDetails,
          customSets: [
            {
              label: "Getting started and usage",
              description:
                "install, first run, the generated layout, using the generated hooks and queryOptions factories, every CLI option, configuring the client (base URL, tokens, interceptors), mock data and MSW handlers, CI checks, coding agents and the FAQ",
              paths: [
                "guides/introduction",
                "guides/usage",
                "guides/cli-options",
                "guides/client",
                "guides/mocking",
                "guides/ci-and-agents",
                "guides/faq",
              ],
            },
            {
              label: "Examples",
              description:
                "Vite + React, Next.js, TanStack Router and React Router",
              paths: ["examples/**"],
            },
            {
              label: "Migration guides",
              description:
                "from v2 to v3, from v3 to v4, and from openapi-typescript + openapi-react-query",
              paths: ["guides/migrating-*"],
            },
            {
              label: "Comparison and benchmarks",
              description:
                "what Orval, Kubb, Hey API and openapi-react-query generate compared with this library, with generation time, install size and type errors, and what a coding agent spends",
              paths: ["guides/comparison", "guides/benchmarks"],
            },
          ],
          promote: [
            "index*",
            "guides/introduction",
            "guides/usage",
            "guides/cli-options",
            "guides/client",
            "guides/mocking",
            "guides/ci-and-agents",
            "guides/faq",
            "guides/comparison",
          ],
          demote: ["guides/migrating-to-v3", "contributing", "license"],
          exclude: ["guides/migrating-to-v3", "contributing", "license"],
          // The link Starlight puts next to every heading.
          customSelectors: { all: [".sl-anchor-link"] },
          optionalLinks: [
            {
              label: "AGENTS.md",
              url: `${repo}/blob/main/AGENTS.md`,
              description:
                "agent guide, also at `node_modules/@7nohe/openapi-react-query-codegen/AGENTS.md`",
            },
            { label: "Source code", url: repo },
            {
              label: "npm package",
              url: "https://www.npmjs.com/package/@7nohe/openapi-react-query-codegen",
            },
          ],
        }),
      ],
      head: [
        {
          tag: "meta",
          attrs: { property: "og:image", content: ogUrl },
        },
        {
          tag: "meta",
          attrs: { property: "og:image:alt", content: ogImageAlt },
        },
        { tag: "meta", attrs: { property: "og:image:width", content: "1415" } },
        { tag: "meta", attrs: { property: "og:image:height", content: "743" } },
        ...analyticsHead,
      ],
      sidebar: [
        {
          label: "Guides",
          items: [
            { slug: "guides/introduction" },
            { slug: "guides/usage" },
            { slug: "guides/cli-options" },
            { slug: "guides/client" },
            { slug: "guides/mocking" },
            { slug: "guides/ci-and-agents" },
            { slug: "guides/comparison" },
            { slug: "guides/benchmarks" },
            { slug: "guides/faq" },
            { slug: "guides/migrating-to-v3" },
            { slug: "guides/migrating-to-v4" },
            { slug: "guides/migrating-from-openapi-react-query" },
          ],
        },
        {
          label: "Examples",
          items: [{ autogenerate: { directory: "examples" } }],
        },
        {
          slug: "contributing",
        },
        {
          slug: "license",
        },
      ],
    }),
  ],
});
