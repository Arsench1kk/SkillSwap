import type { BoardObject } from "@/src/contracts/learning-workspace";

export const boardTemplates = [
  "blank",
  "mindmap",
  "flowchart",
  "practice",
  "solution",
  "recap",
] as const;
export type BoardTemplate = (typeof boardTemplates)[number];
export type BoardProposal = {
  title: string;
  kind: "mindmap" | "flowchart" | "cards" | "practice";
  items: string[];
};

const templates: Record<
  Exclude<BoardTemplate, "blank">,
  BoardProposal["kind"]
> = {
  mindmap: "mindmap",
  flowchart: "flowchart",
  practice: "practice",
  solution: "flowchart",
  recap: "cards",
};

function connector(
  x: number,
  y: number,
  width: number,
  height: number,
): BoardObject {
  return {
    kind: "arrow",
    x,
    y,
    width: Math.max(8, Math.abs(width)),
    height: Math.max(8, Math.abs(height)),
    color: "blue",
    stroke: 2,
    points: [
      [0, 0],
      [width, height],
    ],
  };
}

export function objectsForProposal(proposal: BoardProposal): BoardObject[] {
  const { title, kind, items } = proposal;
  const blocks: BoardObject[] = [];
  const panel = (
    x: number,
    y: number,
    text: string,
    index: number,
  ): BoardObject => ({
    kind: kind === "flowchart" ? "rectangle" : "sticky",
    x,
    y,
    width: 170,
    height: text.length > 74 ? 114 : 90,
    color: ["blue", "mint", "ochre", "rose"][index % 4] as BoardObject["color"],
    stroke: 2,
    text: text.slice(0, 400),
  });
  blocks.push({
    kind: "text",
    x: 30,
    y: 30,
    width: 300,
    height: 46,
    color: "ink",
    stroke: 2,
    text: title.slice(0, 400),
  });
  if (kind === "mindmap") {
    const hub = panel(145, 102, title, 0);
    blocks.push(hub);
    items.forEach((item, index) => {
      const x = (index % 2) * 224 + 30,
        y = 246 + Math.floor(index / 2) * 112;
      blocks.push(
        connector(230, 192, x + 85 - 230, y - 192),
        panel(x, y, item, index + 1),
      );
    });
    return blocks;
  }
  items.forEach((item, index) => {
    const x = kind === "cards" ? 30 + (index % 2) * 194 : 30;
    const y = 90 + (kind === "cards" ? Math.floor(index / 2) : index) * 148;
    if (kind === "flowchart" && index > 0)
      blocks.push(connector(x + 85, y - 34, 0, 29));
    blocks.push(panel(x, y, item, index));
  });
  return blocks;
}
export function objectsForTemplate(
  template: Exclude<BoardTemplate, "blank">,
  title: string,
  fields: string[],
) {
  const kind = templates[template];
  return objectsForProposal({ kind, title, items: fields });
}
