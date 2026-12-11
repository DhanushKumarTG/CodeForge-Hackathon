import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Grid,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ago, dateOnly, dateTime, TIMEZONES } from "@/lib/format";
import type { Entity, Plan } from "@/lib/types";
import { ErrorState, PageHeader, PageLoading, Section, useToast } from "@/components/app/ui";
import { CalendarConnectButton } from "@/components/app/OAuthButtons";

interface OAuthConnection {
  provider: string;
  purpose: string;
  email: string;
  scope: string;
  profile?: { picture?: string | null; locale?: string | null; givenName?: string | null; familyName?: string | null };
  expiresAt: string | null;
  error: string | null;
  connectedAt: string;
}

interface CalendarAvailability {
  source: "google" | "none";
  connected: boolean;
  syncedAt: string | null;
  busy: { start: string; end: string }[];
  free: { start: string; end: string }[];
}

export const Route = createFileRoute("/_mm/app/company")({
  head: () => ({ meta: [{ title: "Company and plan · MetaMate" }] }),
  component: CompanyPage,
});

const PLANS: { key: Plan; name: string; seats: number; minutes: number }[] = [
  { key: "starter", name: "Starter", seats: 5, minutes: 100 },
  { key: "team", name: "Team", seats: 20, minutes: 500 },
  { key: "business", name: "Business", seats: 100, minutes: 2000 },
];

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, (used / limit) * 100);
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between">
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {label}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {used} of {limit}
        </Typography>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={pct}
        color={pct > 90 ? "warning" : "primary"}
        sx={{ mt: 1 }}
      />
    </Box>
  );
}

function CompanyPage() {
  const { can } = useAuth();
  const manage = can("entity.manage");
  const theme = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["entity"], queryFn: () => api.get<Entity>("/entity") });
  const connections = useQuery({
    queryKey: ["oauth-connections"],
    queryFn: () => api.get<OAuthConnection[]>("/oauth/connections"),
  });
  const googleCalendar = connections.data?.find((c) => c.provider === "google" && c.purpose === "calendar");
  const availability = useQuery({
    queryKey: ["calendar-availability"],
    queryFn: () => api.get<CalendarAvailability>("/oauth/calendar/availability"),
    enabled: Boolean(googleCalendar),
  });
  const syncCalendar = useMutation({
    mutationFn: () => api.post<{ synced: boolean }>("/oauth/calendar/sync"),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["calendar-availability"] });
      qc.invalidateQueries({ queryKey: ["oauth-connections"] });
      toast(
        res.synced ? "Google Calendar availability synced" : "Could not sync Google Calendar",
        res.synced ? "success" : "error",
      );
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : "Could not sync Google Calendar", "error"),
  });
  const [f, setF] = useState({
    name: "",
    website: "",
    industry: "",
    timezone: "Asia/Kolkata",
    workStart: "09:00",
    workEnd: "18:00",
    plan: "team" as Plan,
  });
  useEffect(() => {
    const e = q.data;
    if (e)
      setF({
        name: e.name,
        website: e.website ?? "",
        industry: e.industry ?? "",
        timezone: e.timezone,
        workStart: e.workStart,
        workEnd: e.workEnd,
        plan: e.plan,
      });
  }, [q.data]);

  const save = useMutation({
    mutationFn: () =>
      api.patch("/entity", {
        name: f.name,
        website: f.website || null,
        industry: f.industry || null,
        timezone: f.timezone,
        workStart: f.workStart,
        workEnd: f.workEnd,
        plan: f.plan,
      }),
    onSuccess: () => {
      toast("Company saved");
      qc.invalidateQueries({ queryKey: ["entity"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });

  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const e = q.data!;
  const err = save.error as ApiError | null;
  const set = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement>) =>
    setF((p) => ({ ...p, [k]: ev.target.value }));

  return (
    <>
      <PageHeader
        title="Company and plan"
        subtitle={`Workspace address: ${e.slug} · created ${dateOnly(e.createdAt)}`}
      />
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Section title="Company profile">
            <Box
              component="form"
              onSubmit={(ev) => {
                ev.preventDefault();
                save.mutate();
              }}
            >
              <Stack spacing={2}>
                {err && <Alert severity="error">{err.message}</Alert>}
                <TextField
                  label="Company name"
                  value={f.name}
                  onChange={set("name")}
                  disabled={!manage}
                />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField
                    label="Website"
                    value={f.website}
                    onChange={set("website")}
                    disabled={!manage}
                    error={!!err?.fields["website"]}
                    helperText={err?.fields["website"]}
                  />
                  <TextField
                    label="Industry"
                    value={f.industry}
                    onChange={set("industry")}
                    disabled={!manage}
                  />
                </Stack>
                <Typography variant="subtitle2">Default working hours</Typography>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField
                    select
                    label="Time zone"
                    value={f.timezone}
                    onChange={set("timezone")}
                    disabled={!manage}
                  >
                    {TIMEZONES.map((t) => (
                      <MenuItem key={t} value={t}>
                        {t}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Starts"
                    type="time"
                    value={f.workStart}
                    onChange={set("workStart")}
                    disabled={!manage}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                  <TextField
                    label="Ends"
                    type="time"
                    value={f.workEnd}
                    onChange={set("workEnd")}
                    disabled={!manage}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                </Stack>
                {manage && (
                  <Box>
                    <Button type="submit" variant="contained" disabled={save.isPending}>
                      Save changes
                    </Button>
                  </Box>
                )}
              </Stack>
            </Box>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Section
            title="Usage this month"
            subtitle={`${e.usage.callsThisMonth} demo calls · ${e.usage.products} product${e.usage.products === 1 ? "" : "s"}`}
          >
            <Stack spacing={2.5}>
              <Meter label="Seats" used={e.usage.seats} limit={e.limits.seats} />
              <Meter label="Demo minutes" used={e.usage.demoMinutes} limit={e.limits.demoMinutes} />
            </Stack>
          </Section>
        </Grid>
        <Grid size={12}>
          <Section
            title="Plan"
            subtitle="Plans set how many people and demo minutes you get. No payment is taken in this version."
          >
            <Grid container spacing={2}>
              {PLANS.map((p) => {
                const on = f.plan === p.key;
                return (
                  <Grid key={p.key} size={{ xs: 12, md: 4 }}>
                    <Card
                      onClick={() => manage && setF((x) => ({ ...x, plan: p.key }))}
                      sx={{
                        p: 2.5,
                        cursor: manage ? "pointer" : "default",
                        borderColor: on ? "primary.main" : "divider",
                        boxShadow: on ? `0 0 0 2px ${theme.palette.primary.main}55` : "none",
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between">
                        <Typography variant="h3">{p.name}</Typography>
                        {e.plan === p.key && <Chip size="small" color="primary" label="Current" />}
                      </Stack>
                      <Typography color="text.secondary" sx={{ mt: 1 }}>
                        {p.seats} users
                      </Typography>
                      <Typography color="text.secondary">
                        {p.minutes} demo minutes a month
                      </Typography>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
            {manage && f.plan !== e.plan && (
              <Box sx={{ mt: 2 }}>
                <Button variant="contained" onClick={() => save.mutate()} disabled={save.isPending}>
                  Switch to {f.plan}
                </Button>
              </Box>
            )}
          </Section>
        </Grid>
        <Grid size={12}>
          <Section
            title="Calendar connection"
            subtitle="Let MetaMate check your real free/busy times so it only invites you when you are actually free."
          >
            <Stack spacing={1.5}>
              {googleCalendar ? (
                <>
                  <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap>
                    <Chip size="small" color="success" label="Google Calendar connected" />
                    <Typography variant="body2" color="text.secondary">
                      {googleCalendar.email}
                    </Typography>
                    {googleCalendar.error && (
                      <Typography variant="caption" color="error">
                        {googleCalendar.error}
                      </Typography>
                    )}
                    <CalendarConnectButton connected />
                    <Button
                      variant="outlined"
                      size="small"
                      disabled={syncCalendar.isPending || availability.isFetching}
                      onClick={() => syncCalendar.mutate()}
                    >
                      {syncCalendar.isPending ? "Syncing..." : "Check availability"}
                    </Button>
                  </Stack>
                  {availability.isLoading ? (
                    <Typography variant="body2" color="text.secondary">
                      Checking Google Calendar availability...
                    </Typography>
                  ) : availability.isError ? (
                    <Typography variant="caption" color="error">
                      Could not load calendar availability.
                    </Typography>
                  ) : availability.data ? (
                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 1,
                        bgcolor: theme.palette.mode === "dark" ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)",
                        border: `1px solid ${theme.palette.divider}`,
                      }}
                    >
                      <Stack spacing={1}>
                        <Typography variant="caption" color="text.secondary">
                          Last synced: {ago(availability.data.syncedAt)} · {availability.data.busy.length} busy block(s) · {availability.data.free.length} open 30-min slot(s) in the next 7 days
                        </Typography>
                        {availability.data.busy.length > 0 && (
                          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                            <Typography variant="caption" fontWeight={600}>
                              Busy:
                            </Typography>
                            {availability.data.busy.slice(0, 4).map((b) => (
                              <Chip
                                key={b.start}
                                size="small"
                                variant="outlined"
                                color="warning"
                                label={`${dateTime(b.start)} – ${dateTime(b.end)}`}
                              />
                            ))}
                          </Stack>
                        )}
                        {availability.data.free.length > 0 && (
                          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                            <Typography variant="caption" fontWeight={600}>
                              Next free slots:
                            </Typography>
                            {availability.data.free.slice(0, 4).map((s) => (
                              <Chip
                                key={s.start}
                                size="small"
                                variant="outlined"
                                color="success"
                                label={`${dateTime(s.start)} – ${dateTime(s.end)}`}
                              />
                            ))}
                          </Stack>
                        )}
                      </Stack>
                    </Box>
                  ) : null}
                </>
              ) : (
                <CalendarConnectButton connected={false} />
              )}
              <Typography variant="caption" color="text.secondary">
                MetaMate only reads when you are busy — it never reads event details or writes to your
                calendar. Microsoft Calendar support is coming soon.
              </Typography>
            </Stack>
          </Section>
        </Grid>
      </Grid>
    </>
  );
}
