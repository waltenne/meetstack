import { describe, expect, it } from "vitest";
import { QuizManagementService } from "../src/server.js";
import {
  createQuestion,
  getLocalQuestionIssues,
} from "../src/presentation/quiz-builder-fields.js";

describe("quiz question editor", () => {
  it("keeps new choice options independent and validates them before publishing", () => {
    const quiz = new QuizManagementService().createQuiz({ title: "Test" });
    const question = createQuestion("single_choice", 0, quiz);
    const next = createQuestion("single_choice", 1, quiz);
    expect(question.timeLimitSeconds).toBe(
      quiz.settings.defaultTimeLimitSeconds,
    );
    expect(question.options).toHaveLength(2);
    expect(getLocalQuestionIssues(question)).toHaveLength(2);
    question.title = "Question";
    question.options.forEach((option, i) => {
      option.content = String(i);
    });
    expect(next.options[0]?.content).toBe("");
    expect(getLocalQuestionIssues(question)).toEqual([]);
    question.options.forEach((option) => {
      option.isCorrect = true;
    });
    expect(getLocalQuestionIssues(question)).toHaveLength(1);
  });
});
