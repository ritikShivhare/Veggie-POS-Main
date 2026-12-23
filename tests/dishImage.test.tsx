// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import DishImage from "../src/components/DishImage";

it("previews dish photos and falls back to the saved emoji on error", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  const render = (value: string) => act(async () => {
    root.render(<DishImage name="Paratha" value={value} />);
  });
  try {
    await render("🍛");
    expect(container.textContent).toBe("🍛");
    const url = "https://example.com/paratha.jpg";
    await render("🥘 " + url);
    const image = container.querySelector("img")!;
    expect(image.src).toBe(url);
    expect(container.textContent).toBe("");
    await act(async () => { image.dispatchEvent(new Event("error")); });
    expect(container.textContent).toBe("🥘");
    await render("/new.jpg");
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/new.jpg");
    await render(url + "?v=2");
    expect(container.querySelector("img")?.src).toBe(url + "?v=2");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
