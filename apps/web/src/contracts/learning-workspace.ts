import { z } from "zod";

export const learningTabs = [
  "plan",
  "board",
  "notes",
  "resources",
  "companion",
] as const;
export type LearningTab = (typeof learningTabs)[number];

export const lessonReference = z.object({
  exchange: z.uuid(),
  lesson: z.uuid(),
});
export type LessonReference = z.infer<typeof lessonReference>;

export const boardColors = ["ink", "blue", "mint", "ochre", "rose"] as const;
export const boardKinds = [
  "pen",
  "text",
  "rectangle",
  "ellipse",
  "arrow",
  "sticky",
] as const;
const coordinate = z.number().min(-4000).max(8000);
const point = z.tuple([coordinate, coordinate]);

export const boardObject = z
  .strictObject({
    kind: z.enum(boardKinds),
    x: coordinate,
    y: coordinate,
    width: z.number().min(8).max(4000),
    height: z.number().min(8).max(4000),
    color: z.enum(boardColors),
    stroke: z.number().int().min(1).max(12),
    text: z.string().max(400).optional(),
    points: z.array(point).min(2).max(400).optional(),
  })
  .refine((object) => object.kind !== "pen" || !!object.points);

export const boardChange = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(0),
  object: boardObject.nullable(),
});
export type BoardObject = z.infer<typeof boardObject>;
export type BoardChange = z.infer<typeof boardChange>;
export type BoardEntry = BoardChange & { version: number };
export type BoardSnapshot = { entries: BoardEntry[]; editable: boolean };

export const boardMutation = lessonReference
  .extend({
    changes: z
      .array(boardChange)
      .min(1)
      .max(40)
      .refine(
        (changes) =>
          new Set(changes.map((change) => change.id)).size === changes.length,
      ),
  })
  .strict();

export const resourceLink = z
  .url()
  .max(600)
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  });

export const learningResources = z
  .array(
    z.strictObject({
      id: z.uuid(),
      title: z.string().trim().min(1).max(100),
      url: resourceLink,
    }),
  )
  .max(20);

export const planStages = z
  .array(
    z.strictObject({
      id: z.uuid(),
      type: z.enum([
        "introduction",
        "theory",
        "practice",
        "feedback",
        "reflection",
      ]),
      title: z.string().trim().min(1).max(80),
      objective: z.string().trim().min(1).max(180),
      body: z.string().trim().min(1).max(460),
      outcome: z.string().trim().max(160),
      task: z.string().trim().max(240),
      minutes: z.number().int().min(1).max(60),
      done: z.boolean(),
    }),
  )
  .min(1)
  .max(10)
  .refine(
    (stages) => new Set(stages.map((stage) => stage.id)).size === stages.length,
  );

export type LearningStage = z.infer<typeof planStages>[number];
export type LearningResource = z.infer<typeof learningResources>[number];
export type LessonNotebook = {
  revision: number;
  notes: string;
  resources: LearningResource[];
  stages: LearningStage[];
};
export const notebookMutation = lessonReference
  .extend({
    revision: z.number().int().min(0),
    patch: z.union([
      z.strictObject({ notes: z.string().max(8000) }),
      z.strictObject({ resources: learningResources }),
      z.strictObject({ stages: planStages }),
    ]),
  })
  .strict();

export type LibraryItem = {
  id: string;
  type: "board" | "lesson" | "plan" | "notes" | "resource" | "explanation";
  skill: string;
  title?: string;
  text?: string;
  href?: string;
  date: string;
  source?: "local" | "live" | "fallback";
  removable?: boolean;
  partner?: string;
  goal?: string;
  board?: BoardObject[];
  reference?: { exchange: string; lesson: string; resource?: string };
  planProgress?: {
    done: number;
    total: number;
    nextStage?: string;
  };
};
