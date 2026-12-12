import { describe, expect, it } from "vitest";
import {
  companionProviderInstruction,
  companionProviderResponse,
  companionReplyContent,
} from "./companion-assistance";
import { inspectDeepSeekCompletion } from "./deepseek-completion";

const board = {
  // The RR01.3 evidence ended in an observation *instruction* with no prediction.
  title: "Figma component linking check flowchart",
  body: "Edit only the Default main component, then inspect both instances.",
  kind: "flowchart",
  items: [
    "Create a component set with Default and Editing",
    "Place one separate instance linked to each",
    "Change only the Default main component",
    "Note which instance updated",
  ],
};

describe("Companion guidance and Board response", () => {
  it("applies Figma grounding in a follow-up without a repeated topic name", () => {
    // The RR01.2 follow-up assumed a direct edit to Default updates Editing.
    const instruction = companionProviderInstruction({
      prompt:
        "Now apply that distinction to a profile header with Default and Editing.",
      previous: ["Explain Figma main components, variants and instances."],
    });
    expect(instruction).toContain("separate main components called variants");
    expect(instruction).toContain("does not edit its sibling variants");
    expect(instruction).toContain("latest stated facts override older ones");
  });

  it("tracks an override on the changed property and distinguishes explicitly shared sources", () => {
    const instruction = companionProviderInstruction({
      prompt: "Predict which labels change and draw the experiment.",
      previous: [],
      skill: "Figma",
    });
    expect(instruction).toContain("A local override preserves that property");
    expect(instruction).toContain(
      "explicitly shared variable, style or nested source",
    );
    expect(instruction).toContain("compare each named instance");
    expect(instruction).toContain(
      "make the final diagram label agree with the explanation",
    );
  });

  it("keeps the same verification method for another subject without adding Figma facts", () => {
    const instruction = companionProviderInstruction({
      prompt: "Apply the new rule to my second CSS selector.",
      previous: ["How do classes work?"],
      skill: "CSS",
    });
    expect(instruction).toContain("track each named example");
    expect(instruction).not.toContain("Figma reference facts");
  });

  it("rejects missing and repeated outcomes", () => {
    for (const response of [
      board,
      { ...board, outcome: "NOTE WHICH INSTANCE UPDATED" },
    ]) {
      const inspected = inspectDeepSeekCompletion(
        {
          choices: [
            {
              finish_reason: "stop",
              message: { content: JSON.stringify(response) },
            },
          ],
        },
        companionProviderResponse,
      );
      expect(inspected).toMatchObject({
        reason: "SCHEMA_VALIDATION_FAILED",
        issues: [{ path: ["outcome"] }],
      });
    }
  });

  it("appends the expected observation as a fifth node while preserving the public shape", () => {
    const outcome =
      "Default updates its linked instance. Editing keeps its own label.";
    const parsed = companionProviderResponse.parse({ ...board, outcome });
    expect(companionReplyContent(parsed)).toEqual({
      ...board,
      items: [...board.items, outcome],
    });
  });
});
