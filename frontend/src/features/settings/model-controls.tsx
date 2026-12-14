import { AlertDialog, Button, Callout, Dialog, Flex, Text } from "@radix-ui/themes";
import type { ReactNode } from "react";

export function ModelDialog({
  title,
  description,
  children,
  busy,
  onClose,
}: {
  title: string;
  description: string;
  children: ReactNode;
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <Dialog.Content maxWidth="640px" className="settings-model-dialog">
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Description size="2" color="gray">
          {description}
        </Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Root>
  );
}

export function ModelEntry({
  name,
  detail,
  blocked,
  pending,
  children,
  onEdit,
  onDelete,
}: {
  name: string;
  detail: string;
  blocked?: string;
  pending: boolean;
  children?: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="model-settings-entry">
      <Flex direction="column" gap="1" minWidth="0">
        <Flex align="center" gap="2" wrap="wrap">
          <Text weight="medium">{name}</Text>
          {children}
        </Flex>
        <Text size="2" color="gray">
          {detail}
        </Text>
        {blocked && (
          <Text size="1" color="gray">
            {blocked}
          </Text>
        )}
      </Flex>
      <Flex gap="2" align="center">
        <Button
          type="button"
          size="2"
          variant="soft"
          onClick={onEdit}
          disabled={pending}
          aria-label={`编辑 ${name}`}
        >
          编辑
        </Button>
        <AlertDialog.Root>
          <AlertDialog.Trigger>
            <Button
              type="button"
              size="2"
              variant="ghost"
              color="red"
              disabled={Boolean(blocked) || pending}
              aria-label={`删除 ${name}`}
            >
              删除
            </Button>
          </AlertDialog.Trigger>
          <AlertDialog.Content maxWidth="420px">
            <AlertDialog.Title>删除「{name}」？</AlertDialog.Title>
            <AlertDialog.Description size="2">删除后需要重新添加才能使用。</AlertDialog.Description>
            <Flex gap="3" mt="4" justify="end">
              <AlertDialog.Cancel>
                <Button variant="soft" color="gray">
                  取消
                </Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action>
                <Button color="red" onClick={onDelete}>
                  删除
                </Button>
              </AlertDialog.Action>
            </Flex>
          </AlertDialog.Content>
        </AlertDialog.Root>
      </Flex>
    </li>
  );
}

export function ModelError({ error }: { error: Error | null }) {
  return (
    error && (
      <Callout.Root color="red" role="alert">
        <Callout.Text>{error.message}</Callout.Text>
      </Callout.Root>
    )
  );
}
