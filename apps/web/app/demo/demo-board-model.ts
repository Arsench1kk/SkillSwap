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

function labelHeight(text: string, width: number) {
  // Reserve enough room for wide glyphs before browser line wrapping.
  const columns = Math.max(1, Math.floor((width - 20) / 14));
  let rows = 0;
  for (const paragraph of text.slice(0, 400).split(/\r?\n/)) {
    let used = 0;
    rows++;
    for (const word of paragraph.trim().split(/\s+/)) {
      const length = Array.from(word).length;
      const remaining = columns - used - Number(used > 0);
      if (length <= remaining) {
        used += length + Number(used > 0);
      } else {
        if (used > 0) rows++;
        rows += Math.max(0, Math.ceil(length / columns) - 1);
        used = length % columns || columns;
      }
    }
  }
  return 20 + rows * 17;
}

export function boardBounds(items: BoardObject[]) {
  const left = Math.min(
    ...items.map(
      (o) => o.x + Math.min(0, ...(o.points?.map(([x]) => x) ?? [])),
    ),
  );
  const top = Math.min(
    ...items.map(
      (o) => o.y + Math.min(0, ...(o.points?.map(([, y]) => y) ?? [])),
    ),
  );
  const right = Math.max(
    ...items.map(
      (o) => o.x + Math.max(o.width, ...(o.points?.map(([x]) => x) ?? [])),
    ),
  );
  const bottom = Math.max(
    ...items.map(
      (o) => o.y + Math.max(o.height, ...(o.points?.map(([, y]) => y) ?? [])),
    ),
  );
  return { left, top, width: right - left, height: bottom - top };
}

export function objectsForProposal(proposal: BoardProposal): BoardObject[] {
  const { title, kind, items } = proposal;
  const inset = 30;
  const panelWidth = 224;
  const gutter = 32;
  const columns = kind === "mindmap" || kind === "cards" ? 2 : 1;
  const fullWidth = columns * panelWidth + (columns - 1) * gutter;
  const headingHeight = Math.max(42, labelHeight(title, fullWidth));
  const blocks: BoardObject[] = [
    {
      kind: "text",
      x: inset,
      y: inset,
      width: fullWidth,
      height: headingHeight,
      color: "ink",
      stroke: 2,
      text: title.slice(0, 400),
    },
  ];
  const colors = ["blue", "mint", "ochre", "rose"] as const;
  let rowTop = inset + headingHeight + 16;
  let previous: BoardObject | undefined;
  const panel = (text: string, x: number, index: number): BoardObject => ({
    kind: kind === "flowchart" ? "rectangle" : "sticky",
    x,
    y: rowTop,
    width: panelWidth,
    height: Math.max(76, labelHeight(text, panelWidth)),
    color: colors[index % colors.length],
    stroke: 2,
    text: text.slice(0, 400),
  });
  const hub =
    kind === "mindmap"
      ? panel(title, inset + (fullWidth - panelWidth) / 2, 0)
      : undefined;
  if (hub) {
    blocks.push(hub);
    rowTop += hub.height + gutter;
  }

  for (let start = 0; start < items.length; start += columns) {
    const row = items
      .slice(start, start + columns)
      .map((text, index) =>
        panel(
          text,
          inset + index * (panelWidth + gutter),
          start + index + Number(Boolean(hub)),
        ),
      );
    for (const block of row) {
      const parent = hub ?? (kind === "flowchart" ? previous : undefined);
      if (parent) {
        const fromX = parent.x + parent.width / 2;
        const fromY = parent.y + parent.height;
        blocks.push(
          connector(
            fromX,
            fromY,
            block.x + block.width / 2 - fromX,
            block.y - fromY - 4,
          ),
        );
      }
      blocks.push(block);
      previous = block;
    }
    rowTop += Math.max(...row.map(({ height }) => height)) + gutter;
  }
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
