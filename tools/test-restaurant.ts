import assert from "node:assert/strict";
import { test } from "node:test";
import {
  quote,
  ingredients,
  canMove,
  cartSchema,
  modifiersSchema,
  assertDistinct,
  orderSchema,
  type MenuDish
} from "../src/lib/restaurant/menu";
const plain: MenuDish = {
  id: "dish-a",
  productId: "plate-a",
  name: "Chai",
  pricePaisa: 19999,
  modifiers: [{ name: "Large", extraPaisa: 2550 }],
  recipe: [
    { productId: "milk", units: 150 },
    { productId: "sugar", units: 6 }
  ]
};
test("server prices preserve paisa and snapshot the recipe for each portion", () => {
  const q = quote(
    [plain],
    [
      { dishId: "dish-a", quantity: 2, modifier: "Large" },
      { dishId: "dish-a", quantity: 1 }
    ]
  );
  assert.equal(q.totalPaisa, 65097);
  assert.deepEqual(ingredients(q.lines), [
    { productId: "milk", quantity: 450 },
    { productId: "sugar", quantity: 18 }
  ]);
});
test("invalid modifier and missing dish cannot enter a ticket", () => {
  assert.throws(() => quote([plain], [{ dishId: "dish-a", quantity: 1, modifier: "invented" }]));
  assert.throws(() => quote([], [{ dishId: "dish-a", quantity: 1 }]));
});
test("snapshot cannot be priced by the device or use fractional/off-limit portions", () => {
  for (const row of [
    { dishId: "d", quantity: 0.5 },
    { dishId: "d", quantity: 26 },
    { dishId: "d", quantity: 1, pricePaisa: 1 }
  ])
    assert.equal(cartSchema.safeParse([row]).success, false);
  assert.equal(modifiersSchema.safeParse([{ name: "x", extraPaisa: -1 }]).success, false);
});
test("one legal progression; no collection of cash before cooking/ready", () => {
  assert(canMove("REQUESTED", "QUEUED"));
  assert(canMove("QUEUED", "COOKING"));
  assert(canMove("COOKING", "READY"));
  assert(canMove("READY", "CLOSED"));
  assert(!canMove("REQUESTED", "CLOSED"));
  assert(!canMove("QUEUED", "READY"));
  assert(!canMove("CLOSED", "READY"));
  assert(!canMove("COOKING", "DECLINED"));
});
test("duplicate ingredients/options reject; order retries need independent UUIDs", () => {
  assert.throws(() => assertDistinct(["Rice", "RICE"], (x) => x.toLowerCase()));
  assert.equal(
    orderSchema.safeParse({
      action: "order",
      kind: "TAKEAWAY",
      requestKey: "arbitrary-id",
      cart: [{ dishId: "d", quantity: 1 }]
    }).success,
    false
  );
});
