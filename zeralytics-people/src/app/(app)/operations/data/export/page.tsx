import { requireAdmin } from "@/lib/auth";
import { JobLog } from "@/components/job-log";

export default async function ExportLog() { await requireAdmin(); return <JobLog kind="EXPORT" />; }
