import { keys } from "@/api/query-keys";
import { jobKeys } from "./job-keys";
import { Button, Flex } from "@radix-ui/themes";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { jobsApi, type JobDetail, type JobFilters } from "@/api/jobs";
import type { EvaluationStage } from "./use-job-evaluation";
import { JobDetailPanel } from "./job-detail";
import { JobError } from "./job-fields";
import { JobEvaluateWorkspace } from "./job-intake";
import { JobList } from "./job-list";
import { JOB_POLL_INTERVAL } from "./job-options";
import { JobProfilePanel } from "./job-profile";
import { JobWorkspace } from "./job-workspace";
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

  const [stage, change] = useState<EvaluationStage>({ kind: "compose" });
  function openView(nextView: JobsView, jobId?: number) {
    const next = new URLSearchParams(params);
    next.delete("tab");
    if (jobId !== undefined) next.set("job", String(jobId));
    else next.delete("job");
    navigate({ pathname: `/jobs/${nextView}`, search: next.toString() });
  }

  const jobs = useQuery({
    queryKey: jobKeys.list(filters),
    queryFn: () => jobsApi.list(filters),
    enabled: activeView === "library",
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state: { data } }) =>
      data?.some((item) => item.analysis_status === "pending") ? JOB_POLL_INTERVAL : false,
  });

  const requestedId = Number(params.get("job"));
  const linkedJobId = Number.isSafeInteger(requestedId) && requestedId > 0 ? requestedId : null;
  const detailId = linkedJobId ?? selected ?? jobs.data?.[0]?.id ?? null;

  const detail = useJobDetail(detailId, activeView === "library");

  function receiveJob(value: JobDetail) {
    queryClient.setQueryData(jobKeys.detail(value.id), value);
    void queryClient.invalidateQueries({ queryKey: jobKeys.lists });
    void queryClient.invalidateQueries({ queryKey: keys.summary });
  }

  function receiveEvaluated(value: JobDetail) {
    receiveJob(value);
    setSelected(value.id);
  }

  if (activeView === "evaluate" && linkedJobId !== null) {
    return <Navigate to={"/jobs/library?job=" + linkedJobId} replace />;
  }
  if (!view || legacy !== null || !["evaluate", "library", "profile"].includes(view)) {
    const target = legacy === "library" || legacy === "profile" ? legacy : activeView;
    const next = new URLSearchParams(params);
    next.delete("tab");
    return <Navigate to={{ pathname: `/jobs/${target}`, search: next.toString() }} replace />;
  }

  return (
    <section className="page-stack jobs-page" data-jobs-view={activeView}>
      <header className="page-heading">
        <h1 className="page-title">{titles[activeView]}</h1>
        {activeView === "evaluate" && (
          <Button size="2" variant="ghost" onClick={() => openView("profile")}>
            求职资料 <ArrowUpRight size={14} />
          </Button>
        )}
        {activeView === "library" && (
          <Button
            size="2"
            variant="ghost"
            onClick={() => {
              change({ kind: "compose" });
              openView("evaluate");
            }}
          >
            评估 JD <ArrowUpRight size={14} />
          </Button>
        )}
      </header>

      {activeView === "evaluate" && (
        <JobEvaluateWorkspace
          stage={stage}
          change={change}
          onEvaluated={receiveEvaluated}
          onUpdateJob={receiveJob}
          onOpenProfile={() => openView("profile")}
          onOpenLibrary={(jobId) => {
            setSelected(jobId);
            setShowListOnMobile(false);
            openView("library", jobId);
          }}
        />
      )}

      {activeView === "library" && (
        <JobWorkspace
          initial={37}
          mobilePane={detailId !== null && !showListOnMobile ? "right" : "left"}
          left={{
            title: "岗位列表",
            content: (
              <JobList
                filters={filters}
                setFilters={setFilters}
                selected={detailId}
                onSelect={(id) => {
                  openView("library", id);
                  setShowListOnMobile(false);
                }}
                jobs={jobs.data}
                pending={jobs.isPending}
                error={jobs.error}
                onRetry={() => void jobs.refetch()}
              />
            ),
          }}
          right={{
            title: "岗位详情",
            contentKey: detailId ?? "empty",
            content: (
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
                      <JobDetailPanel
                        key={detail.data.id}
                        job={detail.data}
                        onUpdate={receiveJob}
                      />
                    )}
                  </>
                )}
              </div>
            ),
          }}
        />
      )}

      {activeView === "profile" && <JobProfilePanel />}
    </section>
  );
}
