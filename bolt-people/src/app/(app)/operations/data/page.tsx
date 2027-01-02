import { requireAdmin } from "@/lib/auth";
import { JobLog } from "@/components/job-log";

export default async function ImportLog() { await requireAdmin(); return <JobLog kind="IMPORT" />; }
