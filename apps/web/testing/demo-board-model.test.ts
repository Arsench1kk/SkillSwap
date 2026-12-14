import { describe, expect, it } from "vitest";
import {
  boardObject,
  type BoardObject,
} from "@/src/contracts/learning-workspace";
import { boardBounds, objectsForProposal } from "../app/demo/demo-board-model";

describe("Board proposal layout", () => {
  it("makes room for long labels and connects the resized flowchart blocks", () => {
    const longLabel = "Қ".repeat(125);
    const proposal = objectsForProposal({
      title: "Review a worked example",
      kind: "flowchart",
      items: [longLabel, "Check the result"],
    });
    expect(
      proposal.every((object) => boardObject.safeParse(object).success),
    ).toBe(true);

    const [first, second] = proposal.filter(
      (object) => object.kind === "rectangle",
    );
    const arrow = proposal.find((object) => object.kind === "arrow");
    expect(first).toMatchObject({ text: longLabel, color: "blue" });
    expect(first.height).toBeGreaterThan(second.height);
    expect(arrow?.y).toBe(first.y + first.height);
    expect((arrow?.y ?? 0) + (arrow?.points?.[1][1] ?? 0)).toBeLessThan(
      second.y,
    );
  });

  it("leaves room under the taller block when creating a new row of cards", () => {
    const proposal = objectsForProposal({
      title: "Compare the two exercises",
      kind: "cards",
      items: ["An exercise", "W".repeat(125), "The answer"],
    });
    const [first, second, third] = proposal.filter(
      (object) => object.kind === "sticky",
    );
    expect(first.y).toBe(second.y);
    expect(second.height).toBeGreaterThan(first.height);
    expect(third.y).toBeGreaterThan(second.y + second.height);
  });

  it("includes the negative coordinates of a connector in the fit bounds", () => {
    const connector: BoardObject = {
      kind: "arrow",
      x: 48,
      y: 64,
      width: 26,
      height: 14,
      stroke: 2,
      color: "blue",
      points: [
        [0, 0],
        [-26, -14],
      ],
    };
    expect(boardBounds([connector])).toMatchObject({ left: 22, top: 50 });
  });
});
