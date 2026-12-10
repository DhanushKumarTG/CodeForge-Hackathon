import { Link as RouterLink, createFileRoute } from "@tanstack/react-router";
import {
  Box,
  Button,
  Chip,
  Grid,
  IconButton,
  InputAdornment,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import PhoneInTalkOutlinedIcon from "@mui/icons-material/PhoneInTalkOutlined";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import ThumbUpAltOutlinedIcon from "@mui/icons-material/ThumbUpAltOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dateTime, duration } from "@/lib/format";
import type { CallListItem, CallStats, InboxItem } from "@/lib/types";
import { DayBars, HBars } from "@/components/app/charts";
import {
  AppLink,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoading,
  Section,
  StatCard,
  StatusChip,
  useToast,
} from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/")({
  head: () => ({ meta: [{ title: "Dashboard · MetaMate" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { me, can } = useAuth();
  const toast = useToast();
  const seeAll = can("calls.read_all");
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: () => api.get<CallStats>("/calls/stats"),
    enabled: seeAll,
  });
  const calls = useQuery({
    queryKey: ["calls", "recent"],
    queryFn: () => api.get<{ items: CallListItem[] }>("/calls?limit=6"),
    enabled: can("calls.read_all", "calls.read_own"),
  });
  const inbox = useQuery({
    queryKey: ["inbox"],
    queryFn: () => api.get<InboxItem[]>("/handoffs/inbox"),
    enabled: can("handoff.respond"),
  });

  const link =
    typeof window !== "undefined"
      ? `${window.location.origin}/demo?workspace=${encodeURIComponent(me.entity.slug)}`
      : "";
  const copy = async () => {
    await navigator.clipboard.writeText(link).catch(() => undefined);
    toast("Demo request link copied");
  };

  if (seeAll && stats.isLoading) return <PageLoading />;
  const s = stats.data;
  const waiting = (inbox.data ?? []).filter((i) => i.status === "invited");

  return (
    <>
      <PageHeader
        title={`Hello, ${me.fullName.split(" ")[0]}`}
        subtitle={`Here is how demos are going at ${me.entity.name}.`}
        actions={
          <Button
            component={AppLink}
            to="/demo"
            search={{ workspace: me.entity.slug }}
            target="_blank"
            variant="outlined"
            endIcon={<OpenInNewIcon fontSize="small" />}
          >
            Try a demo as a prospect
          </Button>
        }
      />
      {stats.isError && <ErrorState error={stats.error} onRetry={() => stats.refetch()} />}

      {waiting.length > 0 && (
        <Box
          sx={{
            mb: 3,
            p: 2,
            borderRadius: 1.5,
            border: "1px solid",
            borderColor: "warning.main",
            bgcolor: "action.hover",
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
            <Typography sx={{ fontWeight: 600 }}>
              {waiting[0]!.prospectName} is waiting for you in a live demo.
            </Typography>
            <Button
              component={AppLink}
              to="/app/handoff/$handoffId"
              params={{ handoffId: waiting[0]!.id }}
              variant="contained"
            >
              Open
            </Button>
          </Stack>
        </Box>
      )}

      {s && (
        <Grid container spacing={2.5} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              label="Demo calls"
              value={s.totalCalls}
              hint={s.liveNow ? `${s.liveNow} live now` : "None live right now"}
              icon={<PhoneInTalkOutlinedIcon />}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              label="Average length"
              value={duration(s.avgDurationSec)}
              hint="Per finished call"
              icon={<TimerOutlinedIcon />}
              tone="blue"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              label="Teammate joined"
              value={`${s.humanJoinRate}%`}
              hint="Of finished calls"
              icon={<PeopleAltOutlinedIcon />}
              tone="human"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              label="Prospect rating"
              value={s.satisfaction === null ? "-" : `${s.satisfaction}%`}
              hint="Thumbs up"
              icon={<ThumbUpAltOutlinedIcon />}
              tone="orange"
            />
          </Grid>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Section title="Calls in the last 14 days">
              <DayBars data={s.callsByDay} />
            </Section>
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Section
              title="What prospects ask about"
              subtitle={`${s.questions} questions in total`}
            >
              {s.topTopics.length ? (
                <HBars items={s.topTopics.map((t) => ({ label: t.label, value: t.count }))} />
              ) : (
                <EmptyState title="No questions yet" />
              )}
            </Section>
          </Grid>
        </Grid>
      )}

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Section
            title="Recent calls"
            action={
              <Button component={RouterLink} to="/app/calls" size="small" variant="text">
                See all
              </Button>
            }
            padded={false}
          >
            {calls.isLoading ? (
              <Box sx={{ p: 2.5 }}>
                <PageLoading rows={3} />
              </Box>
            ) : (calls.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                title="No calls yet"
                text="Share the demo link with a prospect to start."
              />
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Prospect</TableCell>
                    <TableCell>When</TableCell>
                    <TableCell>Length</TableCell>
                    <TableCell>Joined</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {calls.data!.items.map((c) => (
                    <TableRow key={c.id} hover>
                      <TableCell>
                        <Typography
                          component={AppLink}
                          to="/app/calls/$callId"
                          params={{ callId: c.id }}
                          sx={{
                            fontWeight: 600,
                            color: "text.primary",
                            textDecoration: "none",
                            "&:hover": { textDecoration: "underline" },
                          }}
                        >
                          {c.prospectName}
                        </Typography>
                        <Typography variant="caption" display="block">
                          {c.prospectCompany}
                        </Typography>
                      </TableCell>
                      <TableCell>{dateTime(c.startedAt ?? c.createdAt)}</TableCell>
                      <TableCell>{duration(c.durationSec)}</TableCell>
                      <TableCell>
                        {c.joinedBy ?? <Typography variant="caption">AI only</Typography>}
                      </TableCell>
                      <TableCell>
                        <StatusChip status={c.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Section title="Share your demo" subtitle="Prospects open this link to request a demo.">
            <TextField
              value={link}
              slotProps={{
                input: {
                  readOnly: true,
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Copy">
                        <IconButton onClick={copy} aria-label="Copy link" size="small">
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
              <Chip size="small" variant="outlined" label="Solo mode: AI only" />
              <Chip size="small" variant="outlined" label="Team mode: AI plus a teammate" />
            </Stack>
          </Section>
        </Grid>
      </Grid>
    </>
  );
}
