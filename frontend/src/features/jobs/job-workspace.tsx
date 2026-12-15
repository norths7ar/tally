import { IconButton } from "@radix-ui/themes";
import { GripVertical, Maximize2, Minimize2 } from "lucide-react";
import { useRef, useState, type CSSProperties, type Key, type ReactNode } from "react";

type Pane = { title: string; content: ReactNode; actions?: ReactNode; contentKey?: Key };
type Side = "left" | "right";

export function JobWorkspace({
  left,
  right,
  initial = 45,
  mobilePane,
}: {
  left: Pane;
  right: Pane;
  initial?: number;
  mobilePane?: Side;
}) {
  const [width, setWidth] = useState(initial);
  const [expanded, setExpanded] = useState<Side | null>(null);
  const [dragging, setDragging] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const minWidth = 28;
  const maxWidth = 72;

  function resize(value: number) {
    setWidth(Math.min(maxWidth, Math.max(minWidth, Math.round(value))));
  }

  function pane(side: Side, { title, content, actions, contentKey }: Pane) {
    const isExpanded = expanded === side;
    const Expand = isExpanded ? Minimize2 : Maximize2;
    const label = isExpanded ? "还原分栏" : `展开${title}`;
    return (
      <section
        className="jobs-pane"
        aria-label={title}
        data-side={side}
        data-collapsed={expanded !== null && !isExpanded}
      >
        <div className="jobs-pane-heading">
          <h2>{title}</h2>
          <div className="jobs-pane-actions">
            {actions}
            <IconButton
              className="jobs-expand-pane"
              type="button"
              size="2"
              variant="ghost"
              aria-label={label}
              title={label}
              onClick={() => setExpanded(isExpanded ? null : side)}
            >
              <Expand size={16} />
            </IconButton>
          </div>
        </div>
        <div className="jobs-pane-content" key={contentKey}>
          {content}
        </div>
      </section>
    );
  }

  return (
    <div
      ref={frame}
      className="jobs-workspace"
      data-expanded={expanded ?? undefined}
      data-mobile-pane={mobilePane}
      data-dragging={dragging}
      style={{ "--jobs-left": `${width}fr`, "--jobs-right": `${100 - width}fr` } as CSSProperties}
    >
      {pane("left", left)}
      <div
        className="jobs-divider"
        role="separator"
        aria-label="调整分栏宽度"
        aria-orientation="vertical"
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={width}
        tabIndex={0}
        inert={expanded !== null}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const rect = frame.current?.getBoundingClientRect();
          if (rect?.width) resize(((event.clientX - rect.left) / rect.width) * 100);
        }}
        onLostPointerCapture={() => setDragging(false)}
        onKeyDown={(event) => {
          const next = {
            ArrowLeft: width - 2,
            ArrowRight: width + 2,
            Home: minWidth,
            End: maxWidth,
          };
          if (!Object.hasOwn(next, event.key)) return;
          event.preventDefault();
          const key = event.key as keyof typeof next;
          resize(next[key]);
        }}
      >
        <GripVertical size={16} aria-hidden="true" />
      </div>
      {pane("right", right)}
    </div>
  );
}
