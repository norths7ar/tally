import { Feedback } from "@/components/form-fields";
import { CaptureRow } from "./capture-row";
import { LedgerPending } from "./ledger-pending";
import { useCapturePending } from "./use-capture-pending";
import "./pending-page.css";

export function PendingPage() {
  const pending = useCapturePending();
  return (
    <section className="page-stack pending-page">
      <header className="page-heading">
        <h1 className="page-title">待处理</h1>
      </header>
      <section className="page-stack" aria-labelledby="capture-review-title">
        <div className="page-heading">
          <h2 id="capture-review-title" className="section-title">
            待确认记录
          </h2>
          <div className="pending-meta">
            {Boolean(pending.data?.processing_count) && (
              <span className="help-text">{pending.data?.processing_count} 项整理中</span>
            )}
            {pending.data && <span className="pending-count">{pending.data.items.length}</span>}
          </div>
        </div>
        {pending.isPending ? (
          <p className="muted-text" role="status">
            正在读取…
          </p>
        ) : pending.isError ? (
          <Feedback error={pending.error} />
        ) : pending.data.items.length ? (
          <div className="capture-queue">
            {pending.data.items.map((item, index) => (
              <CaptureRow
                initiallyOpen={index === 0 && item.status === "review"}
                key={item.id}
                item={item}
              />
            ))}
          </div>
        ) : (
          <div className="pending-empty">暂无待确认记录。</div>
        )}
      </section>
      <LedgerPending />
    </section>
  );
}
