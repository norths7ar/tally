import type { Transaction } from "@/api/client";
import { Checkbox } from "@radix-ui/themes";

export function PendingTable({
  rows,
  busy,
  selectedId,
  checkedIds,
  onSelect,
  onCheck,
}: {
  rows: Transaction[];
  busy: boolean;
  selectedId?: number;
  checkedIds: number[];
  onSelect: (row: Transaction) => void;
  onCheck: (ids: number[]) => void;
}) {
  return (
    <div className="table-panel pending-table-panel">
      <table className="data-table">
        <thead className="data-table-heading">
          <tr>
            <th className="data-cell">
              <Checkbox
                aria-label="选择全部待处理支出"
                disabled={busy}
                checked={
                  checkedIds.length === rows.length || (checkedIds.length > 0 && "indeterminate")
                }
                onCheckedChange={(checked) => onCheck(checked ? rows.map((row) => row.id) : [])}
              />
            </th>
            <th className="data-cell">日期</th>
            <th className="data-cell">描述</th>
            <th className="data-cell">金额</th>
            <th className="data-cell">当前分类</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={`selectable-row ${row.id === selectedId ? "row-selected" : "row-interactive"}`}
              onClick={() => onSelect(row)}
            >
              <td className="data-cell" onClick={(event) => event.stopPropagation()}>
                <Checkbox
                  aria-label={`选择待处理支出 ${row.id}`}
                  disabled={busy}
                  checked={checkedIds.includes(row.id)}
                  onCheckedChange={(checked) =>
                    onCheck(
                      checked ? [...checkedIds, row.id] : checkedIds.filter((id) => id !== row.id),
                    )
                  }
                />
              </td>
              <td className="data-cell">{row.date}</td>
              <td className="data-cell">
                <button
                  type="button"
                  className="record-link"
                  aria-pressed={row.id === selectedId}
                  disabled={busy}
                >
                  {row.description}
                </button>
              </td>
              <td className="data-cell">¥{row.amount.toFixed(2)}</td>
              <td className="data-cell">{row.category || "未分类"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
