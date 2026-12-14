import { reject } from "@/lib/cli-api";
import { readHetzner } from "@/lib/machine";
import { DASHBOARDS, readUsage } from "@/lib/usage";
import { bucketCost, usageFindings } from "@/lib/usage-parse";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const [report, hetzner] = await Promise.all([readUsage(), readHetzner()]);
  const bucket = report.bucket?.ok ? bucketCost(report.bucket.data.bytes, report.bucket.data.included) : null;
  return Response.json({
    checkedAt: new Date().toISOString(),
    ...report,
    hetzner,
    bucketMonthly: bucket,
    findings: usageFindings(report),
    dashboards: DASHBOARDS,
  });
}
