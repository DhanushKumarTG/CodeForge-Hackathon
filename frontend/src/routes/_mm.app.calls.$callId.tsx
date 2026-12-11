import { Link as RouterLink, createFileRoute } from "@tanstack/react-router";
import { Box, Button, Chip, Grid, Stack, Typography, useTheme } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import SentimentDissatisfiedOutlinedIcon from "@mui/icons-material/SentimentDissatisfiedOutlined";
import PersonAddAltOutlinedIcon from "@mui/icons-material/PersonAddAltOutlined";
import LightbulbOutlinedIcon from "@mui/icons-material/LightbulbOutlined";
import { api } from "@/lib/api";
import { clock, dateTime, duration, SCREEN_LABEL } from "@/lib/format";
import type { CallDetail } from "@/lib/types";
import { InsightsPanel } from "@/components/app/InsightsPanel";
import {
  ActorAvatar,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoading,
  Section,
  StatCard,
  StatusChip,
} from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/calls/$callId")({
  head: () => ({ meta: [{ title: "Call report · MetaMate" }] }),
  component: CallReport,
});

const ICON = {
  question: <HelpOutlineIcon fontSize="small" />,
  confusion: <SentimentDissatisfiedOutlinedIcon fontSize="small" />,
  handoff: <PersonAddAltOutlinedIcon fontSize="small" />,
  feature_gap: <LightbulbOutlinedIcon fontSize="small" />,
} as const;
const LABEL = {
  question: "Asked",
  confusion: "Got lost",
  handoff: "Teammate joined",
  feature_gap: "Missing feature",
} as const;

function CallReport() {
  const { callId } = Route.useParams();
  const theme = useTheme();
  const q = useQuery({
    queryKey: ["call", callId],
    queryFn: () => api.get<CallDetail>(`/calls/${callId}`),
    refetchInterval: (query) => (query.state.data?.call.status === "live" ? 4000 : false),
  });
  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const { call, report, handoffs, transcript } = q.data!;
  const color = {
    question: theme.palette.info.main,
    confusion: theme.palette.warning.main,
    handoff: theme.palette.success.main,
    feature_gap: theme.palette.violet,
  } as const;

  return (
    <>
      <Button
        component={RouterLink}
        to="/app/calls"
        startIcon={<ArrowBackIcon />}
        variant="text"
        sx={{ mb: 1, ml: -1 }}
      >
        All calls
      </Button>
      <PageHeader
        title={call.prospectName}
        subtitle={`${call.prospectCompany ?? "No company given"} · ${call.product} · ${dateTime(call.startedAt)}`}
        actions={<StatusChip status={call.status} />}
      />

      <Box sx={{ mb: 2.5 }}>
        <Section title="Summary">
          <Typography>{call.summary ?? "The call is still in progress."}</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
            {call.goal && <Chip variant="outlined" label={`Goal: ${call.goal}`} />}
            {call.nextStep && <Chip color="primary" label={`Next step: ${call.nextStep}`} />}
            <Chip variant="outlined" label={call.mode === "team" ? "Team mode" : "Solo mode"} />
            {call.rating !== null && (
              <Chip
                variant="outlined"
                label={call.rating === 1 ? "Prospect liked it" : "Prospect was not happy"}
              />
            )}
          </Stack>
        </Section>
      </Box>

      <InsightsPanel detail={q.data!} />

      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Length" value={duration(call.durationSec)} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Questions" value={report.counts.questions} tone="blue" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Lost moments" value={report.counts.confusions} tone="orange" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Missing features" value={report.counts.featureGaps} tone="violet" />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Section title="Timeline" subtitle="What happened, in order">
            {report.timeline.length === 0 ? (
              <EmptyState title="Nothing recorded yet" />
            ) : (
              <Stack spacing={0}>
                {report.timeline.map((t, i) => (
                  <Stack
                    key={i}
                    direction="row"
                    spacing={2}
                    sx={{ py: 1.25, borderTop: i ? `1px solid ${theme.palette.divider}` : 0 }}
                    alignItems="flex-start"
                  >
                    <Typography
                      variant="caption"
                      sx={{ width: 44, pt: 0.25, fontVariantNumeric: "tabular-nums" }}
                    >
                      {clock(t.atSec)}
                    </Typography>
                    <Box sx={{ color: color[t.type], pt: 0.1, display: "flex" }}>
                      {ICON[t.type]}
                    </Box>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {LABEL[t.type]}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {t.label}
                      </Typography>
                    </Box>
                  </Stack>
                ))}
              </Stack>
            )}
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Stack spacing={2.5}>
            <Section title="Shown on screen">
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {report.covered.length ? (
                  report.covered.map((s) => <Chip key={s} label={SCREEN_LABEL[s] ?? s} />)
                ) : (
                  <Typography color="text.secondary">Nothing yet</Typography>
                )}
              </Stack>
            </Section>
            <Section title="Teammates">
              {handoffs.length === 0 ? (
                <Typography color="text.secondary">No teammate was needed.</Typography>
              ) : (
                <Stack spacing={1.5}>
                  {handoffs.map((h) => (
                    <Stack
                      key={h.id}
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                    >
                      <Box>
                        <Typography sx={{ fontWeight: 600 }}>
                          {h.person ?? "Team follow-up"}
                        </Typography>
                        <Typography variant="caption">
                          {h.topicLabel}
                          {h.role ? ` · ${h.role}` : ""}
                          {h.bookedSlot ? ` · ${dateTime(h.bookedSlot)}` : ""}
                        </Typography>
                      </Box>
                      <StatusChip status={h.status} />
                    </Stack>
                  ))}
                </Stack>
              )}
            </Section>
          </Stack>
        </Grid>
      </Grid>

      <Box sx={{ mt: 2.5 }}>
        <Section title="Transcript">
          <Stack spacing={1.25}>
            {transcript
              .filter((t) => t.type !== "action")
              .map((t) => (
                <Stack key={t.id} direction="row" spacing={2}>
                  <Typography variant="caption" sx={{ width: 44, pt: 0.25 }}>
                    {clock(t.atSec)}
                  </Typography>
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="flex-start"
                    sx={{ width: 130, flexShrink: 0 }}
                  >
                    {t.type === "handoff" ? (
                      <Box sx={{ width: 24 }} />
                    ) : (
                      <ActorAvatar
                        who={
                          t.type === "agent_said"
                            ? "ai"
                            : t.type === "teammate_said"
                              ? "human"
                              : "prospect"
                        }
                        size={24}
                      />
                    )}
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 600,
                        color:
                          t.type === "agent_said"
                            ? "aiText"
                            : t.type === "teammate_said"
                              ? "humanText"
                              : "text.primary",
                      }}
                    >
                      {t.type === "prospect_said"
                        ? call.prospectName.split(" ")[0]
                        : t.type === "agent_said"
                          ? "MetaMate"
                          : t.type === "teammate_said"
                            ? (t.who ?? "Teammate")
                            : "Update"}
                    </Typography>
                  </Stack>
                  <Typography
                    variant="body2"
                    color={t.type === "handoff" ? "text.secondary" : "text.primary"}
                  >
                    {t.body}
                  </Typography>
                </Stack>
              ))}
          </Stack>
        </Section>
      </Box>
    </>
  );
}
