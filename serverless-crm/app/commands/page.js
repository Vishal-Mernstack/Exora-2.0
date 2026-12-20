import { requireFeature } from "../../lib/server/auth.js";
import { CommandView } from "../command-view.js";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }) {
  return <CommandView user={await requireFeature("commands")} q={await searchParams} />;
}
