import type { ClientKind, GeneratedClient } from "./client/index.mjs";
import { generateAllFiles } from "./hooks/generateFiles.mjs";
import type { GeneratedFile, GenerationContext } from "./types.mjs";

/**
 * Create the React Query source files for a generated client.
 */
export const createSource = ({
  generated,
  client,
  version,
  pageParam,
  nextPageParam,
  initialPageParam,
  omitInitialPageParam,
  importExtension = "",
  strictTypes = false,
}: {
  generated: Pick<GeneratedClient, "operations">;
  client: ClientKind;
  version: string;
  pageParam: string;
  nextPageParam: string;
  initialPageParam: string;
  omitInitialPageParam: boolean;
  /** Extension of the relative imports; see `detectImportExtension`. */
  importExtension?: "" | ".js";
  strictTypes?: boolean;
}): GeneratedFile[] => {
  const ctx: GenerationContext = {
    client,
    pageParam,
    nextPageParam,
    initialPageParam,
    omitInitialPageParam,
    version,
    importExtension,
    strictTypes,
  };
  return generateAllFiles(generated.operations, ctx);
};
