// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import FoodCostPage from "../src/features/marketing/pages/FoodCostPage";

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<FoodCostPage />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function change(label: string, value: string) {
  const field = Array.from(host.querySelectorAll("label")).find(item => item.textContent?.trim() === label)!;
  const input = field.querySelector("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("calculates INR figures from ingredients, packaging and 30 selling days", () => {
  const results = host.querySelector('[aria-live="polite"]')!;
  expect(results.textContent).toContain("27.27%");
  expect(results.textContent).toContain("₹160.00");
  expect(results.textContent).toContain("₹1,20,000.00");
  expect(results.textContent).toContain("₹214.29");
  change("Dish name", "Paneer roll");
  change("Estimated daily orders", "5");
  expect(host.querySelector("#dish-estimate")?.textContent).toContain("Paneer roll");
  expect(results.textContent).toContain("₹24,000.00");
  expect(host.querySelector('a[href="/demo/"]')?.textContent).toContain("Book a 15-min Live Demo");
});

it.each([
  ["30", "Low food cost", "bg-green-50"],
  ["30.01", "Watch food cost", "bg-amber-50"],
  ["35", "Watch food cost", "bg-amber-50"],
  ["35.01", "High food cost", "bg-red-50"],
])("applies the correct cost band at %s%%", (ingredients, label, color) => {
  change("Total ingredient cost (₹)", ingredients);
  change("Packaging / wastage cost (₹)", "0");
  change("Selling price (₹)", "100");
  const tile = host.querySelector(`[aria-live="polite"] .${color}`);
  expect(tile?.textContent).toContain(label);
});

it("shows losses and handles zero price and invalid order counts without infinities", () => {
  const results = host.querySelector('[aria-live="polite"]')!;
  change("Selling price (₹)", "50");
  expect(results.textContent).toContain("-₹10.00");
  expect(results.textContent).toContain("-₹7,500.00");
  change("Selling price (₹)", "0");
  expect(results.textContent).toContain("selling price above ₹0");
  change("Selling price (₹)", "50");
  change("Estimated daily orders", "1.5");
  expect(results.textContent).toContain("whole number of daily orders");
  expect(results.textContent).not.toMatch(/NaN|Infinity/);
});
