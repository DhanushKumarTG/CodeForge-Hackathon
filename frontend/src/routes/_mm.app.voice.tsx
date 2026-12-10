import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ConfirmationNumberOutlinedIcon from "@mui/icons-material/ConfirmationNumberOutlined";
import ExploreOffOutlinedIcon from "@mui/icons-material/ExploreOffOutlined";
import ExtensionOutlinedIcon from "@mui/icons-material/ExtensionOutlined";
import QuestionAnswerOutlinedIcon from "@mui/icons-material/QuestionAnswerOutlined";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ago, dateOnly } from "@/lib/format";
import type { Ticket, Voice } from "@/lib/types";
import { HBars } from "@/components/app/charts";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoading,
  Section,
  StatCard,
  StatusChip,
  useToast,
} from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/voice")({
  head: () => ({ meta: [{ title: "Product Voice · MetaMate" }] }),
  component: VoicePage,
});

function VoicePage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const v = useQuery({ queryKey: ["voice"], queryFn: () => api.get<Voice>("/voice") });
  const tickets = useQuery({
    queryKey: ["tickets"],
    queryFn: () => api.get<Ticket[]>("/voice/tickets"),
  });
  const [draft, setDraft] = useState<{ title: string; body: string; feature?: string } | null>(
    null,
  );

  const create = useMutation({
    mutationFn: (d: { title: string; body: string; feature?: string }) =>
      api.post<Ticket>("/voice/tickets", d),
    onSuccess: () => {
      toast("Draft ticket created");
      setDraft(null);
      qc.invalidateQueries({ queryKey: ["tickets"] });
    },
  });
  const setStatus = useMutation({
    mutationFn: (a: { id: string; status: string }) =>
      api.patch(`/voice/tickets/${a.id}`, { status: a.status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tickets"] }),
    onError: (e: Error) => toast(e.message, "error"),
  });

  if (v.isLoading) return <PageLoading />;
  if (v.isError) return <ErrorState error={v.error} onRetry={() => v.refetch()} />;
  const d = v.data!;
  const totalQuestions = d.topics.reduce((n, t) => n + t.count, 0);
  const lostMoments = d.confusing.reduce((n, c) => n + c.count, 0);

  return (
    <>
      <PageHeader
        title="Product Voice"
        subtitle="What prospects asked for and where they got lost, across every demo. Use it to decide what to build or explain better."
      />
      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            label="Questions asked"
            value={totalQuestions}
            hint="Across every demo"
            icon={<QuestionAnswerOutlinedIcon />}
            tone="ai"
          />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            label="Missing features"
            value={d.gaps.length}
            hint="Asked for, not in the product"
            icon={<ExtensionOutlinedIcon />}
            tone="violet"
          />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            label="Lost moments"
            value={lostMoments}
            hint="Where prospects got confused"
            icon={<ExploreOffOutlinedIcon />}
            tone="orange"
          />
        </Grid>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            label="Draft tickets"
            value={tickets.data?.length ?? 0}
            hint="Ready for your tracker"
            icon={<ConfirmationNumberOutlinedIcon />}
            tone="human"
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Section
            fill
            title="Most asked-for features"
            subtitle="Things prospects wanted that the product does not do today"
          >
            {d.gaps.length === 0 ? (
              <EmptyState
                title="No gaps recorded"
                text="When a prospect asks for something missing, it shows up here."
              />
            ) : (
              <Stack spacing={0}>
                {d.gaps.map((g, i) => (
                  <Stack
                    key={g.feature}
                    direction="row"
                    alignItems="center"
                    spacing={2}
                    sx={{ py: 1.5, borderTop: i ? "1px solid" : 0, borderColor: "divider" }}
                  >
                    <Chip
                      color="secondary"
                      label={`${g.asks}×`}
                      sx={{ minWidth: 48, fontWeight: 700 }}
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600 }}>{g.feature}</Typography>
                      <Typography variant="caption">
                        {g.calls} call{g.calls === 1 ? "" : "s"} · last {ago(g.lastAsked)} ·{" "}
                        {g.prospects.join(", ")}
                      </Typography>
                    </Box>
                    {can("tickets.manage") && (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<ConfirmationNumberOutlinedIcon />}
                        onClick={() =>
                          setDraft({
                            title: `Add ${g.feature}`,
                            body: `Prospects asked for ${g.feature} in ${g.calls} demo call${g.calls === 1 ? "" : "s"}.`,
                            feature: g.feature,
                          })
                        }
                      >
                        Draft ticket
                      </Button>
                    )}
                  </Stack>
                ))}
              </Stack>
            )}
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Section fill title="Topics asked about">
            {d.topics.length === 0 ? (
              <Typography color="text.secondary">No topics yet.</Typography>
            ) : (
              <HBars
                tone="violet"
                items={d.topics.map((t) => ({ label: t.label, value: t.count }))}
              />
            )}
          </Section>
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 4 }}>
          <Section fill title="Where prospects get lost" subtitle="Screens that caused confusion">
            {d.confusing.length === 0 ? (
              <Typography color="text.secondary">No confusion recorded.</Typography>
            ) : (
              <HBars
                tone="orange"
                items={d.confusing.map((c) => ({
                  label: c.label,
                  value: c.count,
                  note: `${c.count} time${c.count === 1 ? "" : "s"}`,
                }))}
              />
            )}
          </Section>
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 4 }}>
          <Section fill title="Latest questions">
            <Stack spacing={1.5}>
              {d.recent.map((r) => (
                <Box key={r.id}>
                  <Typography variant="body2">“{r.text}”</Typography>
                  <Typography variant="caption">
                    {r.prospect}
                    {r.company ? `, ${r.company}` : ""} · {ago(r.at)}
                  </Typography>
                </Box>
              ))}
              {d.recent.length === 0 && (
                <Typography color="text.secondary">Nothing yet.</Typography>
              )}
            </Stack>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Section fill title="Draft tickets" subtitle="Ready to copy into your tracker">
            {(tickets.data?.length ?? 0) === 0 ? (
              <Typography color="text.secondary">
                No tickets yet. Draft one from a missing feature.
              </Typography>
            ) : (
              <Stack spacing={1.5}>
                {tickets.data!.map((t) => (
                  <Stack
                    key={t.id}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    spacing={2}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600 }} noWrap>
                        {t.title}
                      </Typography>
                      <Typography variant="caption">
                        {t.author ?? "Someone"} · {dateOnly(t.createdAt)}
                      </Typography>
                    </Box>
                    {can("tickets.manage") ? (
                      <TextField
                        select
                        size="small"
                        value={t.status}
                        onChange={(e) => setStatus.mutate({ id: t.id, status: e.target.value })}
                        sx={{ width: 110, flexShrink: 0 }}
                        aria-label="Ticket status"
                      >
                        {["draft", "open", "closed"].map((s) => (
                          <MenuItem key={s} value={s} sx={{ textTransform: "capitalize" }}>
                            {s}
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : (
                      <StatusChip status={t.status} />
                    )}
                  </Stack>
                ))}
              </Stack>
            )}
          </Section>
        </Grid>
      </Grid>

      <Dialog open={!!draft} onClose={() => setDraft(null)} maxWidth="sm" fullWidth>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft) create.mutate(draft);
          }}
        >
          <DialogTitle>Draft a product ticket</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                label="Title"
                value={draft?.title ?? ""}
                onChange={(e) => setDraft((p) => p && { ...p, title: e.target.value })}
                error={!!(create.error as ApiError | null)?.fields["title"]}
                required
              />
              <TextField
                label="Details"
                value={draft?.body ?? ""}
                onChange={(e) => setDraft((p) => p && { ...p, body: e.target.value })}
                multiline
                minRows={4}
              />
              <Typography variant="caption">
                The ticket links back to the calls where this was asked.
              </Typography>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button variant="text" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={create.isPending}>
              Create draft
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
