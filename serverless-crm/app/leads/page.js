import { RecordList } from "../record-list.js";
export const dynamic = "force-dynamic";
export default async function Leads({ searchParams }) {
  return <RecordList collection="leads" query={await searchParams} />;
}
