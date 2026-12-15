import { Dialog as ThemeDialog, IconButton } from "@radix-ui/themes";
import { X } from "lucide-react";
import type { ComponentProps } from "react";

import { UnsavedChanges } from "@/components/unsaved-changes";
import { cn } from "@/lib/utils";

export const Dialog = ThemeDialog.Root;
export const DialogTrigger = ThemeDialog.Trigger;

export function DialogContent({
  className,
  children,
  layout = "side",
  dirty = false,
  busy = false,
  onSaveBeforeLeave,
  onInteractOutside,
  onEscapeKeyDown,
  ...props
}: ComponentProps<typeof ThemeDialog.Content> & {
  layout?: "side" | "center";
  dirty?: boolean;
  busy?: boolean;
  onSaveBeforeLeave?: () => Promise<unknown>;
}) {
  return (
    <ThemeDialog.Content
      onInteractOutside={(event) => {
        if (dirty || busy) event.preventDefault();
        onInteractOutside?.(event);
      }}
      onEscapeKeyDown={(event) => {
        if (busy) event.preventDefault();
        onEscapeKeyDown?.(event);
      }}
      className={cn(
        "editor-dialog",
        layout === "side" ? "editor-dialog-side" : "editor-dialog-center",
        className,
      )}
      {...props}
    >
      {(dirty || busy) && <UnsavedChanges dirty={dirty} busy={busy} onSave={onSaveBeforeLeave} />}
      {children}
      <ThemeDialog.Close>
        <IconButton
          disabled={busy}
          className="editor-dialog-close"
          variant="ghost"
          color="gray"
          aria-label="关闭"
        >
          <X size={18} />
        </IconButton>
      </ThemeDialog.Close>
    </ThemeDialog.Content>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("editor-dialog-header", className)} {...props} />;
}
export function DialogTitle(props: ComponentProps<typeof ThemeDialog.Title>) {
  return <ThemeDialog.Title size="5" {...props} />;
}
export function DialogDescription(props: ComponentProps<typeof ThemeDialog.Description>) {
  return <ThemeDialog.Description size="2" color="gray" {...props} />;
}
