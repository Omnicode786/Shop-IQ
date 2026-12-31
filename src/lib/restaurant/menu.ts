import { z } from "zod";

export class DiningError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}
const id = z.string().min(1).max(100);
export const recipeSchema = z
  .array(z.object({ productId: id, units: z.number().int().min(1).max(100000) }).strict())
  .max(25);
export const modifiersSchema = z
  .array(
    z.object({ name: z.string().trim().min(1).max(30), extraPaisa: z.number().int().min(0).max(1000000) }).strict()
  )
  .max(6);
export const dishSchema = z
  .object({
    action: z.literal("dish"),
    id: id.optional(),
    name: z.string().trim().min(1).max(80),
    pricePaisa: z.number().int().min(1).max(10000000),
    recipe: recipeSchema,
    modifiers: modifiersSchema
  })
  .strict();
export const cartSchema = z
  .array(
    z
      .object({ dishId: id, quantity: z.number().int().min(1).max(25), modifier: z.string().min(1).max(30).optional() })
      .strict()
  )
  .min(1)
  .max(20);
export const orderSchema = z
  .object({
    action: z.literal("order"),
    requestKey: z.string().uuid(),
    kind: z.enum(["DINE_IN", "TAKEAWAY"]),
    tableLabel: z.string().trim().min(1).max(24).optional(),
    customerId: id.optional(),
    cart: cartSchema
  })
  .strict();
export const publicOrderSchema = z
  .object({
    requestKey: z.string().uuid(),
    cart: cartSchema,
    tableLabel: z.string().trim().min(1).max(24).optional(),
    expectedPaisa: z.number().int().min(1).max(1000000000)
  })
  .strict();
export const stateSchema = z.enum(["REQUESTED", "QUEUED", "COOKING", "READY", "CLOSED", "DECLINED"]);
export type State = z.infer<typeof stateSchema>;
export type Modifier = z.infer<typeof modifiersSchema>[number];
export type Recipe = z.infer<typeof recipeSchema>;
export type MenuDish = {
  id: string;
  productId: string;
  name: string;
  pricePaisa: number;
  recipe: Recipe;
  modifiers: Modifier[];
};
export type Line = {
  dishId: string;
  productId: string;
  name: string;
  quantity: number;
  modifier: string | null;
  pricePaisa: number;
  costPaisa: number;
  recipe: Recipe;
};
export function assertDistinct<T>(xs: T[], key: (x: T) => string) {
  if (new Set(xs.map(key)).size !== xs.length) throw new DiningError("Each ingredient or option can appear only once.");
}
export function quote(dishes: MenuDish[], cart: z.infer<typeof cartSchema>) {
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const lines: Line[] = cart.map((row) => {
    const d = byId.get(row.dishId);
    if (!d) throw new DiningError("A dish is no longer available.", 409);
    const m = row.modifier ? d.modifiers.find((x) => x.name === row.modifier) : null;
    if (row.modifier && !m) throw new DiningError("This option is no longer on the menu.", 409);
    return {
      dishId: d.id,
      productId: d.productId,
      name: d.name,
      quantity: row.quantity,
      modifier: m?.name ?? null,
      pricePaisa: d.pricePaisa + (m?.extraPaisa ?? 0),
      costPaisa: 0,
      recipe: d.recipe
    };
  });
  const totalPaisa = lines.reduce((sum, l) => sum + l.quantity * l.pricePaisa, 0);
  if (totalPaisa <= 0 || totalPaisa > 1000000000) throw new DiningError("Order exceeds the till limit.");
  return { lines, totalPaisa };
}
export function ingredients(lines: Line[]) {
  const demand = new Map<string, number>();
  for (const line of lines)
    for (const row of line.recipe)
      demand.set(row.productId, (demand.get(row.productId) ?? 0) + row.units * line.quantity);
  return [...demand].sort(([a], [b]) => a.localeCompare(b)).map(([productId, quantity]) => ({ productId, quantity }));
}
export function canMove(from: State, to: State) {
  return (
    (from === "REQUESTED" && (to === "QUEUED" || to === "DECLINED")) ||
    (from === "QUEUED" && (to === "COOKING" || to === "DECLINED")) ||
    (from === "COOKING" && to === "READY") ||
    (from === "READY" && to === "CLOSED")
  );
}
export const formatRs = (paisa: number) => "Rs " + (paisa / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 });
