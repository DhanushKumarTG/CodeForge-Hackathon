import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  MenuItem,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { RolesResponse, RoutingRule } from "@/lib/types";
import { ErrorState, PageHeader, PageLoading, Section, useToast } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/routing")({
  head: () => ({ meta: [{ title: "Handoff routing · MetaMate" }] }),
  component: RoutingPage,
});

function RoutingPage() {
  const { can } = useAuth();
  const manage = can("routing.manage");
  const toast = useToast();
  const qc = useQueryClient();
  const rules = useQuery({
    queryKey: ["routing"],
    queryFn: () => api.get<RoutingRule[]>("/routing"),
  });
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => api.get<RolesResponse>("/roles") });
  const [draft, setDraft] = useState<RoutingRule[]>([]);
  useEffect(() => {
    if (rules.data) setDraft(rules.data);
  }, [rules.data]);

  const save = useMutation({
    mutationFn: () =>
      api.put("/routing", {
        rules: draft
          .filter((d) => d.roleId)
          .map((d) => ({
            topic: d.topic,
            roleId: d.roleId,
            backupRoleId: d.backupRoleId || null,
            alwaysHuman: d.alwaysHuman,
          })),
      }),
    onSuccess: () => {
      toast("Routing saved");
      qc.invalidateQueries({ queryKey: ["routing"] });
    },
  });

  if (rules.isLoading || roles.isLoading) return <PageLoading />;
  if (rules.isError) return <ErrorState error={rules.error} onRetry={() => rules.refetch()} />;
  const callRoles = (roles.data?.roles ?? []).filter(
    (r) => r.canJoinCalls || r.key === "admin" || r.key === "owner",
  );
  const upd = (topic: string, p: Partial<RoutingRule>) =>
    setDraft((d) => d.map((r) => (r.topic === topic ? { ...r, ...p } : r)));
  const err = save.error as ApiError | null;

  return (
    <>
      <PageHeader
        title="Handoff routing"
        subtitle="When a prospect asks about a topic, MetaMate asks the first role. If nobody there is free, it tries the backup, then books a follow-up."
        actions={
          manage ? (
            <Button variant="contained" onClick={() => save.mutate()} disabled={save.isPending}>
              Save routing
            </Button>
          ) : undefined
        }
      />
      {err && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {err.message}
        </Alert>
      )}
      <Section padded={false}>
        <Box sx={{ overflowX: "auto" }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>When the prospect asks about</TableCell>
                <TableCell>Ask this role first</TableCell>
                <TableCell>Then this backup</TableCell>
                <TableCell>Always a person</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {draft.map((r) => (
                <TableRow key={r.topic}>
                  <TableCell>
                    <Typography sx={{ fontWeight: 600 }}>{r.label}</Typography>
                  </TableCell>
                  <TableCell sx={{ minWidth: 220 }}>
                    <TextField
                      select
                      value={r.roleId ?? ""}
                      onChange={(e) => upd(r.topic, { roleId: e.target.value })}
                      disabled={!manage}
                      aria-label={`Role for ${r.label}`}
                    >
                      {callRoles.map((x) => (
                        <MenuItem key={x.id} value={x.id}>
                          {x.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </TableCell>
                  <TableCell sx={{ minWidth: 220 }}>
                    <TextField
                      select
                      value={r.backupRoleId ?? ""}
                      onChange={(e) => upd(r.topic, { backupRoleId: e.target.value || null })}
                      disabled={!manage}
                      slotProps={{ select: { displayEmpty: true } }}
                      aria-label={`Backup for ${r.label}`}
                    >
                      <MenuItem value="">No backup</MenuItem>
                      {callRoles.map((x) => (
                        <MenuItem key={x.id} value={x.id}>
                          {x.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={r.alwaysHuman}
                      onChange={(e) => upd(r.topic, { alwaysHuman: e.target.checked })}
                      disabled={!manage}
                      inputProps={{ "aria-label": `Always a person for ${r.label}` }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Section>
      <Stack sx={{ mt: 2 }}>
        <Typography variant="caption">
          “Always a person” means MetaMate never answers that topic itself. Pricing and security are
          good candidates.
        </Typography>
      </Stack>
    </>
  );
}
