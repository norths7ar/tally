import { Button, Flex, Text } from "@radix-ui/themes";
import { Plus } from "lucide-react";
import { Controller, useFieldArray, type UseFormReturn } from "react-hook-form";
import { EditableLabel } from "./editable-label";
import { categoryTypes, type RecordFormValues, type CategoryType } from "./record-options";

type RecordForm = UseFormReturn<RecordFormValues>;
export function RecordOptionFields({ form }: { form: RecordForm }) {
  return (
    <>
      {categoryTypes.map((type) => (
        <CategoryRows key={type} type={type} form={form} />
      ))}
      <LabelRows name="meal_types" label="餐顿标签" form={form} />
    </>
  );
}

function LabelRows({
  name,
  label,
  form,
}: {
  name: "meal_types" | `${CategoryType}.${number}.children`;
  label: string;
  form: RecordForm;
}) {
  const rows = useFieldArray({ control: form.control, name });
  return (
    <div className="settings-labels">
      {name === "meal_types" && (
        <Text size="2" weight="medium">
          {label}
        </Text>
      )}
      <div className="settings-label-list">
        {rows.fields.map((row, index) => {
          const fieldName = `${name}.${index}.value` as const;

          return (
            <Controller
              key={row.id}
              control={form.control}
              name={fieldName}
              render={({ field, fieldState }) => (
                <EditableLabel
                  value={field.value}
                  onChange={field.onChange}
                  onDelete={() => rows.remove(index)}
                  label={`${label} ${index + 1}`}
                  error={fieldState.error?.message}
                />
              )}
            />
          );
        })}
        <button
          className="settings-add-label"
          type="button"
          aria-label={`添加${label}`}
          onClick={() => rows.append({ value: "" })}
        >
          <Plus size={14} />
          添加
        </button>
      </div>
    </div>
  );
}

function CategoryRows({ type, form }: { type: CategoryType; form: RecordForm }) {
  const rows = useFieldArray({ control: form.control, name: type });
  return (
    <details
      className="settings-categories"
      open={type === "支出" || Boolean(form.formState.errors[type])}
    >
      <summary>
        {type}分类 <span>{rows.fields.length}</span>
      </summary>
      <Flex align="center" justify="end" gap="3">
        <Button
          type="button"
          size="1"
          variant="soft"
          onClick={() => rows.append({ name: "", children: [] })}
        >
          <Plus size={14} />
          添加分类
        </Button>
      </Flex>
      {rows.fields.length === 0 && (
        <Text size="2" color="gray">
          暂无分类，可添加新的分类。
        </Text>
      )}
      {rows.fields.map((row, index) => (
        <div className="settings-category-row" key={row.id}>
          <Controller
            control={form.control}
            name={`${type}.${index}.name`}
            render={({ field, fieldState }) => (
              <EditableLabel
                category
                value={field.value}
                onChange={field.onChange}
                onDelete={() => rows.remove(index)}
                label={`${type}分类 ${index + 1}`}
                error={fieldState.error?.message}
              />
            )}
          />
          <LabelRows
            key={`${type}.${index}.children`}
            name={`${type}.${index}.children`}
            label="子分类"
            form={form}
          />
        </div>
      ))}
    </details>
  );
}
