import { Button, Flex } from "@radix-ui/themes";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { jobsApi, type JobDetail, type JobFilters, type JobIntake } from "@/api/jobs";
import { cn } from "@/lib/utils";
import { JobDetailPanel } from "./job-detail";
import { JobError } from "./job-fields";
import { JobEvaluateWorkspace } from "./job-intake";
import { JobList } from "./job-list";
import { createComposeDraft, JOB_POLL_INTERVAL, type ComposeDraft } from "./job-options";
import { JobProfilePanel } from "./job-profile";
import { useJobDetail } from "./use-job-detail";
import "./jobs-page.css";

type JobsView = "evaluate" | "library" | "profile";
const titles = { evaluate: "评估 JD", library: "岗位库", profile: "求职资料" };

export function JobsPage() {
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { view } = useParams();
  const legacy = params.get("tab");
  const activeView: JobsView = view === "library" || view === "profile" ? view : "evaluate";

  const [filters, setFilters] = useState<JobFilters>({});
  const [selected, setSelected] = useState<number | null>(() => {
    const id = Number(params.get("job"));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  });
  const [showListOnMobile, setShowListOnMobile] = useState(false);

  const [composeDraft, setComposeDraft] = useState<ComposeDraft>(createComposeDraft);
  const [activeIntake, setActiveIntake] = useState<JobIntake | null>(null);
  const [evaluatedJobId, setEvaluatedJobId] = useState<number | null>(null);

  function openView(nextView: JobsView, jobId?: number) {
    const next = new URLSearchParams(params);
    next.delete("tab");
    if (jobId !== undefined) next.set("job", String(jobId));
    navigate({ pathname: `/jobs/${nextView}`, search: next.toString() });
  }

  const jobs = useQuery({
    queryKey: ["jobs", "list", filters],
    queryFn: () => jobsApi.list(filters),
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state: { data } }) =>
      data?.some((item) => item.analysis_status === "pending") ? JOB_POLL_INTERVAL : false,
  });

  const intakes = useQuery({
    queryKey: ["jobs", "intakes"],
    queryFn: jobsApi.intakes,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state: { data } }) =>
      data?.some((item) => item.status === "pending") ? JOB_POLL_INTERVAL : false,
  });

  const requestedId = Number(params.get("job"));
  const detailId =
    (Number.isSafeInteger(requestedId) && requestedId > 0 ? requestedId : selected) ??
    jobs.data?.[0]?.id ??
    null;

  const detail = useJobDetail(detailId, activeView === "library");

  function receiveJob(value: JobDetail) {
    queryClient.setQueryData(["jobs", "detail", value.id], value);
    void queryClient.invalidateQueries({ queryKey: ["jobs", "list"] });
  }

  function receiveEvaluated(value: JobDetail) {
    receiveJob(value);
    setSelected(value.id);
    setActiveIntake(null);
    setEvaluatedJobId(value.id);
  }

  function refreshIntakes() {
    void queryClient.invalidateQueries({ queryKey: ["jobs", "intakes"] });
  }

  function removeIntake(id: number) {
    setActiveIntake((current) => (current?.id === id ? null : current));
    queryClient.setQueryData<JobIntake[]>(["jobs", "intakes"], (list) =>
      list?.filter((item) => item.id !== id),
    );
    refreshIntakes();
  }

  if (!view || legacy !== null || !["evaluate", "library", "profile"].includes(view)) {
    const target = legacy === "library" || legacy === "profile" ? legacy : activeView;
    const next = new URLSearchParams(params);
    next.delete("tab");
    return <Navigate to={{ pathname: `/jobs/${target}`, search: next.toString() }} replace />;
  }

  return (
    <section className="page-stack jobs-page">
      <header className="page-heading">
        <h1 className="page-title">{titles[activeView]}</h1>
        {activeView === "evaluate" && Boolean(intakes.data?.length) && (
          <span className="help-text">{intakes.data?.length} 项收集记录</span>
        )}
      </header>

      {activeView === "evaluate" && (
        <JobEvaluateWorkspace
          draft={composeDraft}
          setDraft={setComposeDraft}
          activeIntake={activeIntake}
          evaluatedJobId={evaluatedJobId}
          intakes={intakes.data}
          intakesError={intakes.error}
          onRetryIntakes={() => void intakes.refetch()}
          onSelectIntake={(intake) => {
            setEvaluatedJobId(null);
            setActiveIntake(intake);
          }}
          onClearIntake={() => setActiveIntake(null)}
          onEvaluated={receiveEvaluated}
          onResetEvaluation={() => {
            setEvaluatedJobId(null);
            setActiveIntake(null);
          }}
          onUpdateJob={receiveJob}
          onChangeIntakes={refreshIntakes}
          onDiscardIntake={removeIntake}
          onOpenProfile={() => openView("profile")}
          onOpenLibrary={(jobId) => {
            setSelected(jobId);
            setShowListOnMobile(false);
            openView("library", jobId);
          }}
        />
      )}

      {activeView === "library" && (
        <div
          className={cn(
            "jobs-workspace",
            detailId !== null && !showListOnMobile && "jobs-workspace-selected",
          )}
        >
          <JobList
            filters={filters}
            setFilters={setFilters}
            selected={detailId}
            onSelect={(id) => {
              setSelected(id);
              openView("library", id);
              setShowListOnMobile(false);
            }}
            jobs={jobs.data}
            pending={jobs.isPending}
            error={jobs.error}
            onRetry={() => void jobs.refetch()}
          />
          <div className="jobs-detail-area">
            {detailId === null ? (
              <div className="empty-panel">
                还没有已保存的岗位，可以在「评估 JD」中贴入第一份岗位信息。
              </div>
            ) : (
              <>
                <Button
                  className="jobs-back"
                  size="2"
                  variant="ghost"
                  onClick={() => setShowListOnMobile(true)}
                >
                  返回岗位列表
                </Button>
                {detail.isPending && (
                  <p className="loading-message" role="status">
                    正在读取岗位…
                  </p>
                )}
                {detail.isError && (
                  <Flex align="center" gap="2" wrap="wrap">
                    <JobError error={detail.error} />
                    <Button size="1" variant="soft" onClick={() => void detail.refetch()}>
                      重试
                    </Button>
                  </Flex>
                )}
                {detail.data && (
                  <JobDetailPanel key={detail.data.id} job={detail.data} onUpdate={receiveJob} />
                )}
              </>
            )}
          </div>
        </div>
      )}

      {activeView === "profile" && <JobProfilePanel />}
    </section>
  );
}
