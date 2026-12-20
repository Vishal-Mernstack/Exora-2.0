// Small inline symbols keep navigation and forms usable without icon scripts or external assets.
const symbols = {
  board: "M3 4h18v16H3z M9 4v16m6-16v16",
  chat: "M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 1-2z M8 9h9M8 13h5",
  access: "M12 2 3 6v6q1 7 9 10 8-3 9-10V6z M8 12l3 3 5-6",
  dashboard:
    "M3 4a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  leads:
    "M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4a4 4 0 0 1 0 7.5 M21 21v-2a4 4 0 0 0-3-3.8",
  tasks: "M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h10 M8 11l4 4 9-11",
  team: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M2 21h20 M16 9h3a2 2 0 0 1 2 2v10M8 7h.8m2.5 0h.7m-4 4h.8m2.5 0h.7m-4 4h.8m2.5 0h.7m-3 6v-2h2v2",
  attendance: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  referrals:
    "M5 6h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2 M3 11q9 5 18 0M12 12v3",
  commands:
    "M10 3c.9 6 2.5 8 8 9-5.5 1-7.1 3-8 9-1-6-2.4-8-8-9 5.6-1 7-3 8-9z M19 2v5m-2.5-2.5h5m-2 12v4m-2-2h4",
  plus: "M5 12h14M12 5v14",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  back: "M20 12H4m6-6-6 6 6 6",
  chevron: "m6 9 6 6 6-6",
  menu: "M4 6h16M4 12h16M4 18h16",
  refresh: "M20 9A8.5 8.5 0 0 0 5.4 6.3L3 9m0-5v5h5 M4 15a8.5 8.5 0 0 0 14.6 2.7L21 15m0 5v-5h-5",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",
  calendar:
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18M7 14h2m3 0h1m3 0h1M7 17h1m4 0h1",
  edit: "m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5M14 6l4 4",
  logout: "M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5",
  lock: "M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2M7 10V8a5 5 0 1 1 10 0v2M12 14v3",
  check: "M4 12l5 5L20 6",
  alert: "M12 8v5m0 3v.25M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  close: "M6 6l12 12M18 6 6 18",
  filter: "M3 6h18M6 12h12M9 18h6",
};
export function Icon({ name, size = 18 }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={symbols[name]} />
    </svg>
  );
}
