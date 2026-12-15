import { IconButton, Popover, Text, TextField } from "@radix-ui/themes";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, RefreshCw } from "lucide-react";
import { useId, useRef, useState, type Ref } from "react";
import { catalogOptions, type ModelConnection } from "./model-settings";

export function ModelPicker({
  connection,
  value,
  onChange,
  inputRef,
  error,
}: {
  connection?: ModelConnection;
  value: string;
  onChange: (value: string) => void;
  inputRef: Ref<HTMLInputElement>;
  error?: string;
}) {
  const catalog = useQuery(catalogOptions(connection));
  const anchor = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [active, setActive] = useState(-1);
  const models = (catalog.data?.models ?? []).filter((model) =>
    model.toLowerCase().includes(filter),
  );
  const expanded = open && models.length > 0;
  function close() {
    setOpen(false);
    setFilter("");
    setActive(-1);
  }
  function choose(model: string) {
    onChange(model);
    close();
  }
  return (
    <div className="settings-field">
      <div className="model-catalog">
        <Text as="label" htmlFor={id} size="2" weight="medium">
          模型 ID
        </Text>
        <IconButton
          type="button"
          size="1"
          variant="ghost"
          aria-label="刷新模型列表"
          title="刷新模型列表"
          disabled={!connection || catalog.isFetching}
          loading={catalog.isFetching}
          onClick={() => void catalog.refetch()}
        >
          <RefreshCw size={14} />
        </IconButton>
      </div>
      <Popover.Root
        open={expanded}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <Popover.Anchor virtualRef={anchor} />
        <div ref={anchor}>
          <TextField.Root
            id={id}
            ref={inputRef}
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? id + "-list" : undefined}
            aria-activedescendant={expanded && models[active] ? id + "-" + active : undefined}
            placeholder="搜索或输入模型 ID"
            value={value}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={close}
            onChange={(event) => {
              onChange(event.target.value);
              setFilter(event.target.value.trim().toLowerCase());
              setActive(-1);
              setOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter" && expanded && models[active]) {
                event.preventDefault();
                choose(models[active]);
              } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && models.length) {
                event.preventDefault();
                setOpen(true);
                const next =
                  event.key === "ArrowDown"
                    ? (active + 1) % models.length
                    : active <= 0
                      ? models.length - 1
                      : active - 1;
                setActive(next);
                requestAnimationFrame(() =>
                  document.getElementById(id + "-" + next)?.scrollIntoView({ block: "nearest" }),
                );
              }
            }}
          >
            <TextField.Slot side="right">
              <IconButton
                type="button"
                variant="ghost"
                color="gray"
                size="1"
                aria-label="显示模型列表"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (expanded) close();
                  else {
                    anchor.current?.querySelector("input")?.focus();
                    setFilter("");
                    setOpen(true);
                  }
                }}
              >
                <ChevronDown size={15} />
              </IconButton>
            </TextField.Slot>
          </TextField.Root>
        </div>
        <Popover.Content
          className="model-options"
          size="1"
          sideOffset={4}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (event.target instanceof Node && anchor.current?.contains(event.target))
              event.preventDefault();
          }}
          onMouseDown={(event) => event.preventDefault()}
        >
          <div id={id + "-list"} role="listbox" aria-label="可用模型">
            {models.map((model, index) => (
              <div
                role="option"
                id={id + "-" + index}
                key={model}
                aria-selected={value === model}
                data-active={index === active || undefined}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(model)}
              >
                {model}
              </div>
            ))}
          </div>
        </Popover.Content>
      </Popover.Root>
      {error && (
        <Text size="1" color="red" role="alert">
          {error}
        </Text>
      )}
      {catalog.isError ? (
        <Text size="1" color="amber" role="status">
          列表加载失败，可手动输入或刷新。
        </Text>
      ) : (
        catalog.data?.models.length === 0 && (
          <Text size="1" color="gray" role="status">
            连接未返回模型，可手动输入。
          </Text>
        )
      )}
    </div>
  );
}
