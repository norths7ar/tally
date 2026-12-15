import { Field } from "@/components/form-fields";
import { Button } from "@radix-ui/themes";
import { useState } from "react";

import { Input } from "@/components/ui/input";

import "./coverage-fields.css";

const dayMs = 86_400_000;

function dayCount(start: string, end: string): number | "" {
  const count = (Date.parse(end) - Date.parse(start)) / dayMs + 1;
  return Number.isInteger(count) && count > 0 ? count : "";
}

function inclusiveEnd(start: string, days: number): string {
  if (!Number.isInteger(days) || days < 1) return "";
  const date = new Date(Date.parse(start) + (days - 1) * dayMs);
  return Number.isFinite(date.getTime()) && date.getUTCFullYear() <= 9999
    ? date.toISOString().slice(0, 10)
    : "";
}

export function CoverageFields({
  start,
  end,
  paymentDate,
  onChange,
}: {
  start: string;
  end: string;
  paymentDate: string;
  onChange: (start: string, end: string) => void;
}) {
  const [resetKey, setResetKey] = useState(0);
  const [duration, setDuration] = useState<string | null>(null);
  const [open, setOpen] = useState(Boolean(start || end));
  const durationDays = duration ?? dayCount(start, end);

  return (
    <details
      className="manual-options coverage-period"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      onInvalid={(event) => {
        setOpen(true);
        const outer = event.currentTarget.parentElement?.closest("details");
        if (outer) outer.open = true;
      }}
    >
      <summary>
        生效期
        {start && end && (
          <small>
            {start} 至 {end}
          </small>
        )}
      </summary>
      <div className="form-stack">
        <div className="paired-fields">
          <Field label="生效开始日">
            <Input
              type="date"
              allowPartial
              resetKey={resetKey}
              value={start}
              required={Boolean(end || duration)}
              onChange={(event) => {
                const value = event.target.value;
                onChange(value, duration && value ? inclusiveEnd(value, Number(duration)) : end);
              }}
            />
          </Field>
          <Field label="生效结束日">
            <Input
              type="date"
              allowPartial
              resetKey={resetKey}
              value={end}
              required={Boolean(start)}
              min={start || undefined}
              onChange={(event) => {
                setDuration(null);
                onChange(start, event.target.value);
              }}
            />
          </Field>
        </div>
        <div className="coverage-shortcuts">
          <Field label="生效天数">
            <Input
              type="number"
              min="1"
              step="1"
              value={durationDays}
              onChange={(event) => {
                const value = event.target.value;
                const anchor = start || paymentDate;
                setDuration(value || null);
                onChange(anchor, inclusiveEnd(anchor, Number(value)));
              }}
            />
          </Field>
          <Button
            type="button"
            size="1"
            variant="ghost"
            disabled={!start && !end && !duration}
            onClick={() => {
              setDuration(null);
              setResetKey((key) => key + 1);
              onChange("", "");
            }}
          >
            清除
          </Button>
        </div>
      </div>
    </details>
  );
}
