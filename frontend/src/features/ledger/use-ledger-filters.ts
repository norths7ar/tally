import type { Transaction } from "@/api/client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { formatDate } from "./utils";

function monthRange(date: Date, offset = 0) {
  return [
    formatDate(new Date(date.getFullYear(), date.getMonth() + offset, 1)),
    formatDate(new Date(date.getFullYear(), date.getMonth() + offset + 1, 0)),
  ] as const;
}

export function useLedgerFilters(allRows: Transaction[]) {
  const [params, setParams] = useSearchParams();
  const typeFilter = params.get("type") || "全部";
  const categoryFilter = params.get("category") || "全部";
  const subcategoryFilter = params.get("subcategory") || "全部";
  const search = params.get("q") || "";
  const monthFilter = !params.has("from") && !params.has("to") && params.get("period") !== "all";
  const current = monthRange(new Date());
  const startDate = monthFilter ? current[0] : params.get("from") || "";
  const endDate = monthFilter ? current[1] : params.get("to") || "";
  const month = startDate ? monthRange(new Date(`${startDate}T12:00:00`)) : null;
  const activeMonth = month?.[0] === startDate && month[1] === endDate ? startDate : null;
  const coveredOnly = params.get("covered") === "1";
  const [dateResetKey, setDateResetKey] = useState(0);
  const invalidRange = Boolean(startDate && endDate && startDate > endDate);
  const searchInput = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const [searchDraft, setSearchDraft] = useState(search);
  const [lastSearch, setLastSearch] = useState(search);
  if (lastSearch !== search) {
    setLastSearch(search);
    setSearchDraft(search);
  }
  const updateFilters = (changes: Record<string, string>) => {
    if ("from" in changes || "to" in changes) setDateResetKey((key) => key + 1);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        Object.entries(changes).forEach(([key, value]) => {
          if (value && value !== "全部") next.set(key, value);
          else next.delete(key);
        });
        if (("from" in changes || "to" in changes) && !next.has("from") && !next.has("to")) {
          next.set("period", "all");
        } else if ("from" in changes || "to" in changes) {
          next.delete("period");
        }
        return next;
      },
      { replace: true },
    );
  };
  const selectMonth = (offset: number, relative = false) => {
    const pivot = relative && activeMonth ? new Date(`${activeMonth}T12:00:00`) : new Date();
    const [from, to] = monthRange(pivot, offset);
    updateFilters({ from, to });
  };
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.isComposing ||
        document.querySelector('[role="dialog"]') ||
        (target instanceof HTMLElement &&
          (target.closest("input, textarea, select") || target.isContentEditable))
      )
        return;
      event.preventDefault();
      searchInput.current?.focus();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);
  const scopedRows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return allRows.filter((row) => {
      if (invalidRange || (startDate && row.date < startDate) || (endDate && row.date > endDate))
        return false;
      if (coveredOnly && (!row.coverage_start || !row.coverage_end)) return false;
      if (!needle) return true;
      return [row.description, row.category, row.subcategory, row.notes]
        .filter(Boolean)
        .some((value) => value!.toLocaleLowerCase().includes(needle));
    });
  }, [allRows, search, startDate, endDate, invalidRange, coveredOnly]);

  const filteredRows = useMemo(
    () =>
      scopedRows.filter(
        (row) =>
          (typeFilter === "全部" || row.type === typeFilter) &&
          (categoryFilter === "全部" || row.category === categoryFilter) &&
          (subcategoryFilter === "全部" || row.subcategory === subcategoryFilter),
      ),
    [scopedRows, typeFilter, categoryFilter, subcategoryFilter],
  );
  const categoryOptions = useMemo(() => {
    const options = new Map<string, Set<string>>();
    for (const row of allRows) {
      if (typeFilter !== "全部" && row.type !== typeFilter) continue;
      if (!row.category) continue;
      if (!options.has(row.category)) options.set(row.category, new Set());
      if (row.subcategory) options.get(row.category)?.add(row.subcategory);
    }
    if (categoryFilter !== "全部" && !options.has(categoryFilter))
      options.set(categoryFilter, new Set());
    if (subcategoryFilter !== "全部") options.get(categoryFilter)?.add(subcategoryFilter);
    return options;
  }, [allRows, typeFilter, categoryFilter, subcategoryFilter]);

  return {
    filteredRows,
    categoryFilter,
    search,
    subcategoryFilter,
    typeFilter,
    startDate,
    endDate,
    coveredOnly,
    categoryOptions,
    activeMonth,
    scopedRows,
    searchInput,
    searchDraft,
    setSearchDraft,
    composingRef,
    updateFilters,
    dateResetKey,
    invalidRange,
    selectMonth,
  };
}
