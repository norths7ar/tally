import { keys } from "@/api/query-keys";
import { Button, Callout, Heading, Text } from "@radix-ui/themes";
import { useQuery } from "@tanstack/react-query";
import { UnsavedChanges } from "@/components/unsaved-changes";
import { SettingsEdits } from "./settings-edits";
import { useCallback, useState } from "react";
import { settingsApi } from "@/api/client";
import { ModelAssignmentSection } from "./model-assignment-section";
import { ModelConnectionsSection } from "./model-connections-section";
import { PromptsSection } from "./prompts-section";
import { RecordConfidenceSection, RecordsSection } from "./records-section";

import "./settings-page.css";

const sections = [
  ["models", "模型"],
  ["records", "记录选项"],
  ["prompts", "提示词"],
] as const;

export function SettingsPage() {
  const [edits, setEdits] = useState<Record<string, "busy" | "dirty">>({});
  const report = useCallback(
    (id: string, state?: "busy" | "dirty") =>
      setEdits((prev) => {
        const next = { ...prev };
        if (state) next[id] = state;
        else delete next[id];
        return next;
      }),
    [],
  );
  const [section, setSection] = useState<(typeof sections)[number][0]>("models");
  const settings = useQuery({
    queryKey: keys.settings,
    queryFn: settingsApi.get,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  return (
    <div className="settings-page">
      <header className="settings-heading">
        <Heading as="h1" className="page-title" size="7">
          设置
        </Heading>
      </header>
      {settings.isPending && (
        <Text color="gray" role="status">
          正在载入设置…
        </Text>
      )}
      {settings.isError && (
        <Callout.Root color="red" role="alert">
          <Callout.Text>{settings.error.message}</Callout.Text>
          <Button variant="soft" onClick={() => void settings.refetch()}>
            重新载入
          </Button>
        </Callout.Root>
      )}
      {settings.data && (
        <>
          <nav className="settings-navigation" aria-label="设置分组">
            {sections.map(([id, label]) => (
              <button
                type="button"
                key={id}
                aria-current={section === id ? "page" : undefined}
                aria-controls={`settings-panel-${id}`}
                onClick={() => setSection(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          <UnsavedChanges
            dirty={Object.keys(edits).length > 0}
            busy={Object.values(edits).includes("busy")}
          />
          <SettingsEdits.Provider value={report}>
            <div className="settings-content">
              <div
                id="settings-panel-models"
                hidden={section !== "models"}
                className="settings-panel"
              >
                <ModelAssignmentSection settings={settings.data} />
                <ModelConnectionsSection settings={settings.data} />
              </div>
              <div
                id="settings-panel-records"
                hidden={section !== "records"}
                className="settings-panel"
              >
                <RecordsSection settings={settings.data} />
                <RecordConfidenceSection settings={settings.data} />
              </div>
              <div id="settings-panel-prompts" hidden={section !== "prompts"}>
                <PromptsSection settings={settings.data} />
              </div>
            </div>
          </SettingsEdits.Provider>
        </>
      )}
    </div>
  );
}
