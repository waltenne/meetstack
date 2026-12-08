import { describe, it, expect } from "vitest";
import {
  WordCloudService,
  normalizeWordTerm,
  computeWordCloudFontSize,
} from "../src/server.js";

describe("Word Cloud Engine, Normalization & Load", () => {
  it("normalizes terms, preserves multi-word phrases, and applies aliases", () => {
    const res1 = normalizeWordTerm("  Inteligência   Artificial! ", {
      ignoreAccents: true,
      ignorePunctuation: true,
      aliases: [],
    });
    expect(res1.normalizedText).toBe("inteligencia artificial");
    // displayText preserves original punctuation regardless of ignorePunctuation setting
    // (only normalizedText strips punctuation)
    expect(res1.displayText).toBe("Inteligência Artificial!");

    const res2 = normalizeWordTerm("k8s", {
      ignoreAccents: true,
      ignorePunctuation: true,
      aliases: [{ id: "a1", sourceTerm: "K8s", targetTerm: "Kubernetes" }],
    });
    expect(res2.normalizedText).toBe("kubernetes");
    expect(res2.displayText).toBe("Kubernetes");
  });

  it("scales font sizes deterministically with sqrt, linear, and log", () => {
    expect(computeWordCloudFontSize(10, 10, 2, "sqrt", 14, 56)).toBe(56);
    expect(computeWordCloudFontSize(2, 10, 2, "sqrt", 14, 56)).toBe(14);
    expect(computeWordCloudFontSize(6, 10, 2, "linear", 14, 56)).toBe(35);
  });

  it("keeps dashboard totals consistent with unfiltered activity listings", () => {
    const svc = new WordCloudService();
    const draft = svc.createActivity({ title: "Draft cloud" });
    const published = svc.createActivity({
      title: "Published cloud",
      questions: [{ prompt: "One word?" }],
    });
    const archived = svc.createActivity({ title: "Archived cloud" });
    svc.publishActivity(published.id);
    svc.archiveActivity(archived.id);

    const metrics = svc.getDashboardMetrics();
    const all = svc.listActivities();

    expect(metrics.totalActivities).toBe(all.total);
    expect(metrics.totalActivities).toBe(3);
    expect(metrics.draftActivities).toBe(1);
    expect(metrics.publishedActivities).toBe(1);
    expect(metrics.archivedActivities).toBe(1);
    expect(all.items.map((item) => item.id)).toEqual(
      expect.arrayContaining([draft.id, published.id, archived.id]),
    );
  });

  it.each(["tag_wall", "treemap"] as const)(
    "accepts %s during creation, update, and live visualization changes",
    (mode) => {
      const svc = new WordCloudService();
      const activity = svc.createActivity({
        title: `${mode} cloud`,
        settings: { visualizationStyle: mode },
        questions: [{ prompt: "One word?", defaultVisualization: mode }],
      });
      expect(activity.settings.visualizationStyle).toBe(mode);
      expect(activity.questions[0]?.defaultVisualization).toBe(mode);

      const updated = svc.updateActivity(activity.id, {
        settings: { visualizationStyle: mode },
      });
      expect(updated.settings.visualizationStyle).toBe(mode);

      svc.publishActivity(activity.id);
      const session = svc.createSession(activity.id);
      expect(session.state.visualizationMode).toBe(mode);
      const switched = svc.setVisualizationMode(
        session.sessionId,
        mode,
        session.hostToken,
      );
      expect(switched.visualizationMode).toBe(mode);
    },
  );

  it("enforces word limits, duplicate prevention, moderation, and term merging", () => {
    const svc = new WordCloudService();
    const act = svc.createActivity({
      title: "Tech Pulse",
      settings: { moderationMode: "manual", hideResultsUntilReveal: true },
      questions: [
        {
          id: "q1",
          position: 0,
          prompt: "Qual tecnologia aprender?",
          description: "",
          imageUrl: null,
          placeholder: "Digite...",
          timeLimitSeconds: null,
          maxWordsPerSubmission: 2,
          maxCharsPerSubmission: 60,
          maxSubmissionsPerParticipant: 3,
          preventDuplicatePerParticipant: true,
          defaultVisualization: "classic",
        },
      ],
    });
    svc.publishActivity(act.id);

    const { sessionId, joinCode, hostToken } = svc.createSession(act.id);
    svc.openCollection(sessionId, hostToken);

    const p1 = svc.joinByCode(joinCode, { displayName: "Ana" });
    const p2 = svc.joinByCode(joinCode, { displayName: "Bruno" });

    // Exceeds 2-word limit
    expect(() =>
      svc.submitResponse(sessionId, {
        participantId: p1.participantId,
        participantToken: p1.participantToken,
        text: "um dois tres",
      }),
    ).toThrow();

    // Valid submissions (hidden & pending moderation)
    svc.submitResponse(sessionId, {
      participantId: p1.participantId,
      participantToken: p1.participantToken,
      text: "Kubernetes",
    });

    // Duplicate per participant blocked
    expect(() =>
      svc.submitResponse(sessionId, {
        participantId: p1.participantId,
        participantToken: p1.participantToken,
        text: "kubernetes",
      }),
    ).toThrow();

    svc.submitResponse(sessionId, {
      participantId: p2.participantId,
      participantToken: p2.participantToken,
      text: "K8s",
    });

    // Hidden & unapproved -> public state has 0 terms
    expect(svc.getPublicState(sessionId).terms).toHaveLength(0);

    // Approve both & reveal
    const host = svc.getHostState(sessionId, hostToken);
    expect(host.pendingResponses).toHaveLength(2);
    for (const r of host.pendingResponses) {
      svc.moderateResponse(sessionId, r.id, { status: "approved" }, hostToken);
    }
    svc.revealResults(sessionId, hostToken);

    // Merge "k8s" into "Kubernetes"
    const merged = svc.mergeTerms(
      sessionId,
      { sourceNormalizedText: "k8s", targetDisplayText: "Kubernetes" },
      hostToken,
    );
    expect(merged.terms).toHaveLength(1);
    expect(merged.terms[0]?.frequency).toBe(2);
    expect(merged.terms[0]?.displayText).toBe("Kubernetes");
  });

  it("handles 500 concurrent participants submitting words within SLA", () => {
    const svc = new WordCloudService();
    const act = svc.createActivity({
      title: "Load 500",
      questions: [
        {
          id: "q1",
          position: 0,
          prompt: "One word",
          description: "",
          imageUrl: null,
          placeholder: "...",
          timeLimitSeconds: null,
          maxWordsPerSubmission: 2,
          maxCharsPerSubmission: 60,
          maxSubmissionsPerParticipant: 2,
          preventDuplicatePerParticipant: true,
          defaultVisualization: "classic",
        },
      ],
    });
    svc.publishActivity(act.id);
    const { sessionId, joinCode, hostToken } = svc.createSession(act.id);
    svc.openCollection(sessionId, hostToken);

    const words = ["Kubernetes", "Docker", "Linux", "DevOps", "Terraform"];
    const start = performance.now();
    for (let i = 0; i < 500; i++) {
      const p = svc.joinByCode(joinCode, {});
      svc.submitResponse(sessionId, {
        participantId: p.participantId,
        participantToken: p.participantToken,
        text: words[i % words.length]!,
      });
    }
    const elapsed = performance.now() - start;
    const state = svc.getPublicState(sessionId);
    expect(state.totalResponses).toBe(500);
    expect(state.uniqueTermsCount).toBe(5);
    expect(elapsed).toBeLessThan(2000);
  });
});
