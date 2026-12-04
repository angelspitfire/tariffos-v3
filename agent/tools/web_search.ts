import { defineTool, type ToolContext } from "eve/tools";
import { z } from "zod";
import type { WebSearchResultItem } from "@tariffos/agent";

export const WebSearchInputSchema = z.object({
  query: z.string().trim().min(2),
  limit: z.number().int().min(1).max(10).default(5),
});

export type WebSearchInput = z.infer<typeof WebSearchInputSchema>;

type SearchExecutorFn = (
  query: string,
  options?: { limit?: number },
) => Promise<{
  query: string;
  results: WebSearchResultItem[];
  formattedSummary: string | null;
}>;

export interface EveWebSearchResult {
  query: string;
  provider: string;
  results: WebSearchResultItem[];
  summary: string | null;
  disabled?: boolean;
  error?: string;
}

export interface ExecuteWebSearchOptions {
  readonly webEnrichmentEnabled?: boolean;
}

const WEB_SEARCH_DISABLED_ERROR =
  "La búsqueda web está deshabilitada por configuración del usuario (webEnrichmentEnabled=false).";

/** Runs configured web search (`WEB_SEARCH_PROVIDER` or Vercel Parallel Fast fallback) for product specs. */
export async function executeWebSearch(
  input: WebSearchInput,
  searchFn?: SearchExecutorFn,
  options?: ExecuteWebSearchOptions,
): Promise<EveWebSearchResult> {
  if (options?.webEnrichmentEnabled === false) {
    return {
      query: input.query,
      provider: "disabled",
      results: [],
      summary: null,
      disabled: true,
      error: WEB_SEARCH_DISABLED_ERROR,
    };
  }

  if (searchFn) {
    const response = await searchFn(input.query, { limit: input.limit });
    return {
      query: response.query,
      provider: "vercel-parallel-fast",
      results: response.results,
      summary: response.formattedSummary,
    };
  }

  const { searchParallelFast, searchWebSpecs } = await import("@tariffos/agent");

  if (process.env.WEB_SEARCH_PROVIDER?.trim()) {
    const response = await searchWebSpecs(input.query, { limit: input.limit });
    return {
      query: response.query,
      provider: response.provider === "parallel" ? "vercel-parallel-fast" : response.provider,
      results: response.results,
      summary: response.formattedSummary,
    };
  }

  const response = await searchParallelFast(input.query, { limit: input.limit });
  return {
    query: response.query,
    provider: "vercel-parallel-fast",
    results: response.results,
    summary: response.formattedSummary,
  };
}

export default defineTool({
  description:
    "Search the web via Vercel Parallel Fast to verify commercial product specifications, model numbers, datasheets, material composition, power/voltage, or technical attributes required for HS classification.",
  inputSchema: WebSearchInputSchema,
  label: {
    start: ({ query }) => `Buscando especificaciones en web: ${query.slice(0, 36)}`,
    complete: (_input, output: EveWebSearchResult) =>
      output?.disabled
        ? "Búsqueda web deshabilitada"
        : "Especificaciones web consultadas (Parallel Fast)",
  },
  execute: async (input: WebSearchInput, ctx: ToolContext): Promise<EveWebSearchResult> => {
    const attr = ctx?.session?.auth?.current?.attributes?.webEnrichmentEnabled;
    return executeWebSearch(input, undefined, {
      webEnrichmentEnabled: attr !== "false",
    });
  },
  toModelOutput(output: EveWebSearchResult) {
    if (output?.disabled && output.error) {
      return { type: "error-text", value: output.error };
    }
    return {
      type: "json",
      value: {
        query: output.query,
        provider: output.provider,
        results: output.results,
        summary: output.summary,
      },
    };
  },
});
