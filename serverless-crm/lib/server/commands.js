import "server-only";
import { dayKey, validDay, textField } from "../policy.mjs";

// A small nearest-neighbour intent classifier. The vocabulary comes exclusively from
// these examples. Personal names and free-form notes never go to a model endpoint.
const examples = {
  assign: [
    "assign task to",
    "create a task for",
    "ask to",
    "give a task to",
    "give",
    "assign",
    "schedule for",
    "remind to",
    "tell to",
    "set up a task for",
    "can you assign to",
    "have",
  ],
  transfer: [
    "reassign task to",
    "move task to",
    "transfer task to",
    "hand over task to",
    "give existing task to",
    "reassign to",
    "move to",
    "transfer to",
  ],
  refer: [
    "send candidate to hr",
    "refer to hr",
    "forward lead to hr",
    "send to hr for a call",
    "share student with hr",
    "ask hr to call",
    "have hr talk to",
    "connect candidate with hr",
    "hr should call",
    "let hr speak to",
  ],
  in: [
    "clock me in",
    "check in",
    "start my shift",
    "mark my attendance",
    "punch in",
    "mark me present",
    "check me in",
  ],
  out: [
    "clock me out",
    "check out",
    "end my shift",
    "punch out",
    "check me out",
    "finish my shift",
  ],
};
const tokens = (s) => s.toLowerCase().match(/[a-z]+/g) || [];
const samples = Object.entries(examples).flatMap(([kind, phrases]) =>
  phrases.map((phrase) => ({ kind, words: new Set(tokens(phrase)) })),
);
const weights = new Map();
for (const { words } of samples)
  for (const word of words) weights.set(word, (weights.get(word) || 0) + 1);
for (const [word, n] of weights) weights.set(word, Math.log(1 + samples.length / n) ** 2);
function size(words) {
  return Math.sqrt([...words].reduce((sum, w) => sum + (weights.get(w) || 0), 0));
}
export function classify(text) {
  const input = new Set(tokens(text)),
    norm = size(input);
  let best = 0,
    match;
  for (const { kind, words } of samples) {
    const dot = [...words].reduce((sum, w) => sum + (input.has(w) ? weights.get(w) : 0), 0);
    const score = dot / (norm * size(words));
    if (score > best) {
      best = score;
      match = kind;
    }
  }
  return best >= 0.43 ? match : undefined;
}

export class CommandError extends Error {}
export function refuse(reason = "syntax") {
  throw new CommandError(reason);
}
function plain(value, max) {
  return textField(value.replace(/^[“"']|[”"']$/g, ""), max);
}
function task(kind, owner, work, dueDate) {
  const student = /^(?:the )?student\s/i.test(owner);
  owner = plain(owner.replace(/^(?:the )?(?:student|user|employee|manager)\s+/i, ""), 254);
  work = plain(
    work.replace(/^(?:(?:a|the|an)\s+)?(?:existing\s+)?task(?:\s+called)?[\s:]+/i, ""),
    160,
  );
  if (/^(?:a |the )?task$/i.test(work) || /^(?:someone|everyone|all|other student)$/i.test(owner))
    refuse();
  return kind === "transfer"
    ? { kind, owner, student, work }
    : { kind, owner, student, title: work, dueDate };
}

export function parseCommand(input, now = new Date()) {
  const s = textField(input, 420)
    .replace(/\s+/gu, " ")
    .replace(/[.!?]+$/, "")
    .replace(
      /^(?:(?:please|kindly|can you|could you|would you|i want you to|i want to|exora)[, ]+)+/i,
      "",
    );
  if (
    /\b(?:don't|don’t|do not|never|cancel|undo|instead|except|not)\b/i.test(s) ||
    /(?:;|\band(?: then)?\s+(?:assign|reassign|send|refer|clock|check|transfer|move|give|ask|mark)\b)/i.test(
      s,
    )
  )
    refuse();
  const today = dayKey(now);
  const head = s.split(/[:“"]/)[0];
  const prediction = classify(head);
  // Classifications must also pass a complete grammar before a proposal is possible.
  if (
    /^(?:(?:clock|check|punch)[ -]?(?:me )?(in|out)|(?:start|end|finish) (?:my )?shift|mark (?:my attendance|me present))(?: (?:now|today))?$/i.test(
      s,
    )
  ) {
    const kind = /out$|out (?:today|now)$|^(?:end|finish)/i.test(s) ? "out" : "in";
    if (classify(s.replace(/(clock|check|punch)(in|out)/i, "$1 $2")) !== kind) refuse();
    return { kind, day: today };
  }
  const hr =
    s.match(
      /^(?:send|refer|forward|share|connect) (?:the )?(?:(?:candidate|lead|student) )?(.+?) (?:to|with) (?:the )?(?:hr|human resources)(?: team)?(?:\s*(?:[:,-]|for |to )\s*(.+))?$/i,
    ) ||
    s.match(
      /^(?:(?:ask|have|let) (?:the )?hr (?:to )?|hr should )(?:call|talk to|speak to|contact) (?:candidate |lead )?(.+?)(?:\s*:\s*(.+))?$/i,
    );
  if (hr && (prediction === "refer" || classify(s.split(":")[0]) === "refer")) {
    return {
      kind: "refer",
      candidate: plain(hr[1], 120),
      note: hr[2] ? textField(hr[2], 300) : "Please contact this candidate and share an update.",
    };
  }
  let dueDate = today;
  const date = s.match(/\s+(?:(?:due(?: on)?|by|on|for)\s+)?(today|tomorrow|\d{4}-\d{2}-\d{2})$/i);
  if (date) {
    const value = date[1].toLowerCase();
    if (value === "tomorrow") dueDate = dayKey(new Date(now.getTime() + 86400000));
    else if (value !== "today") {
      try {
        dueDate = validDay(value);
      } catch {
        refuse("date");
      }
    }
  } else if (
    /\b(?:by|due|next)\s+(?:\d|mon|tue|wed|thu|fri|sat|sun|next|this)|\b(?:tomorrow|today) at\b/i.test(
      s,
    )
  )
    refuse("date");
  const body = date ? s.slice(0, date.index) : s;
  const transfer = /^(?:move|reassign|transfer|hand over|give (?:the )?existing task)\b/i.test(
    body,
  );
  const kind = transfer ? "transfer" : "assign";
  if (
    !/^(?:assign|give|ask|tell|remind|have|create|set up|schedule|move|reassign|transfer|hand over)\s/i.test(
      body,
    )
  )
    refuse();
  const intent = classify(body.replace(/"[^"]*"|“[^”]*”/g, " ").split(":")[0]);
  if (
    intent !== kind &&
    classify(
      body
        .split(" ")
        .slice(0, transfer ? 3 : 1)
        .join(" "),
    ) !== kind
  )
    refuse();
  if (transfer && date) refuse("date");
  if (!transfer) {
    const recipientFirst =
      body.match(
        /^(?:assign|give|schedule|create|set up) (?:(?:a |the )?task )?(?:to|for) (.+?)\s*:\s*(.+)$/i,
      ) ||
      body.match(
        /^(?:assign|give|schedule|create|set up) (?:a |the )?task (?:to|for) (.+?) (?:to |for |called |named )(.+)$/i,
      ) ||
      body.match(/^(?:ask|tell|remind|have) (.+?) to (.+)$/i) ||
      body.match(
        /^(?:give|assign) (?!a task |the task |task )(.+?) (?:(?:a|the) )?task(?:\s+(?:of|to)\s+|:\s*|\s+)(.+)$/i,
      ) ||
      body.match(/^(?:assign|give) (?!(?:(?:a |the )?task)\b)([^:]+?)\s*:\s*(.+)$/i);
    if (recipientFirst) return task(kind, recipientFirst[1], recipientFirst[2], dueDate);
  }
  const workFirst = body.match(
    /^(?:assign|give|create|schedule|move|reassign|transfer|set up|hand over) (.+) (?:to|for) (.+)$/i,
  );
  if (workFirst) return task(kind, workFirst[2], workFirst[1], dueDate);
  refuse();
}
