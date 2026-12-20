import { RecordList } from "../record-list.js";
export const dynamic = "force-dynamic";
export default async function Tasks({ searchParams }) {
  return <RecordList collection="tasks" query={await searchParams} />;
}
