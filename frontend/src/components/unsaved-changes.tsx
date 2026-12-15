import { AlertDialog, Button, Flex, Text } from "@radix-ui/themes";

import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";

function useBeforeUnloadWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [active]);
}

type Props = {
  dirty: boolean;
  busy?: boolean;
  onSave?: () => Promise<unknown>;
};

export function UnsavedChanges({ dirty, busy = false, onSave }: Props) {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const pending = busy || saving;
  const protect = dirty || pending;
  const blocker = useBlocker(protect);
  useBeforeUnloadWarning(protect);

  if (blocker.state !== "blocked") return null;
  function stay() {
    if (saving) return;
    setFailure("");
    blocker.reset?.();
  }
  async function saveAndLeave() {
    if (!onSave || pending) return;
    setSaving(true);
    setFailure("");
    try {
      await onSave();
      blocker.proceed?.();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "保存失败，请继续编辑后重试。");
    } finally {
      setSaving(false);
    }
  }
  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open) stay();
      }}
    >
      <AlertDialog.Content maxWidth="420px">
        <AlertDialog.Title size="5">
          {pending ? "正在处理更改…" : dirty ? "有未保存的更改" : "更改已保存"}
        </AlertDialog.Title>
        <AlertDialog.Description size="2" color="gray">
          {pending ? "请等待操作完成。" : dirty ? "直接离开会丢失本次修改。" : "现在可以离开此页。"}
        </AlertDialog.Description>
        {failure && (
          <Text as="p" role="alert" color="red" size="2">
            {failure}
          </Text>
        )}
        <Flex gap="3" justify="end" mt="5" wrap="wrap">
          <AlertDialog.Cancel>
            <Button variant="soft" disabled={saving}>
              继续编辑
            </Button>
          </AlertDialog.Cancel>
          <Button
            variant={dirty ? "ghost" : "solid"}
            color={dirty ? "red" : "blue"}
            disabled={pending}
            onClick={blocker.proceed}
          >
            {dirty ? "放弃修改" : "离开"}
          </Button>
          {dirty && onSave && (
            <Button loading={saving} disabled={pending} onClick={saveAndLeave}>
              保存并离开
            </Button>
          )}
        </Flex>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
}
