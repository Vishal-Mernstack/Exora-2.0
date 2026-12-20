"use client";
import { useRef, useState } from "react";

// Cards and forms are rendered on the server. Only a drag begun here can submit one.
export function BoardDrag({ children }) {
  const active = useRef(null);
  const [target, setTarget] = useState("");
  function clear() {
    active.current = null;
    setTarget("");
  }
  function start(e) {
    const card = e.target.closest("[data-card]");
    if (!card || e.target.closest("details")) {
      e.preventDefault();
      return;
    }
    active.current = card;
    e.dataTransfer.setData("text/plain", "task");
    e.dataTransfer.effectAllowed = "move";
  }
  function over(e) {
    if (!active.current) return;
    const lane = e.target.closest("[data-lane]")?.dataset.lane;
    if (!lane || lane === active.current.dataset.card) {
      setTarget("");
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setTarget(lane);
  }
  function drop(e) {
    e.preventDefault();
    const card = active.current,
      lane = e.target.closest("[data-lane]")?.dataset.lane;
    clear();
    if (!card || !lane || lane === card.dataset.card || !e.currentTarget.contains(card)) return;
    const form = card.querySelector("form");
    const button = form.querySelector('button[value="' + lane + '"]');
    if (button) form.requestSubmit(button);
  }
  return (
    <div
      className="board"
      data-target={target}
      onDragStart={start}
      onDragOver={over}
      onDragEnd={clear}
      onDrop={drop}
    >
      {children}
    </div>
  );
}
