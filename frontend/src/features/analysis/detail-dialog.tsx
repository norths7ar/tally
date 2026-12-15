import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  categoryLabel,
  money,
  type BreakdownRow,
  type DetailSelection,
  type PeriodData,
} from "./utils";

export function DetailDialog({
  data,
  selection,
  onClose,
}: {
  data: PeriodData;
  selection: DetailSelection | null;
  onClose: () => void;
}) {
  const entries = selection ? detailEntries(data, selection) : [];
  return (
    <Dialog
      open={Boolean(selection)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {selection && (
        <DialogContent layout="center" className="detail-dialog">
          <DialogHeader>
            <DialogTitle>
              {categoryLabel(selection.row)} · {money(selection.row.total)}
            </DialogTitle>
            <DialogDescription>
              每笔交易只列一行；退款显示负数，有生效期的支出显示本期分摊金额。
            </DialogDescription>
          </DialogHeader>
          <div className="table-scroll">
            <table className="data-table">
              <thead className="summary-table-heading">
                <tr>
                  <th className="summary-heading-cell">交易日期</th>
                  <th className="summary-heading-cell">描述</th>
                  <th className="summary-heading-cell">本期归属日期</th>
                  <th className="summary-heading-amount">原金额</th>
                  <th className="summary-heading-amount">本期计入</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className="data-row">
                    <td className="summary-date-cell">{entry.date}</td>
                    <td className="summary-description-cell">
                      {entry.description}
                      <span className="summary-entry-note">#{entry.id}</span>
                    </td>
                    <td className="summary-date-cell">
                      {entry.firstDate === entry.lastDate
                        ? entry.firstDate
                        : `${entry.firstDate} 至 ${entry.lastDate}`}
                    </td>
                    <td className="summary-amount-cell">{money(entry.amount)}</td>
                    <td className="summary-total-cell">{money(entry.contributionCents / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

type DetailEntry = {
  id: number;
  date: string;
  description: string;
  amount: number;
  firstDate: string;
  lastDate: string;
  contributionCents: number;
};

function detailEntries(data: PeriodData, selection: DetailSelection) {
  const grouped = new Map<number, DetailEntry>();
  for (const entry of data.entries ?? []) {
    if (entry.bucket !== selection.bucket) continue;
    if ((entry.category || "") !== (selection.row.category || "")) continue;
    if (
      selection.level === "subcategory" &&
      (entry.subcategory || "") !== (selection.row.subcategory || "")
    )
      continue;

    const cents = Math.round(entry.contribution * 100);
    const group = grouped.get(entry.id);
    if (group) {
      group.contributionCents += cents;
      if (entry.allocation_date < group.firstDate) group.firstDate = entry.allocation_date;
      if (entry.allocation_date > group.lastDate) group.lastDate = entry.allocation_date;
    } else {
      grouped.set(entry.id, {
        id: entry.id,
        date: entry.date,
        description: entry.description,
        amount: entry.amount,
        firstDate: entry.allocation_date,
        lastDate: entry.allocation_date,
        contributionCents: cents,
      });
    }
  }
  return [...grouped.values()];
}

const categoryColors = ["#376ed2", "#4a9b9a", "#eaa64a", "#7a86c3", "#74a4d9", "#a080a3"];

function styleCategories(rows: BreakdownRow[]) {
  const positive = rows.reduce((sum, row) => sum + Math.max(0, row.total), 0);
  let position = 0;
  return rows.map((row, index) => {
    const color = categoryColors[index % categoryColors.length];
    const share = positive ? (Math.max(0, row.total) / positive) * 100 : 0;
    const segment = share ? `${color} ${position}% ${position + share}%` : null;
    position += share;
    return { row, color, share, segment };
  });
}

export function Breakdown({
  title,
  rows,
  onSelect,
  showRing = false,
}: {
  title: string;
  rows: BreakdownRow[];
  onSelect: (row: BreakdownRow) => void;
  showRing?: boolean;
}) {
  const totalCents = rows.reduce((sum, row) => sum + Math.round(row.total * 100), 0);
  const styled = styleCategories(rows);
  const ring = styled.flatMap(({ segment }) => (segment ? [segment] : [])).join(",");
  return (
    <div className="analysis-breakdown">
      <h3>{title}</h3>
      {!rows.length ? (
        <p className="empty-message">本期没有记录。</p>
      ) : (
        <div className={showRing ? "breakdown-with-ring" : undefined}>
          {showRing && (
            <div
              className="breakdown-ring"
              role="img"
              aria-label={`支出合计 ${money(totalCents / 100)}`}
              style={{ background: ring ? `conic-gradient(${ring})` : undefined }}
            >
              <div>
                <span>支出合计</span>
                <b>{money(totalCents / 100)}</b>
              </div>
            </div>
          )}
          <ul className="breakdown-list">
            {styled.map(({ row, color, share }) => (
              <li key={`${row.category}-${row.subcategory}`}>
                <button className="breakdown-link" onClick={() => onSelect(row)}>
                  <i aria-hidden="true" style={{ backgroundColor: color }} />
                  <span>{categoryLabel(row)}</span>
                  <span className="breakdown-amount">{money(row.total)}</span>
                  <span
                    className="breakdown-count"
                    title={showRing && row.total > 0 ? `${share.toFixed(1)}%` : undefined}
                  >
                    {row.count} 笔
                  </span>
                  <span className="breakdown-arrow" aria-hidden="true">
                    ↗
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
