export type Category = "power-tools" | "garden" | "kitchen" | "camping" | "other";
export type Condition = "like-new" | "good" | "fair";

export const CATEGORY_LABELS: Record<string, string> = {
  "power-tools": "Power tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  other: "Other",
};

export const CONDITION_LABELS: Record<string, string> = {
  "like-new": "Like new",
  good: "Good",
  fair: "Fair",
};

export const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS).map(
  ([value, label]) => ({ value: value as Category, label }),
);

export const CONDITION_OPTIONS = Object.entries(CONDITION_LABELS).map(
  ([value, label]) => ({ value: value as Condition, label }),
);