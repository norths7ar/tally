import { Button, Callout, Flex, Text } from "@radix-ui/themes";
import { useSettingsEdit } from "./settings-edits";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";

export function SaveFooter({
  pending,
  busy = pending,
  dirty,
  error,
  saved,
  onReload,
  extraActions,
}: {
  pending: boolean;
  busy?: boolean;
  dirty: boolean;
  error: Error | null;
  saved: boolean;
  onReload: () => Promise<void>;
  extraActions?: ReactNode;
}) {
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState("");
  useSettingsEdit(dirty, busy || reloading);
  const conflict = error instanceof ApiError && error.status === 409;
  return (
    <div className="settings-save" data-unsaved={dirty || undefined}>
      {error && (
        <Callout.Root color="red" role="alert">
          <Callout.Text>
            {conflict
              ? "设置已在其他位置更新，当前修改尚未保存。请重新载入本组设置后编辑。"
              : error.message}
          </Callout.Text>
        </Callout.Root>
      )}
      <Flex align="center" gap="3" wrap="wrap">
        <Button type="submit" loading={pending} disabled={!dirty || busy || reloading}>
          保存设置
        </Button>
        {extraActions}
        {saved && !dirty && (
          <Text size="2" color="gray" role="status">
            已保存并生效
          </Text>
        )}
        {conflict && (
          <Button
            type="button"
            variant="soft"
            loading={reloading}
            onClick={async () => {
              setReloadError("");
              setReloading(true);
              try {
                await onReload();
              } catch (reason) {
                setReloadError(reason instanceof Error ? reason.message : "重新载入失败");
              } finally {
                setReloading(false);
              }
            }}
          >
            放弃本组修改并重新载入
          </Button>
        )}
      </Flex>
      {reloadError && (
        <Text size="2" color="red" role="alert">
          {reloadError}
        </Text>
      )}
    </div>
  );
}
