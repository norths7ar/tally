import { Text } from "@radix-ui/themes";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const selectClass = "form-select";

export const textareaClass = "form-textarea";

export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("form-field", className)}>
      <Text size="2" weight="medium">
        {label}
      </Text>
      {children}
      {hint && (
        <Text size="1" weight="regular" color="gray">
          {hint}
        </Text>
      )}
      {error && (
        <Text size="1" color="red" role="alert">
          {error}
        </Text>
      )}
    </label>
  );
}

export function Feedback({ message, error }: { message?: string; error?: Error | null }) {
  return (
    <>
      {message && (
        <p role="status" className="feedback-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="feedback-error">
          {error.message}
        </p>
      )}
    </>
  );
}
