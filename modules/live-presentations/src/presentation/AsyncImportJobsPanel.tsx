import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CheckCircle2,
  AlertTriangle,
  Loader2,
  XCircle,
  RotateCcw,
  Ban,
  ExternalLink,
  X,
} from "lucide-react";
import type { BackgroundJob, PresentationDeck } from "@meetstack/contracts";
import { Button } from "@meetstack/ui";
import { createSerializedPoller } from "@meetstack/realtime";
import { presentationApi } from "./client.js";

const IMPORT_JOB_TYPES = new Set([
  "presentation.import.pdf",
  "presentation.import.pptx",
]);

const ACTIVE_STATUSES = new Set(["QUEUED", "PROCESSING", "CANCEL_REQUESTED"]);

interface AsyncImportJobsPanelProps {
  /** Incremented by parent whenever a new job is enqueued to trigger immediate refresh */
  refreshSignal?: number;
  /** Called when a completed job produces a deck that should be added to the library */
  onDeckReady: (deck: PresentationDeck) => void;
}

export function AsyncImportJobsPanel({
  refreshSignal = 0,
  onDeckReady,
}: AsyncImportJobsPanelProps) {
  const { t } = useTranslation("presentations");
  const [jobs, setJobs] = useState<BackgroundJob[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const deliveredDecksRef = useRef<Set<string>>(new Set());

  const fetchJobs = useCallback(async () => {
    try {
      const { jobs: list } = await presentationApi.listJobs({ limit: 20 });
      const importJobs = list.filter((j: BackgroundJob) =>
        IMPORT_JOB_TYPES.has(j.type),
      );
      setJobs(importJobs);

      for (const job of importJobs) {
        const deckId =
          job.status === "COMPLETED" && typeof job.result?.deckId === "string"
            ? job.result.deckId
            : null;
        if (deckId && !deliveredDecksRef.current.has(job.id)) {
          deliveredDecksRef.current.add(job.id);
          const now = job.completedAt || new Date().toISOString();
          onDeckReady({
            id: deckId,
            title:
              typeof job.result?.title === "string"
                ? job.result.title
                : "Apresentação Importada",
            author: "",
            targetDurationMinutes: 30,
            links: [],
            source: job.type === "presentation.import.pptx" ? "pptx" : "pdf",
            conversionStatus: "completed",
            offlineReady: true,
            slides: [],
            createdAt: job.createdAt,
            updatedAt: now,
          });
        }
      }
    } catch {
      // Ignore transient network errors during background polling
    }
  }, [onDeckReady]);

  // Initial load + reload recovery + refresh when a new job is enqueued
  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs, refreshSignal]);

  // Poll while there are active jobs
  const hasActiveJobs = jobs.some((j) => ACTIVE_STATUSES.has(j.status));
  useEffect(() => {
    if (!hasActiveJobs) return;
    const poller = createSerializedPoller(
      async () => {
        await fetchJobs();
      },
      { intervalMs: 1500, maxBackoffMs: 6000 },
    );
    poller.start();
    return () => poller.stop();
  }, [hasActiveJobs, fetchJobs]);

  const handleCancel = async (jobId: string) => {
    setBusyJobId(jobId);
    try {
      await presentationApi.cancelJob(jobId);
      await fetchJobs();
    } finally {
      setBusyJobId(null);
    }
  };

  const handleRetry = async (jobId: string) => {
    setBusyJobId(jobId);
    try {
      await presentationApi.retryJob(jobId);
      await fetchJobs();
    } finally {
      setBusyJobId(null);
    }
  };

  const handleOpenDeck = (job: BackgroundJob, deckId: string) => {
    const now = job.completedAt || new Date().toISOString();
    onDeckReady({
      id: deckId,
      title:
        typeof job.result?.title === "string"
          ? job.result.title
          : "Apresentação Importada",
      author: "",
      targetDurationMinutes: 30,
      links: [],
      source: job.type === "presentation.import.pptx" ? "pptx" : "pdf",
      conversionStatus: "completed",
      offlineReady: true,
      slides: [],
      createdAt: job.createdAt,
      updatedAt: now,
    });
  };

  const visibleJobs = jobs.filter((j) => !dismissedIds.has(j.id));
  if (visibleJobs.length === 0) return null;

  const translateStage = (stage: string | null): string => {
    if (!stage) return "";
    return t(`asyncJobs.stages.${stage}`, { defaultValue: stage });
  };

  return (
    <div
      className="mb-4 rounded-xl border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
      data-testid="async-import-jobs-panel"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t("asyncJobs.panelTitle", {
            defaultValue: "Importações em segundo plano",
          })}
        </span>
      </div>
      <div className="space-y-2">
        {visibleJobs.map((job) => {
          const isActive = ACTIVE_STATUSES.has(job.status);
          const isCompleted = job.status === "COMPLETED";
          const isFailed = job.status === "FAILED";
          const isCancelled = job.status === "CANCELLED";
          const hasMeasuredProgress =
            typeof job.progress === "number" &&
            job.progress >= 0 &&
            job.progress <= 100;
          const deckId =
            typeof job.result?.deckId === "string" ? job.result.deckId : null;
          const jobTitle =
            typeof job.result?.title === "string"
              ? job.result.title
              : job.type === "presentation.import.pptx"
                ? "PPTX"
                : "PDF";

          return (
            <div
              key={job.id}
              data-testid={`async-job-${job.id}`}
              className="flex flex-col gap-1.5 rounded-lg border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800/80 dark:bg-slate-800/50"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {isActive && (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
                  )}
                  {isCompleted && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  )}
                  {isFailed && (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                  )}
                  {isCancelled && (
                    <XCircle className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                    {jobTitle}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t(`asyncJobs.status.${job.status}`, {
                      defaultValue: job.status,
                    })}
                    {job.currentStage
                      ? ` · ${translateStage(job.currentStage)}`
                      : ""}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isActive && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyJobId === job.id}
                      onClick={() => void handleCancel(job.id)}
                      className="h-7 gap-1 px-2 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      {t("asyncJobs.cancel", { defaultValue: "Cancelar" })}
                    </Button>
                  )}
                  {(isFailed || isCancelled) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyJobId === job.id}
                      onClick={() => void handleRetry(job.id)}
                      className="h-7 gap-1 px-2 text-xs border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t("asyncJobs.retry", {
                        defaultValue: "Tentar novamente",
                      })}
                    </Button>
                  )}
                  {isCompleted && deckId && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleOpenDeck(job, deckId)}
                      className="h-7 gap-1 bg-emerald-600 px-2 text-xs text-white hover:bg-emerald-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t("asyncJobs.openDeck", { defaultValue: "Abrir" })}
                    </Button>
                  )}
                  {!isActive && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("asyncJobs.dismiss", {
                        defaultValue: "Dispensar",
                      })}
                      onClick={() =>
                        setDismissedIds((prev) => new Set([...prev, job.id]))
                      }
                      className="h-6 w-6 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600 dark:hover:bg-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {isActive && (
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    {hasMeasuredProgress ? (
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                        style={{ width: `${job.progress}%` }}
                      />
                    ) : (
                      <div className="h-full w-1/3 animate-pulse rounded-full bg-indigo-400" />
                    )}
                  </div>
                  {hasMeasuredProgress && (
                    <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {job.progress}%
                    </span>
                  )}
                </div>
              )}

              {isFailed && job.error?.message && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {job.error.message}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
