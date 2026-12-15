import { Select, Text } from "@radix-ui/themes";
import { useState } from "react";
import type { JobDetail, JobIntake } from "@/api/jobs";
export function useJobSource(job: JobDetail | null | undefined, currentIntake: JobIntake | null) {
  const evaluatedJobId = job?.id ?? null;
  const [sourceVersion, setSourceVersion] = useState<{ jobId: number; index: number }>();

  const encounters = job?.encounters ?? [];
  const wantedIndex = sourceVersion?.jobId === evaluatedJobId ? sourceVersion.index : 0;
  const sourceIndex = encounters[wantedIndex] ? wantedIndex : 0;
  const encounter = encounters[sourceIndex] ?? encounters[0] ?? currentIntake?.encounter;
  return {
    title: "JD 原文",
    contentKey: `${evaluatedJobId}-${currentIntake?.id}-${sourceIndex}`,
    actions:
      job && encounters.length > 1 ? (
        <Select.Root
          size="1"
          value={String(sourceIndex)}
          onValueChange={(index) => {
            if (evaluatedJobId !== null)
              setSourceVersion({ jobId: evaluatedJobId, index: Number(index) });
          }}
        >
          <Select.Trigger aria-label="原文版本" />
          <Select.Content>
            {encounters.map((item, index) => (
              <Select.Item key={item.id} value={String(index)}>
                {item.date} · {item.platform}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      ) : (
        encounter && (
          <Text color="gray" size="1">
            {[encounter.date, encounter.platform].filter(Boolean).join(" · ")}
          </Text>
        )
      ),
    content: (
      <div className="jobs-source-reader">
        {encounter?.raw_jd || (
          <Text color="gray" size="2">
            暂无 JD 原文
          </Text>
        )}
      </div>
    ),
  };
}
