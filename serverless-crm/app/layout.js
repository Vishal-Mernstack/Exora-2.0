import localFont from "next/font/local";
import "./globals.css";
import "./workspace.css";

// Reuse the variable font bundled in the pinned Next package, with no third-party requests.
const geist = localFont({
  src: "../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  weight: "100 900",
  display: "swap",
});
export const metadata = { title: "Exora CRM", description: "Manage your leads, tasks and team." };
export const runtime = "nodejs";
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={geist.className}>
      <body>{children}</body>
    </html>
  );
}
