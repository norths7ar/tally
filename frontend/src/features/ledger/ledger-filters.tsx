import { selectClass } from "@/components/form-fields";
import { Button, Checkbox } from "@radix-ui/themes";
import { Download, ListFilter } from "lucide-react";
import type { Table } from "@tanstack/react-table";
import type { Transaction } from "@/api/client";

import { Input } from "@/components/ui/input";

import type { useLedgerFilters } from "./use-ledger-filters";

export function LedgerFilters({
  filters,
  table,
  onExport,
}: {
  filters: ReturnType<typeof useLedgerFilters>;
  table: Table<Transaction>;
  onExport: () => void;
}) {
  const {
    categoryFilter,
    subcategoryFilter,
    typeFilter,
    startDate,
    endDate,
    coveredOnly,
    categoryOptions,
    searchInput,
    searchDraft,
    setSearchDraft,
    composingRef,
    updateFilters,
    dateResetKey,
    invalidRange,
    selectMonth,
    scopedRows,
  } = filters;
  const pair = (category: string, subcategory = "全部") => JSON.stringify([category, subcategory]);
  const titles = ["全部", "支出", "收入"];
  if (typeFilter === "迁移" || scopedRows.some((row) => row.type === "迁移")) titles.push("迁移");
  return (
    <div className="ledger-filters">
      <div className="ledger-filter-bar">
        <div className="ledger-types" role="group" aria-label="收支类型">
          {titles.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={typeFilter === value}
              onClick={() => updateFilters({ type: value, category: "", subcategory: "" })}
            >
              {value}{" "}
              <small>
                {value === "全部"
                  ? scopedRows.length
                  : scopedRows.filter((row) => row.type === value).length}
              </small>
            </button>
          ))}
        </div>
        <div className="ledger-filter-fields">
          <Input
            ref={searchInput}
            type="search"
            aria-label="搜索账目"
            value={searchDraft}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={(event) => {
              composingRef.current = false;
              setSearchDraft(event.currentTarget.value);
              updateFilters({ q: event.currentTarget.value });
            }}
            onChange={(event) => {
              setSearchDraft(event.target.value);
              if (!composingRef.current) updateFilters({ q: event.target.value });
            }}
            placeholder="搜索账目"
          />
          <select
            className={selectClass + " ledger-classifier"}
            aria-label="选择分类"
            value={pair(categoryFilter, subcategoryFilter)}
            onChange={(event) => {
              const option = event.target.selectedOptions[0];
              if (option?.dataset.category != null)
                updateFilters({
                  category: option.dataset.category,
                  subcategory: option.dataset.subcategory || "",
                });
            }}
          >
            <option value={pair("全部")} data-category="全部">
              全部分类
            </option>
            {[...categoryOptions]
              .sort(([a], [b]) => a.localeCompare(b, "zh-CN"))
              .map(([category, children]) =>
                children.size ? (
                  <optgroup label={category} key={category}>
                    <option value={pair(category)} data-category={category}>
                      全部{category}
                    </option>
                    {[...children].sort().map((child) => (
                      <option
                        key={child}
                        value={pair(category, child)}
                        data-category={category}
                        data-subcategory={child}
                      >
                        {child}
                      </option>
                    ))}
                  </optgroup>
                ) : (
                  <option key={category} value={pair(category)} data-category={category}>
                    {category}
                  </option>
                ),
              )}
          </select>
        </div>
      </div>
      <details className="ledger-options">
        <summary>
          <ListFilter size={16} aria-hidden /> 更多筛选与导出
        </summary>
        <div className="ledger-date-filters">
          <label className="date-filter-field">
            <span>开始日期</span>
            <Input
              type="date"
              resetKey={dateResetKey}
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => updateFilters({ from: event.target.value, to: endDate })}
            />
          </label>
          <label className="date-filter-field">
            <span>结束日期</span>
            <Input
              type="date"
              resetKey={dateResetKey}
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => updateFilters({ from: startDate, to: event.target.value })}
            />
          </label>
          <label className="date-filter-field">
            <span>同日排序</span>
            <select
              className={selectClass}
              value={table.getState().sorting[1]?.id ?? ""}
              onChange={(event) => {
                const id = event.target.value;
                table.setSorting([
                  table.getState().sorting[0] ?? { id: "date", desc: true },
                  ...(id ? [{ id, desc: id === "amount" }] : []),
                ]);
              }}
            >
              <option value="">按录入顺序</option>
              <option value="description">按描述</option>
              <option value="amount">按金额（从高到低）</option>
              <option value="type">按类型</option>
              <option value="category">按主类别</option>
              <option value="subcategory">按子类别</option>
              <option value="notes">按备注</option>
            </select>
          </label>
          <div className="date-shortcuts">
            <Button type="button" size="1" variant="ghost" onClick={() => selectMonth(0)}>
              本月
            </Button>
            <Button type="button" size="1" variant="ghost" onClick={() => selectMonth(-1)}>
              上月
            </Button>
            <Button
              type="button"
              size="1"
              variant="ghost"
              onClick={() => updateFilters({ from: "", to: "" })}
            >
              全部日期
            </Button>
            <label className="ledger-coverage-filter">
              <Checkbox
                checked={coveredOnly}
                onCheckedChange={(checked) =>
                  updateFilters({ covered: checked === true ? "1" : "" })
                }
              />
              只看有生效期
            </label>
            <Button
              type="button"
              size="1"
              variant="ghost"
              onClick={() =>
                updateFilters({
                  type: "",
                  category: "",
                  subcategory: "",
                  q: "",
                  from: "",
                  to: "",
                  covered: "",
                })
              }
            >
              重置筛选
            </Button>
            <Button
              type="button"
              size="1"
              variant="ghost"
              onClick={onExport}
              disabled={!filters.filteredRows.length}
            >
              <Download size={15} /> 导出当前结果
            </Button>
          </div>
        </div>
        {invalidRange && (
          <p role="alert" className="field-error">
            开始日期不能晚于结束日期。
          </p>
        )}
      </details>
    </div>
  );
}
