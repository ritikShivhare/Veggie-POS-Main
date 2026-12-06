import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import {
  getWebsiteHelpReply, HELP_WELCOME, requestedHelpLanguage,
  type HelpLanguage, type HelpReply, type LanguageChoice,
} from "../../../../shared/publicWebsiteHelp";
import { isAppLink, marketingAppUrl } from "../hosting";

type Message = { id: number; sender: "user" | "guide"; text: string; answer?: HelpReply };
const ui = {
  en: { title: "Aatmyam Pos website guide", open: "Ask Aatmyam", close: "Close website guide", send: "Send message", placeholder: "Ask about plans, features or a demo…", label: "Your question", language: "Reply language", automatic: "Auto", facts: "Answers from our public website. No access to restaurant records.", you: "You", demo: "Book a demo", pricing: "Plans & limits", features: "Features in Hindi 🇮🇳" },
  hi: { title: "Aatmyam Pos वेबसाइट सहायक", open: "Aatmyam से पूछें", close: "वेबसाइट सहायक बंद करें", send: "संदेश भेजें", placeholder: "प्लान, सुविधाओं या डेमो के बारे में पूछें…", label: "आपका सवाल", language: "जवाब की भाषा", automatic: "अपने-आप", facts: "हमारी public website से जवाब। निजी restaurant records की पहुँच नहीं।", you: "आप", demo: "डेमो माँगें", pricing: "प्लान और सीमाएँ", features: "हिंदी में सुविधाएँ 🇮🇳" },
  hinglish: { title: "Aatmyam Pos website guide", open: "Aatmyam se poochhein", close: "Website guide band karein", send: "Message bhejein", placeholder: "Plans, features ya demo ke baare mein poochhein…", label: "Aapka sawaal", language: "Jawab ki language", automatic: "Auto", facts: "Public website se jawab. Private restaurant records ka access nahi.", you: "Aap", demo: "Demo maangein", pricing: "Plans aur limits", features: "Features in Hindi 🇮🇳" },
};

/** Public FAQ guide: no fetch, account context, analytics event or persistent conversation storage. */
export default function MarketingAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [choice, setChoice] = useState<LanguageChoice>("auto");
  const [language, setLanguage] = useState<HelpLanguage>("en");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [topic, setTopic] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const composing = useRef(false);
  const text = ui[language];

  useEffect(() => {
    if (navigator.language.toLowerCase().startsWith("hi")) setLanguage("hi");
  }, []);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (isOpen) {
      if (!element.open) element.showModal();
      field.current?.focus();
    } else if (element.open) element.close();
  }, [isOpen]);
  useEffect(() => {
    const element = log.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages]);

  const close = () => { setIsOpen(false); trigger.current?.focus(); };
  const send = (question = input, override?: LanguageChoice) => {
    const message = question.trim().slice(0, 1000);
    if (!message) return;
    const answer = getWebsiteHelpReply({ message, language: override || choice, previousLanguage: language, previousTopic: topic });
    const requested = requestedHelpLanguage(message) || (override && override !== "auto" ? override : null);
    if (requested) setChoice(requested);
    setLanguage(answer.language);
    setTopic(answer.topic);
    setInput("");
    setMessages(previous => [...previous.slice(-38),
      { id: nextId.current++, sender: "user", text: message } as Message,
      { id: nextId.current++, sender: "guide", text: answer.text, answer } as Message,
    ]);
  };
  return <>
    <button ref={trigger} id="ai-copilot-trigger-bubble" type="button" aria-haspopup="dialog" aria-expanded={isOpen}
      aria-controls="aatmyam-website-guide" onClick={() => setIsOpen(true)}
      className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full border border-[#2E332D] bg-[#181A18] px-4 py-3 text-sm text-[#FBF9F5] shadow-lg hover:bg-[#567234] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#567234]">
      <MessageCircle size={20} aria-hidden="true" /><span>{text.open}</span>
    </button>
    <dialog ref={dialog} id="aatmyam-website-guide" aria-labelledby="website-guide-title" aria-modal="true"
      onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === dialog.current) close(); }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-[100dvh] max-h-[100dvh] w-full max-w-[440px] border-0 bg-transparent p-0 text-[#1C1E1B] backdrop:bg-black/40">
      <div className="flex h-full min-h-0 flex-col bg-[#FBF9F5] shadow-xl">
        <header className="shrink-0 bg-[#181A18] p-4 text-[#FBF9F5]">
          <div className="flex items-center justify-between gap-2">
            <h2 id="website-guide-title" className="font-serif text-lg">{text.title}</h2>
            <button type="button" onClick={close} aria-label={text.close} className="rounded-lg p-2 hover:bg-white/15"><X size={20} /></button>
          </div>
          <label className="mt-3 flex items-center justify-between gap-2 text-xs">
            <span>{text.language}</span>
            <select value={choice} aria-label={text.language} className="rounded-lg border border-white/30 bg-[#181A18] p-2 text-sm"
              onChange={event => {
                const value = event.target.value as LanguageChoice;
                setChoice(value);
                if (value !== "auto") setLanguage(value);
              }}>
              <option value="auto">{text.automatic}</option><option value="hi">हिंदी</option><option value="hinglish">Hinglish</option><option value="en">English</option>
            </select>
          </label>
        </header>
        <div ref={log} role="log" aria-live="polite" aria-relevant="additions" aria-label={text.title}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          <div className="max-w-[95%] rounded-2xl border border-[#EAE5DA] bg-[#F4F0E8] p-3 text-sm leading-relaxed">{HELP_WELCOME[language]}</div>
          {messages.map(message => <article key={message.id} data-sender={message.sender}
            className={`max-w-[95%] rounded-2xl border p-3 text-sm leading-relaxed ${message.sender === "user" ? "ml-auto border-[#2E332D] bg-[#181A18] text-white" : "mr-auto border-[#EAE5DA] bg-[#F4F0E8]"}`}>
            <span className="mb-1 block text-xs opacity-70">{message.sender === "user" ? text.you : "Aatmyam Pos"}</span>
            <div className="whitespace-pre-line break-words" lang={message.answer?.language === "hi" ? "hi" : undefined}>{message.text}</div>
            {message.answer && <div className="mt-3 flex flex-wrap gap-2">
              {message.answer.links.map(link => <a key={link.path} href={isAppLink(link.path) ? marketingAppUrl(link.path) : link.path}
                className="rounded-lg border border-[#D5E3C8] bg-[#FBF9F5] px-2 py-1 text-xs font-semibold text-[#456026] underline underline-offset-2">{link.label}</a>)}
            </div>}
          </article>)}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 border-t border-[#EAE5DA] p-3 text-xs">
          <button type="button" className="rounded-lg border border-[#D5E3C8] p-2" onClick={() => send("Aatmyam Pos की मुख्य सुविधाएँ हिंदी में बताइए।", "hi")}>{text.features}</button>
          <button type="button" className="rounded-lg border border-[#D5E3C8] p-2" onClick={() => send(({ en: "What are the plans and limits?", hi: "प्लान की कीमत और staff तथा order की सीमाएँ क्या हैं?", hinglish: "Plans ki kimat aur staff aur order limits kya hain?" })[language])}>{text.pricing}</button>
          <button type="button" className="rounded-lg border border-[#D5E3C8] p-2" onClick={() => send(({ en: "How do I book a demo?", hi: "डेमो कैसे माँगें?", hinglish: "Demo kaise maangein?" })[language])}>{text.demo}</button>
        </div>
        <form onSubmit={event => { event.preventDefault(); if (!composing.current) send(); }} className="shrink-0 border-t border-[#EAE5DA] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <label htmlFor="copilot-text-input-field" className="sr-only">{text.label}</label>
          <div className="flex gap-2">
            <input ref={field} id="copilot-text-input-field" value={input} maxLength={1000} autoComplete="off"
              onChange={event => setInput(event.target.value)} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
              onKeyDown={event => { if (event.key === "Enter" && (event.nativeEvent.isComposing || composing.current)) event.preventDefault(); }}
              placeholder={text.placeholder} className="min-w-0 flex-1 rounded-xl border border-[#D5E3C8] bg-white p-3 text-base focus-visible:outline-2 focus-visible:outline-[#567234]" />
            <button type="submit" disabled={!input.trim()} aria-label={text.send} className="rounded-xl bg-[#181A18] px-3 text-white disabled:opacity-40"><Send size={20} /></button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-[#5A6056]">{text.facts}</p>
        </form>
      </div>
    </dialog>
  </>;
}
