import { useState, type ReactNode } from "react";
import {
  Alert,
  AppBar,
  Avatar,
  Box,
  Card,
  CardContent,
  Chip,
  Grid,
  InputAdornment,
  LinearProgress,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Typography,
  useTheme,
} from "@mui/material";
import SpaceDashboardOutlinedIcon from "@mui/icons-material/SpaceDashboardOutlined";
import PhoneInTalkOutlinedIcon from "@mui/icons-material/PhoneInTalkOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import RecordVoiceOverOutlinedIcon from "@mui/icons-material/RecordVoiceOverOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import AltRouteOutlinedIcon from "@mui/icons-material/AltRouteOutlined";
import GroupOutlinedIcon from "@mui/icons-material/GroupOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import SearchIcon from "@mui/icons-material/Search";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import ThumbUpAltOutlinedIcon from "@mui/icons-material/ThumbUpAltOutlined";
import QuestionAnswerOutlinedIcon from "@mui/icons-material/QuestionAnswerOutlined";
import ExtensionOutlinedIcon from "@mui/icons-material/ExtensionOutlined";
import ExploreOffOutlinedIcon from "@mui/icons-material/ExploreOffOutlined";
import ConfirmationNumberOutlinedIcon from "@mui/icons-material/ConfirmationNumberOutlined";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { DayBars, HBars } from "@/components/app/charts";
import { LearningFlow } from "@/components/app/LearningFlow";
import { JuryCalendarShowcase } from "@/components/jury/JuryCalendarShowcase";
import {
  JURY_APP_WORKSPACE,
  juryCallsList,
  juryDashboardStats,
  juryEntityMock,
  juryRolesList,
  juryRoutingRules,
  juryUsersList,
  juryVoiceMock,
} from "@/lib/jury-app-mock";
import type { JurySalesCalendarMode } from "@/lib/jury-calendar-mock";
import { juryProductAtLearnTick } from "@/lib/jury-mock";
import { dateOnly, dateTime, duration, initials } from "@/lib/format";
import {
  ActorLegend,
  ActorTag,
  AppLink,
  PageHeader,
  Section,
  StatCard,
  StatusChip,
} from "@/components/app/ui";
import { DRAWER_WIDTH } from "@/theme/tokens";

export type JuryAppScreenId =
  | "dashboard"
  | "calls"
  | "calendar"
  | "voice"
  | "product"
  | "routing"
  | "users"
  | "roles"
  | "company";

type NavItem = { id: JuryAppScreenId; label: string; icon: ReactNode };

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [
      { id: "dashboard", label: "Dashboard", icon: <SpaceDashboardOutlinedIcon /> },
      { id: "calls", label: "Demo calls", icon: <PhoneInTalkOutlinedIcon /> },
      { id: "calendar", label: "My calendar", icon: <EventAvailableOutlinedIcon /> },
      { id: "voice", label: "Product Voice", icon: <RecordVoiceOverOutlinedIcon /> },
    ],
  },
  {
    group: "Set up",
    items: [
      { id: "product", label: "Products", icon: <Inventory2OutlinedIcon /> },
      { id: "routing", label: "Handoff routing", icon: <AltRouteOutlinedIcon /> },
      { id: "users", label: "Users", icon: <GroupOutlinedIcon /> },
      { id: "roles", label: "Roles", icon: <AdminPanelSettingsOutlinedIcon /> },
      { id: "company", label: "Company and plan", icon: <BusinessOutlinedIcon /> },
    ],
  },
];

const PLANS = [
  { key: "starter" as const, name: "Starter", seats: 5, minutes: 100 },
  { key: "team" as const, name: "Team", seats: 20, minutes: 500 },
  { key: "business" as const, name: "Business", seats: 100, minutes: 2000 },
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

function DashboardScreen() {
  const s = juryDashboardStats;
  const link =
    typeof window !== "undefined"
      ? `${window.location.origin}/demo?workspace=${encodeURIComponent(JURY_APP_WORKSPACE.slug)}`
      : "";

  return (
    <>
      <PageHeader
        title="Hello, Ravi"
        subtitle={`Here is how demos are going at ${JURY_APP_WORKSPACE.name}.`}
        actions={
          <ButtonLikeLink to="/demo" search={{ workspace: JURY_APP_WORKSPACE.slug }}>
            Try a demo as a prospect
          </ButtonLikeLink>
        }
      />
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
          <Section fill title="Calls in the last 14 days">
            <DayBars data={s.callsByDay} height={220} />
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Section fill title="What prospects ask about" subtitle={`${s.questions} questions in total`}>
            <HBars items={s.topTopics.map((t) => ({ label: t.label, value: t.count }))} />
          </Section>
        </Grid>
      </Grid>
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Section fill title="Recent calls" padded={false}>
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
                {juryCallsList.slice(0, 3).map((c) => (
                  <TableRow key={c.id} hover>
                    <TableCell>
                      <Typography sx={{ fontWeight: 600 }}>{c.prospectName}</Typography>
                      <Typography variant="caption" display="block">
                        {c.prospectCompany}
                      </Typography>
                    </TableCell>
                    <TableCell>{dateTime(c.startedAt ?? c.createdAt)}</TableCell>
                    <TableCell>{duration(c.durationSec)}</TableCell>
                    <TableCell>
                      {c.joinedBy ? (
                        <ActorTag who="human" label={c.joinedBy} />
                      ) : (
                        <ActorTag who="ai" label="AI only" />
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusChip status={c.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Section fill title="Share your demo" subtitle="Prospects open this link to request a demo.">
            <TextField
              fullWidth
              value={link}
              size="small"
              slotProps={{
                input: {
                  readOnly: true,
                  endAdornment: (
                    <InputAdornment position="end">
                      <ContentCopyIcon fontSize="small" color="disabled" />
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Section>
        </Grid>
      </Grid>
    </>
  );
}

function ButtonLikeLink({
  to,
  search,
  children,
}: {
  to: string;
  search?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Typography
      component={AppLink}
      to={to}
      search={search}
      target="_blank"
      variant="button"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        px: 2,
        py: 1,
        borderRadius: 1,
        border: 1,
        borderColor: "divider",
        textDecoration: "none",
        color: "text.primary",
        fontSize: "0.8125rem",
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      {children}
    </Typography>
  );
}

function CallsScreen() {
  const [status, setStatus] = useState("");
  const items = juryCallsList.filter((c) => !status || c.status === status);

  return (
    <>
      <PageHeader title="Demo calls" subtitle="Every demo, who joined and what came up." />
      <Section padded={false}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ px: 2.5, pt: 1, pb: 1 }}>
          <Tabs value={status} onChange={(_, v: string) => setStatus(v)} aria-label="Filter by status">
            <Tab label="All" value="" />
            <Tab label="Live" value="live" />
            <Tab label="Finished" value="ended" />
          </Tabs>
          <TextField
            sx={{ maxWidth: 280 }}
            size="small"
            placeholder="Search prospect or company"
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Stack>
        <Box sx={{ overflowX: "auto" }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Prospect</TableCell>
                <TableCell>When</TableCell>
                <TableCell>Length</TableCell>
                <TableCell>Signals</TableCell>
                <TableCell>Teammate</TableCell>
                <TableCell>Next step</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.map((c) => (
                <TableRow key={c.id} hover>
                  <TableCell>
                    <Typography sx={{ fontWeight: 600 }}>{c.prospectName}</Typography>
                    <Typography variant="caption" display="block">
                      {c.prospectCompany ?? "-"}
                      {c.isSample ? " · sample" : ""}
                    </Typography>
                  </TableCell>
                  <TableCell>{dateTime(c.startedAt ?? c.createdAt)}</TableCell>
                  <TableCell>{duration(c.durationSec)}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                      <Chip size="small" variant="outlined" label={`${c.questions} asked`} />
                      {c.confusions > 0 && (
                        <Chip size="small" color="warning" variant="outlined" label={`${c.confusions} lost`} />
                      )}
                      {c.gaps > 0 && (
                        <Chip size="small" color="secondary" variant="outlined" label={`${c.gaps} gap`} />
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    {c.joinedBy ? (
                      <ActorTag who="human" label={c.joinedBy} />
                    ) : (
                      <ActorTag who="ai" label="AI only" />
                    )}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 200 }}>
                    <Typography variant="body2" noWrap>
                      {c.nextStep ?? "-"}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <StatusChip status={c.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Section>
    </>
  );
}

function VoiceScreen() {
  const d = juryVoiceMock;
  const totalQuestions = d.topics.reduce((n, t) => n + t.count, 0);
  const lostMoments = d.confusing.reduce((n, c) => n + c.count, 0);

  return (
    <>
      <PageHeader
        title="Product Voice"
        subtitle="What prospects asked for and where they got lost, across every demo."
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
            value={d.tickets.length}
            hint="Ready for your tracker"
            icon={<ConfirmationNumberOutlinedIcon />}
            tone="human"
          />
        </Grid>
      </Grid>
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Section fill title="Top topics">
            <HBars items={d.topics.map((t) => ({ label: t.label, value: t.count }))} />
          </Section>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Section fill title="Feature gaps">
            <Stack spacing={1}>
              {d.gaps.map((g) => (
                <Stack key={g.feature} direction="row" justifyContent="space-between">
                  <Typography variant="body2">{g.feature}</Typography>
                  <Chip size="small" label={`${g.count} asks`} />
                </Stack>
              ))}
            </Stack>
          </Section>
        </Grid>
      </Grid>
    </>
  );
}

function ProductScreen() {
  const p = juryProductAtLearnTick(99);
  return (
    <>
      <PageHeader
        title="Products"
        subtitle="What MetaMate learns, rehearses, and shows on live demos."
      />
      <Card sx={{ mb: 2.5 }}>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Box>
              <Typography variant="h4">{p.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {p.url}
              </Typography>
            </Box>
            <StatusChip status={p.status} />
          </Stack>
        </CardContent>
      </Card>
      <Section title="Learning progress">
        <LearningFlow p={p} />
      </Section>
    </>
  );
}

function RoutingScreen() {
  return (
    <>
      <PageHeader
        title="Handoff routing"
        subtitle="When a prospect asks about a topic, MetaMate asks the first role, then the backup."
      />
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
              {juryRoutingRules.map((r) => (
                <TableRow key={r.topic}>
                  <TableCell>{r.label}</TableCell>
                  <TableCell>{r.roleName ?? "—"}</TableCell>
                  <TableCell>{r.backupName ?? "—"}</TableCell>
                  <TableCell>
                    <Switch checked={r.alwaysHuman} disabled size="small" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Section>
    </>
  );
}

function UsersScreen() {
  return (
    <>
      <PageHeader
        title="Users"
        subtitle="The people who run demos and answer handoffs. Roles decide who is asked about what."
      />
      <Section padded={false}>
        <Box sx={{ overflowX: "auto" }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Username</TableCell>
                <TableCell>Department</TableCell>
                <TableCell>Roles</TableCell>
                <TableCell>Availability</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {juryUsersList.map((u) => (
                <TableRow key={u.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{u.fullName}</TableCell>
                  <TableCell>{u.username}</TableCell>
                  <TableCell>{u.department ?? "—"}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                      {u.roles.map((r) => (
                        <Chip key={r.id} size="small" label={r.name} variant="outlined" />
                      ))}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={u.availability === "free" ? "success" : "warning"}
                      label={u.availability}
                    />
                  </TableCell>
                  <TableCell>
                    <StatusChip status={u.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Section>
    </>
  );
}

function RolesScreen() {
  return (
    <>
      <PageHeader
        title="Roles"
        subtitle="A role is a job on your team — which questions they answer on a call and what they can do here."
      />
      <Grid container spacing={2.5}>
        {juryRolesList.map((r) => (
          <Grid key={r.id} size={{ xs: 12, md: 6, xl: 4 }}>
            <Card sx={{ height: "100%" }}>
              <CardContent sx={{ display: "flex", flexDirection: "column", gap: 1.25, height: "100%" }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="h4">{r.name}</Typography>
                  <Stack direction="row" spacing={0.5}>
                    {r.isBuiltin && <Chip size="small" variant="outlined" label="Built in" />}
                    <Chip size="small" label={`${r.userCount} user${r.userCount === 1 ? "" : "s"}`} />
                  </Stack>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                  {r.responsibility}
                </Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {r.topics.map((t) => (
                    <Chip key={t} size="small" variant="outlined" label={t.replace(/_/g, " ")} />
                  ))}
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {r.canJoinCalls ? "Can join live demos" : "Back-office only"}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </>
  );
}

function CompanyScreen() {
  const e = juryEntityMock;
  const theme = useTheme();

  return (
    <>
      <PageHeader
        title="Company and plan"
        subtitle={`Workspace address: ${e.slug} · created ${dateOnly(e.createdAt)}`}
      />
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Section title="Company profile">
            <Stack spacing={2}>
              <TextField label="Company name" value={e.name} size="small" fullWidth slotProps={{ input: { readOnly: true } }} />
              <TextField label="Website" value={e.website ?? ""} size="small" fullWidth slotProps={{ input: { readOnly: true } }} />
              <TextField label="Industry" value={e.industry ?? ""} size="small" fullWidth slotProps={{ input: { readOnly: true } }} />
            </Stack>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Section title="Usage this month">
            <Stack spacing={2.5}>
              <Meter label="Seats" used={e.usage.seats} limit={e.limits.seats} />
              <Meter label="Demo minutes" used={e.usage.demoMinutes} limit={e.limits.demoMinutes} />
            </Stack>
          </Section>
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Section title="Plan">
            <Grid container spacing={2}>
              {PLANS.map((p) => {
                const on = e.plan === p.key;
                return (
                  <Grid key={p.key} size={{ xs: 12, md: 4 }}>
                    <Card
                      variant="outlined"
                      sx={{
                        height: "100%",
                        borderColor: on ? "primary.main" : "divider",
                        bgcolor: on ? alphaBg(theme.palette.primary.main, 0.06) : undefined,
                      }}
                    >
                      <CardContent>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="h4">{p.name}</Typography>
                          {on && <Chip size="small" color="primary" label="Current" />}
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                          {p.seats} seats · {p.minutes} demo minutes / month
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          </Section>
        </Grid>
      </Grid>
    </>
  );
}

function alphaBg(color: string, opacity: number) {
  return `color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent)`;
}

function ScreenBody({
  id,
  calendarMode,
  onCalendarMode,
}: {
  id: JuryAppScreenId;
  calendarMode: JurySalesCalendarMode;
  onCalendarMode: (m: JurySalesCalendarMode) => void;
}) {
  switch (id) {
    case "dashboard":
      return <DashboardScreen />;
    case "calls":
      return <CallsScreen />;
    case "calendar":
      return (
        <>
          <PageHeader
            title="My calendar"
            subtitle="Same view as the signed-in workspace — sample events and availability."
          />
          <JuryCalendarShowcase mode={calendarMode} onModeChange={onCalendarMode} />
        </>
      );
    case "voice":
      return <VoiceScreen />;
    case "product":
      return <ProductScreen />;
    case "routing":
      return <RoutingScreen />;
    case "users":
      return <UsersScreen />;
    case "roles":
      return <RolesScreen />;
    case "company":
      return <CompanyScreen />;
    default:
      return null;
  }
}

/** In-app workspace screens for jury (mock data, production UI components). */
export function JuryAppGallery() {
  const theme = useTheme();
  const [screen, setScreen] = useState<JuryAppScreenId>("dashboard");
  const [calendarMode, setCalendarMode] = useState<JurySalesCalendarMode>("free_now");

  return (
    <Box
      sx={{
        mx: { xs: -2, md: -3 },
        mt: { xs: -2, md: -3 },
        display: "flex",
        flexDirection: "column",
        minHeight: "calc(100vh - 0px)",
        bgcolor: "background.default",
      }}
    >
      <Alert severity="info" sx={{ borderRadius: 0 }}>
        App UI tour — same layouts as <b>/app</b> with sample data. Sign in for your live workspace.
      </Alert>
      <Box sx={{ display: "flex", flex: 1, minHeight: 0 }}>
        <Box
          sx={{
            width: { xs: 0, md: DRAWER_WIDTH },
            flexShrink: 0,
            display: { xs: "none", md: "block" },
            borderRight: `1px solid ${theme.palette.divider}`,
            overflowY: "auto",
            px: 1.5,
            py: 2,
          }}
        >
          <Typography variant="overline" color="text.secondary">
            Workspace
          </Typography>
          <Typography sx={{ fontWeight: 600, px: 1.5, mb: 2 }} noWrap>
            {JURY_APP_WORKSPACE.name}
          </Typography>
          {NAV.map((g) => (
            <List
              key={g.group}
              dense
              disablePadding
              subheader={
                <ListSubheader
                  disableSticky
                  sx={{
                    bgcolor: "transparent",
                    lineHeight: "28px",
                    fontSize: "0.68rem",
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  {g.group}
                </ListSubheader>
              }
              sx={{ mb: 1.5 }}
            >
              {g.items.map((i) => (
                <ListItemButton
                  key={i.id}
                  selected={screen === i.id}
                  onClick={() => setScreen(i.id)}
                  sx={{ mb: 0.25, "&.Mui-selected": { bgcolor: "action.selected" } }}
                >
                  <ListItemIcon sx={{ minWidth: 36, color: screen === i.id ? "accent" : "text.secondary" }}>
                    {i.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={i.label}
                    slotProps={{
                      primary: { sx: { fontSize: "0.875rem", fontWeight: screen === i.id ? 650 : 500 } },
                    }}
                  />
                </ListItemButton>
              ))}
            </List>
          ))}
        </Box>

        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <AppBar position="sticky" elevation={0} color="inherit" sx={{ borderBottom: 1, borderColor: "divider" }}>
            <Toolbar sx={{ gap: 1.5, minHeight: { xs: 52, sm: 64 } }}>
              <Box sx={{ display: { xs: "block", md: "none" }, flex: 1 }}>
                <Tabs
                  value={screen}
                  onChange={(_, v: JuryAppScreenId) => setScreen(v)}
                  variant="scrollable"
                  scrollButtons="auto"
                  aria-label="App screen"
                >
                  {NAV.flatMap((g) => g.items).map((i) => (
                    <Tab key={i.id} label={i.label} value={i.id} sx={{ textTransform: "none", minHeight: 48 }} />
                  ))}
                </Tabs>
              </Box>
              <Box sx={{ flex: 1, display: { xs: "none", md: "block" } }} />
              <Box sx={{ display: { xs: "none", md: "flex" } }}>
                <ActorLegend />
              </Box>
              <ToggleButtonGroup exclusive size="small" value="free" aria-label="Availability preview">
                <ToggleButton value="free" sx={{ textTransform: "none", px: 1.5, gap: 0.75 }} disabled>
                  <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "success.main" }} />
                  Free
                </ToggleButton>
              </ToggleButtonGroup>
              <Avatar sx={{ width: 34, height: 34, bgcolor: "primary.main", color: "primary.contrastText" }}>
                {initials("Ravi Kumar")}
              </Avatar>
            </Toolbar>
          </AppBar>

          <Box component="main" sx={{ flex: 1, overflow: "auto", p: { xs: 2, md: 3 }, maxWidth: 1200 }}>
            <ScreenBody id={screen} calendarMode={calendarMode} onCalendarMode={setCalendarMode} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}