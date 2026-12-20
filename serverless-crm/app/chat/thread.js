"use client";
import { useRef, useState, useTransition } from "react";
import { ask } from "./ask.js";
import { Icon } from "../icons.js";
export function Chat({ prompts }) {
  const [thread, setThread] = useState([]),
    [pending, start] = useTransition(),
    [value, setValue] = useState("");
  const box = useRef(null);
  function send(text) {
    const question = text.trim();
    if (!question || pending) return;
    setValue("");
    setThread((t) => [...t.slice(-9), { question }]);
    start(async () => {
      let response;
      try {
        response = await ask(question);
      } catch {
        response = { text: "Connection interrupted. Refresh and try again." };
      }
      setThread((t) => [...t.slice(0, -1), { question, response }]);
      requestAnimationFrame(() => box.current?.scrollIntoView({ block: "nearest" }));
    });
  }
  return (
    <section className="panel chat">
      <div className="panel-top">
        <h2>
          <Icon name="chat" />
          Ask about your workspace
        </h2>
        <button
          className="quiet"
          disabled={pending || !thread.length}
          onClick={() => setThread([])}
        >
          Clear chat
        </button>
      </div>
      <small>
        Ask one question at a time. Facts come from current records. For priorities, OpenRouter can
        rank numeric totals and predefined actions. Your question stays in Exora.
      </small>
      <div role="log" aria-label="Conversation" aria-live="polite">
        {!thread.length && (
          <div className="chat-start">
            <span className="tile">
              <Icon name="commands" />
            </span>
            <h2>What needs attention today?</h2>
            <p>Try a question below or ask for a summary.</p>
          </div>
        )}
        {thread.map(({ question, response }, i) => (
          <div className="turn" key={i}>
            <p className="question">{question}</p>
            {response ? (
              <div className="answer">
                <small>{response.source || "Exora"}</small>
                <p>{response.text}</p>
                <div className="inline-form">
                  {response.links?.map((l) => (
                    <a key={l.href} className="link" href={l.href}>
                      {l.label} →
                    </a>
                  ))}
                </div>
              </div>
            ) : (
              <p>Checking your workspace…</p>
            )}
          </div>
        ))}
      </div>
      <div className="inline-form prompts">
        {prompts.map((q) => (
          <button key={q} disabled={pending} className="quiet" onClick={() => send(q)}>
            {q}
          </button>
        ))}
      </div>
      <form
        ref={box}
        onSubmit={(e) => {
          e.preventDefault();
          send(value);
        }}
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
          maxLength={320}
          aria-label="Question"
          placeholder="Ask about your dashboard…"
          autoComplete="off"
        />
        <button disabled={pending || !value.trim()}>
          Send <Icon name="arrow" size={16} />
        </button>
      </form>
      <small>
        Only the last ten exchanges are shown. Leaving this page clears the conversation.
      </small>
    </section>
  );
}
