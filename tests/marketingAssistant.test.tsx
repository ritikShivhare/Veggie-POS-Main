// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MarketingAssistant from "../src/features/marketing/components/MarketingAssistant";

let host: HTMLDivElement, root: Root;
const noop = () => {};
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Website help must not use the network"); }));
  vi.spyOn(Storage.prototype, "setItem");
  vi.spyOn(navigator, "language", "get").mockReturnValue("en-IN");
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function () { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function () { this.removeAttribute("open"); } });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(<MarketingAssistant />));
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const trigger = () => host.querySelector<HTMLButtonElement>('#ai-copilot-trigger-bubble')!;
const dialog = () => host.querySelector<HTMLDialogElement>('dialog')!;
const input = () => host.querySelector<HTMLInputElement>('#copilot-text-input-field')!;
const answers = () => [...host.querySelectorAll<HTMLElement>('[data-sender="guide"]')];
const lastAnswer = () => answers().at(-1)!;
async function open() { await act(async () => trigger().click()); }
async function ask(message: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), message);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
}

it("opens an accessible dialog, focuses the input and closes on Escape with focus restored", async () => {
  expect(dialog().open).toBe(false); await open();
  expect(dialog().open).toBe(true); expect(document.activeElement).toBe(input());
  await act(async () => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(dialog().open).toBe(false); expect(document.activeElement).toBe(trigger());
});

it("answers the Hindi suggestion without an admin escalation, provider request or storage write", async () => {
  await open();
  const button = [...host.querySelectorAll('button')].find(button => button.textContent?.includes("Features in Hindi"))!;
  await act(async () => button.click());
  expect(lastAnswer().textContent).toContain("सुविधाएँ");
  expect(lastAnswer().textContent).not.toMatch(/Administrative Issue|Log & Dispatch/);
  expect(lastAnswer().querySelector('a[href="/product"]')).not.toBeNull();
  expect(fetch).not.toHaveBeenCalled(); expect(Storage.prototype.setItem).not.toHaveBeenCalled();
});

it("keeps an explicit Hindi request across English-keyword follow-ups and supports switching back", async () => {
  await open(); await ask("अब से केवल हिंदी में जवाब दें। प्लान बताइए।"); await ask("pricing");
  expect(lastAnswer().textContent).toContain("Owner के अतिरिक्त 15");
  expect(host.querySelector('select')?.value).toBe("hi");
  await ask("Please reply in English. What is included in this plan?");
  expect(lastAnswer().textContent).toContain("Owner + 15");
  expect(host.querySelector('select')?.value).toBe("en");
});

it("lets a chosen Hinglish language control replies to English questions", async () => {
  await open(); await act(async () => {
    const select = host.querySelector('select')!; select.value = "hinglish"; select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await ask("What are the plans?"); expect(lastAnswer().textContent).toContain("Owner ke alawa 15");
});

it("shows valid policy links and an honest reply to an unknown question", async () => {
  await open(); await ask("What is your refund policy?");
  expect(lastAnswer().querySelector('a[href="/refund-policy"]')).not.toBeNull();
  expect(lastAnswer().textContent).toContain("3 calendar days");
  await ask("What is tomorrow's weather?");
  expect(lastAnswer().textContent).toContain("do not have a verified answer");
  expect(lastAnswer().querySelector('a[href="/contact"]')).not.toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it("renders supplied text as text, sends no empty message, and does not execute markup", async () => {
  await open(); await ask("   "); expect(answers()).toHaveLength(0);
  await ask('<img src="bad" onerror="alert(1)">');
  expect(host.querySelector('[data-sender="user"]')?.textContent).toContain('<img src="bad"');
  expect(host.querySelector('[data-sender="user"] img')).toBeNull();
});

it("retains the conversation in memory when closed and reopened", async () => {
  await open(); await ask("pricing");
  await act(async () => dialog().querySelector<HTMLButtonElement>('header button')!.click());
  await open(); expect(answers()).toHaveLength(1); expect(lastAnswer().textContent).toContain("₹999/30 days");
});
