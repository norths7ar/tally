import type { JobFilters } from "@/api/jobs";
export const jobKeys = {
  profile: ["jobs", "profile"],
  lists: ["jobs", "list"],
  list: (filters: JobFilters) => [...jobKeys.lists, filters] as const,
  details: ["jobs", "detail"],
  detail: (id: number | null) => [...jobKeys.details, id] as const,
  intakes: ["jobs", "intakes"],
  intake: (id: number | undefined) => ["jobs", "intake", id] as const,
} as const;
