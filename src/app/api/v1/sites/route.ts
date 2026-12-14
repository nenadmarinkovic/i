import { reject } from "@/lib/cli-api";
import { fetchDokploySnapshot, getDokployConfig } from "@/lib/dokploy";
import { certificatesFor, uptimeFor } from "@/lib/machine";
import {
  daysLeft,
  domainUrl,
  groupByProject,
  liveSite,
  projectStatus,
  projectUrl,
  siteIssues,
  siteState,
  sortProjects,
  STATE_LABEL,
  STATUS_RANK,
} from "@/lib/sites";

export async function GET(request: Request) {
  const rejected = reject(request);
  if (rejected) return rejected;
  if (!getDokployConfig()) return Response.json({ configured: false, error: null, sites: [] });
  const result = await fetchDokploySnapshot();
  if (!result.ok) return Response.json({ configured: true, error: result.error, sites: [] });

  const { services, fetchedAt, dokployUrl } = result.snapshot;
  const [certificates, probes] = await Promise.all([
    certificatesFor(services).catch(() => []),
    uptimeFor(services).catch(() => []),
  ]);
  const certs = new Map(certificates.map((c) => [c.host, c]));
  const uptime = new Map(probes.map((p) => [p.host, p]));
  const now = Date.parse(fetchedAt);

  const sites = sortProjects(groupByProject(services))
    .map((group) => {
      const status = projectStatus(group);
      const issues = siteIssues(group, certs, uptime, now);
      const state = siteState(status, issues);
      return {
        name: group.name,
        status,
        state,
        label: STATE_LABEL[state],
        url: liveSite(group)?.url ?? null,
        dokploy: projectUrl(dokployUrl, group),
        issues,
        services: group.services.map((s) => ({
          name: s.name,
          type: s.type,
          status: s.status,
          image: s.image,
          source: s.source?.label ?? null,
          lastDeploy: s.lastDeploy,
          updatedAt: s.updatedAt,
        })),
        domains: group.services.flatMap((s) =>
          s.domains.map((d) => {
            const cert = certs.get(d.host);
            const probe = uptime.get(d.host);
            return {
              host: d.host,
              url: domainUrl(d),
              status: probe?.status ?? null,
              ms: probe?.ms ?? null,
              error: probe?.error ?? null,
              certDays: cert ? daysLeft(cert, now) : null,
              issuer: cert?.issuer ?? null,
            };
          }),
        ),
      };
    })
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || (a.issues.length ? 0 : 1) - (b.issues.length ? 0 : 1));

  return Response.json({ configured: true, error: null, checkedAt: fetchedAt, dokployUrl, sites });
}
