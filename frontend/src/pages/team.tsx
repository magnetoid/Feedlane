import { Check, Minus } from "lucide-react";
import { PageHeader, Panel, Section } from "@/components/page";
import { PreviewNote } from "@/components/preview-note";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MEMBERS, PERMISSIONS, ROLE_LABEL, type Role } from "@/data/previews";
import { dateTime, timeAgo } from "@/lib/format";
import { useStore } from "@/state/store";

/*
  Preview of the team: who's in the workspace, which shops they can see, and what each role
  can do. Janus has its own row: it can read and draft, never approve or publish.
*/

const ROLES: Role[] = ["owner", "admin", "publisher", "editor", "viewer"];

export function TeamPage() {
  const { settings } = useStore();
  const shopNames = (shops: string[] | "all") =>
    shops === "all" ? "All shops" : shops.map((id) => settings.shops.find((s) => s.id === id)?.name ?? id).join(" and ");

  return (
    <>
      <PageHeader
        title="Team"
        description="Who can see, edit and publish in this workspace, and in which shops. Approving rule changes and deciding on held runs need publishing permission."
        actions={<Button disabled>Invite someone</Button>}
      />
      <PreviewNote>Team management is part of Feedlane itself, not a plugin.</PreviewNote>

      <div className="space-y-10">
        <Section title="People">
          <Panel className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Shops</TableHead>
                  <TableHead className="pr-5">Last active</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {MEMBERS.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="py-3 pl-5 font-medium text-ink">{m.name}</TableCell>
                    <TableCell>{ROLE_LABEL[m.role]}</TableCell>
                    <TableCell className="text-ink-2">{shopNames(m.shops)}</TableCell>
                    <TableCell className="pr-5 text-ink-2" title={m.invited ? undefined : dateTime(m.lastActive)}>
                      {m.invited ? `Invited ${timeAgo(m.lastActive)}, not joined yet` : m.you ? "Now" : timeAgo(m.lastActive)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell className="py-3 pl-5 font-medium text-ink">Janus</TableCell>
                  <TableCell>Assistant</TableCell>
                  <TableCell className="text-ink-2">Shops with Janus on</TableCell>
                  <TableCell className="pr-5 text-ink-2">Drafts only, never publishes</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Panel>
        </Section>

        <Section title="What each role can do">
          <Panel className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Permission</TableHead>
                  {ROLES.map((r) => (
                    <TableHead key={r} className="text-center">
                      {ROLE_LABEL[r]}
                    </TableHead>
                  ))}
                  <TableHead className="pr-5 text-center">Janus</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {PERMISSIONS.map((p) => (
                  <TableRow key={p.label}>
                    <TableCell className="py-2.5 pl-5 text-ink">{p.label}</TableCell>
                    {ROLES.map((r) => (
                      <TableCell key={r} className="text-center">
                        <Allowed yes={p.roles.includes(r)} />
                      </TableCell>
                    ))}
                    <TableCell className="pr-5 text-center">
                      <Allowed yes={p.janus} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
          <p className="mt-2 max-w-[80ch] text-xs text-ink-2">
            A shop-level role applies only in the shops listed for that person. Platform suspension of a workspace can only be lifted
            by the platform, whatever the role.
          </p>
        </Section>
      </div>
    </>
  );
}

function Allowed({ yes }: { yes: boolean }) {
  return yes ? (
    <span className="inline-flex items-center gap-1 text-live">
      <Check className="size-4" aria-hidden />
      <span className="text-xs">Yes</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-ink-3">
      <Minus className="size-4" aria-hidden />
      <span className="text-xs">No</span>
    </span>
  );
}
