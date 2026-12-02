---
name: show-me
description: "Show the current topic, or a topic another skill hands over, with the smallest visual that makes the point: pseudocode, a call tree, a component tree, a file tree, a Mermaid diagram, a diff-shaped sketch of what changes, or one focused HTML page when Markdown cannot carry it. Every name in the visual is read from the code, not recalled. Use when the user asks to show, draw, diagram, or visualize how code, a flow, a structure, or a change fits together (画个图, 给我看看, 可视化, 怎么串起来的), and when another skill such as pr or architect needs a visual. Not for typesetting a document, charting data, or designing a screen (ui-design)."
---

# show-me

Run this skill when the user ran `/show-me`, when the request matches the description, or when another skill invokes it. When you start it without `/show-me` and no skill asked for it, say so in one line so the user can redirect.

Pick the smallest view that makes the point, and keep prose to the one or two lines it supports. A visual that needs a paragraph of explanation is the wrong visual.

## Input

- **Topic.** What the user asked to see. With nothing named, the point under discussion right now. A calling skill names it.
- **Reader.** The user in this conversation, unless the caller names another: a reviewer who was not in the conversation, for a PR.
- **Destination.**
  - **Chat**, the default: any form below, including an HTML page.
  - **Published Markdown**, when a caller says the visual goes into a PR body, an issue, or a doc: only fenced blocks that render there. GitHub renders `text`, `diff`, `mermaid`, and code blocks. No HTML file, no local path, no image from disk. Hand the blocks back to the caller with at most one line of text each; the caller places them.

## Ground it first

- Every file, function, component, prop, state, and path in a visual is its real name, read from the code in this session. A change is drawn from the diff, not from memory of the conversation.
- Keep only what the reader needs for the question at hand, and drop the rest, even when true. A dozen Mermaid nodes is the ceiling.

## Forms

Use one. Use two when comparing. Rarely more.

**Logic or an algorithm** as pseudocode:

```text
on(upload)
  if the file hash is already stored
    return the stored record
  store the file
  return a new record
```

**Runtime control flow** as a call tree:

```text
handleCheckout
  loadCart
  priceCart
    applyDiscounts
  createOrder
    reserveStock
  redirectToReceipt
```

**UI structure** as a component tree, with the state and module boundaries that matter:

```tsx
<CheckoutPage> (apps/web/src/routes/checkout.tsx)
  useCart()
  <OrderSummary>
    <DiscountField> (packages/ui)
  <PayButton>
```

**File responsibility or a broad refactor** as a shallow file tree:

```text
src/
├── cart/        # owns cart state
├── pricing/     # computes totals and discounts
└── payments/    # talks to the payment provider
```

**Interaction, control flow, or data flow** between parts as Mermaid:

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant Payments
    Browser->>API: submit order
    API->>Payments: charge card
    Payments-->>API: charge id
    API-->>Browser: receipt
```

**What changes**, when the surrounding shape already exists: a `diff` in the same form the topic takes, whether a component tree, a file tree, a call tree, or pseudocode:

```diff
 handleCheckout
   loadCart
   priceCart
+    applyDiscounts
   createOrder
   redirectToReceipt
+    clearCart
```

**The whole block**, when most of it is new, when leaving out context would hide ownership or order, or when the reader needs a target shape to copy:

```ts
export function applyDiscounts(cart: Cart, codes: DiscountCode[]): PricedCart {
  const valid = codes.filter((code) => code.appliesTo(cart))
  return price(cart, valid)
}
```

**Options side by side.** When the point is a choice, draw each option in the same form, so the reader compares them line by line.

## An HTML page

For a visual UI, a layout, a comparison of states, or a concept too dense for Mermaid, write one focused HTML file: a diagram, an infographic, or a short slide deck, whichever fits the point. Chat destination only.

- One self-contained file: CSS and script inline, no build step, nothing to install.
- Match the product. Read `docs/design/DESIGN.md` when the repo has one; otherwise take the colors, type, spacing, and components from the product's own styles.
- Real labels and real data from the code, never lorem ipsum.
- Works on desktop and on a phone.
- Write it to `${TMPDIR:-/tmp}/show-me-<topic>.html`, outside the repo, unless the user asks to keep it somewhere. Look at the rendered page before you show it. Then open it for the user, with the harness's HTML preview when it has one, and name the path.
