import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { QueryClient } from "@tanstack/react-query";
import ts from "typescript";
import { afterAll, describe, expect, test } from "vitest";
import { writeGeneratedFiles } from "../src/client/index.mjs";
import { createSource } from "../src/createSource.mjs";
import { check, generate } from "../src/generate.mjs";
import { generateTestClient, inputPath, outputPath } from "./utils";

// Code written against the output with --strictTypes. Each `@ts-expect-error`
// is a mistake that type-checks without the option and goes wrong at run time.
const USAGE = `
import { type InfiniteData, type QueryClient, useInfiniteQuery } from "@tanstack/react-query";
import {
  listDraftsInfiniteOptions,
  listEventsInfiniteOptions,
  listIssuesInfiniteOptions,
  listLogsInfiniteOptions,
  listPetsInfiniteOptions,
  type ListIssuesDefaultResponse,
  useCreateIssue,
  UseListDraftsInfiniteKeyFn,
  UseListIssuesInfiniteKeyFn,
  UseListIssuesKeyFn,
} from "./queries/index";
import {
  useListDraftsInfinite,
  useListIssuesInfinite,
  useListLogsInfinite,
  useListPetsInfinite,
} from "./queries/infiniteQueries";
import { prefetchUseListIssuesInfinite } from "./queries/prefetch";
import { useListDraftsSuspenseInfinite, useListIssuesSuspenseInfinite } from "./queries/suspense";
import type { DataTag, Issue } from "./requests/types.gen";

declare const queryClient: QueryClient;

export function mistakes() {
  // @ts-expect-error nothing says which page comes next
  useListIssuesInfinite({ query: { per_page: 10 } });
  // @ts-expect-error
  useListIssuesInfinite({}, undefined, {});
  // @ts-expect-error
  useListIssuesSuspenseInfinite();
  // @ts-expect-error
  useInfiniteQuery(listIssuesInfiniteOptions());
  useCreateIssue(undefined, {
    onSuccess: (created) => {
      // @ts-expect-error the whole response, where the list belongs
      queryClient.setQueryData(UseListIssuesKeyFn(), created);
      // @ts-expect-error one issue, where the list belongs
      queryClient.setQueryData(UseListIssuesKeyFn(), created.data);
      // @ts-expect-error a list, where the pages belong
      queryClient.setQueryData(UseListIssuesInfiniteKeyFn(), [created.data]);
    },
  });
}

export function nullPages() {
  // @ts-expect-error a page can be null
  queryClient.getQueryData(UseListDraftsInfiniteKeyFn())?.pages.map((page) => page.length);
  // @ts-expect-error
  const options = { getNextPageParam: (page: Issue[]) => page.length } satisfies Parameters<typeof useListDraftsInfinite>[2];
  const getNextPageParam = () => undefined;
  // @ts-expect-error
  useListDraftsInfinite({}, undefined, { getNextPageParam }).data?.pages.map((page) => page.length);
  // @ts-expect-error
  useListDraftsSuspenseInfinite({}, undefined, { getNextPageParam }).data.pages.map((page) => page.length);
  // @ts-expect-error
  useInfiniteQuery(listDraftsInfiniteOptions({}, undefined, { getNextPageParam })).data?.pages.map((page) => page.length);
  return [options, queryClient.getQueryData(UseListDraftsInfiniteKeyFn())?.pages.map((page) => page?.length)];
}

export function correct() {
  const paged = useListIssuesInfinite({ query: { per_page: 10 } }, undefined, {
    getNextPageParam: (lastPage, _pages, page) => (lastPage.length < 10 ? undefined : page + 1),
    staleTime: 1000,
  });
  const ids: number[] | undefined = paged.data?.pages.flat().map((issue) => issue.id);
  useListIssuesInfinite<Issue[]>({}, undefined, {
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => pages.length,
    select: (data) => data.pages.flat(),
  });
  useListIssuesSuspenseInfinite({}, undefined, { getNextPageParam: () => null });
  useInfiniteQuery(
    listEventsInfiniteOptions({ path: { project: "p" } }, undefined, {
      getNextPageParam: (lastPage) => lastPage.cursor,
    }),
  );
  prefetchUseListIssuesInfinite(queryClient);
  prefetchUseListIssuesInfinite(queryClient, {}, { pages: 2, getNextPageParam: (_last, pages) => pages.length + 1 });

  // The response has the property, or may have it: nothing more is asked for.
  const tags: DataTag[] | undefined = useListPetsInfinite().data?.pages.flatMap((page) => page.tags);
  useListLogsInfinite();
  useInfiniteQuery(listPetsInfiniteOptions());
  useInfiniteQuery(listLogsInfiniteOptions());

  // What was written for untyped keys.
  const key = UseListIssuesKeyFn({ query: { page: 1 } });
  queryClient.setQueryData<Issue[]>(key, (old) => old?.slice(1));
  queryClient.setQueryData<ListIssuesDefaultResponse>(key, []);
  queryClient.setQueryData(key, (old: Issue[] | undefined) => old?.slice(1));
  queryClient.setQueryData(key, queryClient.getQueryData<Issue[]>(key));
  queryClient.setQueryData([...key, "withTotal"], { issues: [], total: 0 });
  const keys: unknown[][] = [key, UseListIssuesInfiniteKeyFn()];
  for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
  const pages: InfiniteData<Issue[]> | undefined = queryClient.getQueryData(UseListIssuesInfiniteKeyFn());
  return { ids, tags, pages };
}
`;

/** Type-check every file of a directory the way a project would. */
function diagnose(dir: string, files: string[]): string[] {
  const program = ts.createProgram(
    files.map((file) => path.join(dir, file)),
    {
      strict: true,
      noUnusedLocals: true,
      noEmit: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      verbatimModuleSyntax: true,
    },
  );
  return ts
    .getPreEmitDiagnostics(program)
    .map(
      (d) =>
        `${d.file?.fileName ?? ""}:${d.file?.getLineAndCharacterOfPosition(d.start ?? 0).line ?? 0} ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`,
    );
}

const options = {
  version: "1.0.0",
  pageParam: "page",
  nextPageParam: "nextPage",
  initialPageParam: "1",
  omitInitialPageParam: false,
};

describe.each(["fetch", "axios"] as const)("--strictTypes, %s", (client) => {
  const dir = outputPath(`strictTypes-${client}`);

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("rejects the mistakes and accepts correct code", async () => {
    const generated = await generateTestClient("next-page.yaml", {
      client,
      nextPageParam: "nextPage",
    });
    const source = createSource({
      ...options,
      generated,
      client,
      strictTypes: true,
    });
    await writeGeneratedFiles(path.join(dir, "requests"), generated.files);
    await writeGeneratedFiles(path.join(dir, "queries"), source);
    await writeFile(path.join(dir, "usage.ts"), USAGE);

    expect(
      diagnose(dir, [
        "usage.ts",
        ...source.map((file) => `queries/${file.name}`),
      ]),
    ).toEqual([]);
  });

  test("omitInitialPageParam leaves the first page parameter undefined", async () => {
    const generated = await generateTestClient("next-page.yaml", {
      client,
      nextPageParam: "nextPage",
    });
    const source = createSource({
      ...options,
      omitInitialPageParam: true,
      generated,
      client,
      strictTypes: true,
    });
    const omitted = path.join(dir, "omitted");
    await writeGeneratedFiles(path.join(omitted, "requests"), generated.files);
    await writeGeneratedFiles(path.join(omitted, "queries"), source);
    expect(
      diagnose(
        omitted,
        source.map((file) => `queries/${file.name}`),
      ),
    ).toEqual([]);
    expect(
      source.find((file) => file.name === "infiniteQueries.ts")?.content,
    ).toContain("GetNextPageParamFunction<number | undefined, ");
  });
});

describe("--strictTypes at run time", () => {
  const dir = outputPath("strictTypes-runtime");

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("the caller's getNextPageParam gets the page and its number", async () => {
    await mkdir(dir, { recursive: true });
    await generate(
      {
        ...options,
        input: inputPath("next-page.yaml"),
        output: dir,
        strictTypes: true,
      },
      "1.0.0",
    );
    const queries = await import(path.resolve(dir, "queries/index.ts"));
    const { prefetchUseListIssuesInfinite } = await import(
      path.resolve(dir, "queries/prefetch.ts")
    );
    const { client } = await import(
      path.resolve(dir, "requests/client.gen.ts")
    );
    const pages = [[{ id: 1, title: "a" }], [{ id: 2, title: "b" }], []];
    const requested: string[] = [];
    client.setConfig({
      baseUrl: "http://localhost",
      fetch: async (request: Request) => {
        const page = new URL(request.url).searchParams.get("page");
        requested.push(String(page));
        return Response.json(pages[Number(page) - 1]);
      },
    });
    const getNextPageParam = (last: unknown[], _all: unknown, page: number) =>
      last.length > 0 ? page + 1 : undefined;

    const queryClient = new QueryClient();
    await queryClient.fetchInfiniteQuery({
      ...queries.listIssuesInfiniteOptions({}, undefined, { getNextPageParam }),
      pages: 5,
    });
    expect(requested).toEqual(["1", "2", "3"]);
    expect(
      queryClient.getQueryData(queries.UseListIssuesInfiniteKeyFn()),
    ).toMatchObject({ pages, pageParams: [1, 2, 3] });

    // The page parameter is a number: undefined does not replace the first one.
    requested.length = 0;
    await new QueryClient().fetchInfiniteQuery({
      ...queries.listIssuesInfiniteOptions({}, undefined, {
        initialPageParam: undefined,
        getNextPageParam,
      }),
      pages: 2,
    });
    expect(requested).toEqual(["1", "2"]);
    for (const initialPageParam of [0, null]) {
      expect(
        queries.listIssuesInfiniteOptions({}, undefined, {
          initialPageParam,
          getNextPageParam,
        }),
      ).toMatchObject({ initialPageParam });
    }

    // One page is fetched without it.
    requested.length = 0;
    const other = new QueryClient();
    await prefetchUseListIssuesInfinite(other);
    expect(requested).toEqual(["1"]);
    expect(
      other.getQueryData(queries.UseListIssuesInfiniteKeyFn()),
    ).toMatchObject({ pages: [pages[0]] });
  });

  test("--check tells the output with and without it apart", async () => {
    const config = {
      ...options,
      input: inputPath("next-page.yaml"),
      output: dir,
    };
    expect(
      (await check({ ...config, strictTypes: true }, "1.0.0")).upToDate,
    ).toBe(true);
    const { upToDate, files } = await check(config, "1.0.0");
    expect(upToDate).toBe(false);
    expect(files.map((file) => path.basename(file.path))).not.toContain(
      "sdk.gen.ts",
    );
  });
});

describe("without --strictTypes", () => {
  test("nothing is asked for and the keys are plain arrays", async () => {
    const generated = await generateTestClient("next-page.yaml", {
      nextPageParam: "nextPage",
    });
    const plain = createSource({ ...options, generated, client: "fetch" });
    // The analysis of the response is there, and changes nothing by itself.
    const unaware = {
      operations: generated.operations.map(
        ({ nextPageMissing: _, ...operation }) => operation,
      ),
    };
    expect(plain).toEqual(
      createSource({ ...options, generated: unaware, client: "fetch" }),
    );
    for (const file of plain) expect(file.content).not.toContain("DataTag<");
  });

  test("a schema named like the type of TanStack Query keeps its name", async () => {
    const dir = outputPath("strictTypes-off");
    const generated = await generateTestClient("next-page.yaml");
    const plain = createSource({ ...options, generated, client: "fetch" });
    try {
      await writeGeneratedFiles(path.join(dir, "requests"), generated.files);
      await writeGeneratedFiles(path.join(dir, "queries"), plain);
      expect(
        plain.find((file) => file.name === "infiniteQueries.ts")?.content,
      ).toContain("pageParam as DataTag");
      expect(
        diagnose(
          dir,
          plain.map((file) => `queries/${file.name}`),
        ),
      ).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
