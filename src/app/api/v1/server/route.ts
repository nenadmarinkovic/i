import { reject } from "@/lib/cli-api";
import { readBackups, readDocker, readHetzner, readHost, readHostStatus } from "@/lib/machine";
import { machineFindings } from "@/lib/ops-findings";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  const [host, docker, hetzner, backups, check] = await Promise.all([
    readHost(),
    readDocker(),
    readHetzner(),
    readBackups(),
    readHostStatus(),
  ]);
  const findings = machineFindings(host, docker, hetzner, backups, host.checkedAt, check);
  return Response.json({ host, docker, hetzner, backups, check, findings });
}
