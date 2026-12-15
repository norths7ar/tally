import { IconButton, Text, TextField } from "@radix-ui/themes";
import { Check, Trash2, X } from "lucide-react";
import { useState } from "react";

export function EditableLabel({
  value,
  onChange,
  onDelete,
  label,
  error,
  category = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onDelete: () => void;
  label: string;
  error?: string;
  category?: boolean;
}) {
  const [editing, setEditing] = useState(!value);
  const [original, setOriginal] = useState(value);
  const [empty, setEmpty] = useState(false);
  const finish = () => {
    if (!value.trim()) {
      setEmpty(true);
      return;
    }
    onChange(value.trim());
    setEmpty(false);
    setEditing(false);
  };
  const cancel = () => {
    if (!original) {
      onDelete();
      return;
    }
    onChange(original);
    setEmpty(false);
    setEditing(false);
  };
  return (
    <div className={category ? "settings-name-editor" : "settings-chip-editor"}>
      {editing ? (
        <div className="settings-inline-edit">
          <TextField.Root
            autoFocus
            aria-label={label}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setEmpty(false);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                finish();
              }
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                cancel();
              }
            }}
          />
          <IconButton
            type="button"
            size="1"
            variant="soft"
            aria-label={`确认${label}`}
            onClick={finish}
          >
            <Check size={14} />
          </IconButton>
          <IconButton
            type="button"
            size="1"
            variant="ghost"
            aria-label={`取消编辑${label}`}
            onClick={cancel}
          >
            <X size={14} />
          </IconButton>
          <IconButton
            type="button"
            size="1"
            variant="ghost"
            color="red"
            aria-label={`删除${label}`}
            onClick={onDelete}
          >
            <Trash2 size={14} />
          </IconButton>
        </div>
      ) : (
        <button
          type="button"
          className={category ? "settings-category-name" : "settings-chip"}
          aria-label={`编辑${label}：${value}`}
          onClick={() => {
            setOriginal(value);
            setEditing(true);
          }}
        >
          {value}
        </button>
      )}
      {(error || empty) && (
        <Text size="1" color="red" role="alert">
          {empty ? "名称不能为空" : error}
        </Text>
      )}
    </div>
  );
}
