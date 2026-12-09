import { request, requestResponse } from "./client";
import type { components, paths } from "./schema";

type Schemas = components["schemas"];
type JobProfile = Schemas["Profile"];
export type JobFields = Schemas["JobFields"];
export type JobDetail = Schemas["JobDetail"];
export type JobSummary = Schemas["JobSummary"];
export type JobAnalysis = Schemas["Analysis"];
export type EncounterInput = Schemas["EncounterInput"];
export type JobIntake = Schemas["Intake"];
export type IntakeCreate = Schemas["IntakeCreate"];
export type IntakeSave = Schemas["IntakeSave"];
export type JobFilters = NonNullable<paths["/api/jobs"]["get"]["parameters"]["query"]>;

type QuestionStreamEvent = Schemas["QuestionStreamEvent"];

async function ask(
  id: number,
  body: Schemas["QuestionRequest"],
  onEvent: (event: QuestionStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await requestResponse(`/api/jobs/${id}/questions`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!response.body) throw new Error("无法读取回复，请重试");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data: string[] = [];
  let completed = false;
  function line(value: string) {
    if (value.endsWith("\r")) value = value.slice(0, -1);
    if (value.startsWith("data:")) data.push(value.slice(5).trimStart());
    if (value !== "" || !data.length) return;
    const event = JSON.parse(data.join("\n")) as QuestionStreamEvent;
    data = [];
    if (event.type === "error") throw new Error(event.message);
    onEvent(event);
    if (event.type === "completed") completed = true;
  }
  try {
    while (!completed) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        line(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
      }
      if (done) {
        if (buffer) line(buffer);
        line("");
        if (!completed) throw new Error("回复连接中断，可重试获取完整回答");
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function write<T>(path: string, method: "POST" | "PUT" | "PATCH", body: unknown) {
  return request<T>(`/api/jobs${path}`, { method, body: JSON.stringify(body) });
}

export const jobsApi = {
  list: (filters: JobFilters) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value === null || value === undefined) continue;
      const text = String(value).trim();
      if (text) query.set(key, text);
    }
    return request<JobSummary[]>(`/api/jobs${query.size ? `?${query}` : ""}`);
  },
  detail: (id: number) => request<JobDetail>(`/api/jobs/${id}`),
  update: (id: number, body: Schemas["JobUpdate"]) => write<JobDetail>(`/${id}`, "PATCH", body),
  intakes: () => request<JobIntake[]>("/api/jobs/intakes"),
  intake: (id: number) => request<JobIntake>(`/api/jobs/intakes/${id}`),
  discardIntake: (id: number) => request<void>(`/api/jobs/intakes/${id}`, { method: "DELETE" }),
  prepare: (body: IntakeCreate) => write<JobIntake>("/intakes", "POST", body),
  retryIntake: (id: number) =>
    request<JobIntake>(`/api/jobs/intakes/${id}/retry`, { method: "POST" }),
  saveIntake: (id: number, body: IntakeSave) =>
    write<JobDetail>(`/intakes/${id}/save`, "POST", body),
  analyze: (id: number, body: Schemas["AnalysisRequest"]) =>
    write<JobDetail>(`/${id}/analysis`, "POST", body),
  ask,
  context: (id: number) => request<Schemas["Context"]>(`/api/jobs/${id}/context`),
  profile: () => request<JobProfile>("/api/jobs/profile"),
  saveProfile: (body: Schemas["ProfileWrite"]) => write<JobProfile>("/profile", "PUT", body),
  previewDocx: (file: File) =>
    request<Schemas["DocxPreview"]>(
      `/api/jobs/profile/docx?${new URLSearchParams({ filename: file.name })}`,
      {
        method: "POST",
        body: file,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
      },
    ),
};
