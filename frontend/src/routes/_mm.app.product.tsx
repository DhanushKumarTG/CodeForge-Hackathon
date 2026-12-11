import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AddIcon from "@mui/icons-material/Add";
import AutorenewIcon from "@mui/icons-material/Autorenew";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import BarChartOutlinedIcon from "@mui/icons-material/BarChartOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ErrorIcon from "@mui/icons-material/Error";
import FilterAltOutlinedIcon from "@mui/icons-material/FilterAltOutlined";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import HowToRegOutlinedIcon from "@mui/icons-material/HowToRegOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import RouteOutlinedIcon from "@mui/icons-material/RouteOutlined";
import VerifiedOutlinedIcon from "@mui/icons-material/VerifiedOutlined";
import ViewKanbanOutlinedIcon from "@mui/icons-material/ViewKanbanOutlined";
import WebOutlinedIcon from "@mui/icons-material/WebOutlined";
import { api, ApiError, publicMeetingDemoLink } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dateOnly, initials, SCREEN_LABEL } from "@/lib/format";
import type { LearnStage, Product } from "@/lib/types";
import { AgentTester } from "@/components/app/AgentTester";
import { LearningFlow } from "@/components/app/LearningFlow";
import {
  AppLink,
  EmptyState,
  ErrorState,
  PageLoading,
  Section,
  StatusChip,
  useToast,
} from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/product")({
  head: () => ({ meta: [{ title: "Products · MetaMate" }] }),
  component: ProductPage,
});

const SCREEN_ICON: Record<string, React.ReactNode> = {
  board: <ViewKanbanOutlinedIcon />,
  assign: <GroupAddOutlinedIcon />,
  reminders: <NotificationsActiveOutlinedIcon />,
  filter: <FilterAltOutlinedIcon />,
  approvals: <HowToRegOutlinedIcon />,
  reports: <BarChartOutlinedIcon />,
};

const JOURNEY = [
  { label: "Added", hint: "Address and demo login saved" },
  { label: "Learning", hint: "MetaMate studies the product" },
  { label: "Your review", hint: "Check what it understood" },
  { label: "Ready for demos", hint: "Prospects can book it" },
];
const journeyIndex = (s: Product["status"]) =>
  ({ draft: 0, learning: 1, failed: 1, review: 2, approved: 3 })[s];

const DEFAULT_STAGES = [
  "Open and log in",
  "Explore every menu",
  "Understand each page",
  "Write the product map",
  "Plan demo routes",
  "Practise and verify",
];

/** The backend writes "1 pages read"; this keeps the wording correct for a single item. */
const tidy = (s?: string) =>
  s?.replace(/\b1 (pages|features|routes|workflows)\b/g, (_, w: string) => `1 ${w.slice(0, -1)}`);
const screenName = (s?: string) => (s ? (SCREEN_LABEL[s] ?? s) : "Page");

function ScreenPath({ steps }: { steps: string[] }) {
  return (
    <Stack
      direction="row"
      alignItems="center"
      flexWrap="wrap"
      useFlexGap
      spacing={0.75}
      sx={{ rowGap: 0.75 }}
    >
      {steps.map((s, i) => (
        <Stack key={`${s}-${i}`} direction="row" alignItems="center" spacing={0.75}>
          <Chip size="small" variant="outlined" label={screenName(s)} />
          {i < steps.length - 1 && (
            <ArrowForwardIcon sx={{ fontSize: 14, color: "text.secondary" }} />
          )}
        </Stack>
      ))}
    </Stack>
  );
}

function DemoEmbedSection({ product }: { product: Product }) {
  const toast = useToast();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const demoLinkUrl = publicMeetingDemoLink(product.id, origin);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(demoLinkUrl);
      toast("Demo link copied");
    } catch {
      toast("Could not copy demo link", "error");
    }
  };

  return (
    <Section
      title="Embed on your landing page"
      subtitle="Use this single link in your View Demo button. Each visit starts a new meeting session and joins it automatically."
      action={
        <Button
          component={AppLink}
          to="/meeting/new/$productId"
          params={{ productId: product.id }}
          target="_blank"
          size="small"
          variant="outlined"
          startIcon={<OpenInNewIcon />}
        >
          Open demo link
        </Button>
      }
    >
      <Stack spacing={2}>
        <Box>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.75 }}>
            <Typography variant="overline" color="text.secondary">
              Product demo link
            </Typography>
            <Button size="small" startIcon={<ContentCopyIcon />} onClick={() => void copyLink()}>
              Copy link
            </Button>
          </Stack>
          <Box
            component="pre"
            sx={{
              m: 0,
              p: 1.5,
              borderRadius: 1,
              bgcolor: "action.hover",
              fontFamily: "monospace",
              fontSize: "0.8125rem",
              overflowX: "auto",
              whiteSpace: "pre-wrap",
              wordBreak: "break-all",
            }}
          >
            {demoLinkUrl}
          </Box>
        </Box>

        <Typography variant="caption" color="text.secondary">
          Opening this link automatically calls the session-creation API and routes the visitor
          straight into the new meeting room.
        </Typography>
      </Stack>
    </Section>
  );
}

/* ------------------------------------------------------------------ page */
function ProductPage() {
  const { can, me } = useAuth();
  const manage = can("product.manage");
  const theme = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({
    name: "",
    url: "",
    demoUsername: "",
    demoPassword: "",
    allowedDomains: "",
  });

  const list = useQuery({
    queryKey: ["products"],
    queryFn: () => api.get<Product[]>("/products"),
    refetchInterval: (q) =>
      (q.state.data ?? []).some((p) => p.status === "learning") ? 1500 : false,
  });
  useEffect(() => {
    if (!sel && list.data?.length) setSel(list.data[0]!.id);
  }, [list.data, sel]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["products"] });
  const create = useMutation({
    mutationFn: () =>
      api.post<Product>("/products", {
        name: f.name,
        url: f.url,
        demoUsername: f.demoUsername || undefined,
        demoPassword: f.demoPassword || undefined,
        allowedDomains: f.allowedDomains
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean),
      }),
    onSuccess: (p) => {
      toast("Product added. Start learning to get it demo-ready.");
      setAdding(false);
      setSel(p.id);
      setF({ name: "", url: "", demoUsername: "", demoPassword: "", allowedDomains: "" });
      refresh();
    },
  });
  const learn = useMutation({
    mutationFn: (id: string) => api.post(`/products/${id}/learn`),
    onSuccess: () => {
      toast("Learning started");
      refresh();
    },
    onError: (e: Error) => toast(e.message, "error"),
  });
  const approve = useMutation({
    mutationFn: (id: string) => api.post(`/products/${id}/approve`),
    onSuccess: () => {
      toast("Approved. MetaMate can now demo this product.");
      refresh();
    },
    onError: (e: Error) => toast(e.message, "error"),
  });
  const route = useMutation({
    mutationFn: (a: { id: string; routeId: string; status: string }) =>
      api.put(`/products/${a.id}/routes/${a.routeId}`, { status: a.status }),
    onSuccess: refresh,
    onError: (e: Error) => toast(e.message, "error"),
  });

  if (list.isLoading) return <PageLoading />;
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />;
  const products = list.data ?? [];
  const p = products.find((x) => x.id === sel) ?? products[0];
  const err = create.error as ApiError | null;
  const map = p?.productMap ?? {};
  const stages: LearnStage[] = p?.learnProgress.stages.length
    ? p.learnProgress.stages
    : DEFAULT_STAGES.map((label): LearnStage => ({ key: label, label, status: "pending" }));
  const doneStages = stages.filter((s) => s.status === "done").length;
  const passed = p?.routes.filter((r) => r.status === "passed").length ?? 0;
  const demoLink = `/demo?workspace=${encodeURIComponent(me.entity.slug)}`;

  return (
    <>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        justifyContent="space-between"
        alignItems={{ sm: "center" }}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h2" component="h1">
            Products
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 640 }}>
            Give MetaMate a web address and a demo login. It studies the product, you check what it
            understood, then it can demo it to anyone.
          </Typography>
        </Box>
        {manage && (
          <Button
            variant="contained"
            size="large"
            startIcon={<AddIcon />}
            onClick={() => {
              create.reset();
              setAdding(true);
            }}
          >
            Add product
          </Button>
        )}
      </Stack>

      {products.length === 0 || !p ? (
        <Card
          sx={{
            p: { xs: 3, md: 6 },
            textAlign: "center",
            background: `radial-gradient(700px 300px at 50% 0%, ${theme.palette.primary.main}22, transparent 70%)`,
          }}
        >
          <Box
            sx={{
              width: 64,
              height: 64,
              mx: "auto",
              mb: 2,
              borderRadius: 1.5,
              display: "grid",
              placeItems: "center",
              bgcolor: "primary.main",
              color: "primary.contrastText",
            }}
          >
            <WebOutlinedIcon sx={{ fontSize: 34 }} />
          </Box>
          <Typography variant="h3">Teach MetaMate your first product</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3, maxWidth: 520, mx: "auto" }}>
            Add the web address and a demo account. MetaMate reads the product, writes a map of
            every feature and plans the demo routes. About a minute.
          </Typography>
          {manage && (
            <Button
              variant="contained"
              size="large"
              startIcon={<AddIcon />}
              onClick={() => setAdding(true)}
            >
              Add your first product
            </Button>
          )}
        </Card>
      ) : (
        <>
          {/* product switcher */}
          <Stack direction="row" spacing={2} sx={{ mb: 3, overflowX: "auto", pb: 0.5 }}>
            {products.map((x) => {
              const on = x.id === p.id;
              return (
                <Card
                  key={x.id}
                  sx={{
                    minWidth: 260,
                    borderColor: on ? "primary.main" : "divider",
                    boxShadow: on ? `0 0 0 2px ${theme.palette.primary.main}40` : "none",
                  }}
                >
                  <CardActionArea onClick={() => setSel(x.id)} sx={{ p: 2 }}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 1,
                          display: "grid",
                          placeItems: "center",
                          fontWeight: 700,
                          bgcolor: on ? "primary.main" : "action.selected",
                          color: on ? "primary.contrastText" : "text.primary",
                        }}
                      >
                        {initials(x.name)}
                      </Box>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography sx={{ fontWeight: 650 }} noWrap>
                          {x.name}
                        </Typography>
                        <Typography variant="caption" noWrap display="block">
                          {x.url.replace(/^https?:\/\//, "")}
                        </Typography>
                      </Box>
                      <StatusChip status={x.status} />
                    </Stack>
                  </CardActionArea>
                </Card>
              );
            })}
          </Stack>

          {/* hero */}
          <Card
            sx={{
              p: { xs: 2.5, md: 3.5 },
              mb: 3,
              position: "relative",
              overflow: "hidden",
              background: `radial-gradient(800px 320px at 0% 0%, ${theme.palette.primary.main}26, transparent 60%), radial-gradient(600px 300px at 100% 100%, ${theme.palette.violet}22, transparent 60%), ${theme.palette.background.paper}`,
            }}
          >
            <Stack
              direction={{ xs: "column", md: "row" }}
              justifyContent="space-between"
              spacing={3}
              alignItems={{ md: "flex-start" }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="h2" component="h2">
                    {p.name}
                  </Typography>
                  <StatusChip status={p.status} />
                </Stack>
                <Typography
                  component="a"
                  href={p.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    mt: 0.75,
                    color: "accent",
                    textDecoration: "none",
                    "&:hover": { textDecoration: "underline" },
                  }}
                >
                  {p.url} <OpenInNewIcon sx={{ fontSize: 15 }} />
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: 560 }}>
                  {p.status === "approved"
                    ? `Approved ${dateOnly(p.approvedAt)}. Prospects can request a demo of ${p.name} right now.`
                    : p.status === "review"
                      ? "MetaMate finished learning. Read what it understood below, then approve it for demos."
                      : p.status === "learning"
                        ? "MetaMate is exploring the product. This page updates by itself."
                        : p.status === "failed"
                          ? "Learning did not finish. Check the details on the left and try again."
                          : "Start learning so MetaMate can study the product."}
                </Typography>
              </Box>
              <Stack
                direction="row"
                spacing={1.25}
                flexWrap="wrap"
                useFlexGap
                sx={{ flexShrink: 0 }}
              >
                {p.status === "approved" && (
                  <Button
                    component={AppLink}
                    to="/demo"
                    search={{ workspace: me.entity.slug, product: p.id }}
                    target="_blank"
                    variant="contained"
                    startIcon={<PlayArrowRoundedIcon />}
                  >
                    Try it as a prospect
                  </Button>
                )}
                {manage && p.status === "review" && (
                  <Button
                    variant="contained"
                    startIcon={<VerifiedOutlinedIcon />}
                    onClick={() => approve.mutate(p.id)}
                    disabled={approve.isPending}
                  >
                    Approve for demos
                  </Button>
                )}
                {manage && p.status !== "learning" && (
                  <Button
                    variant="outlined"
                    startIcon={<AutorenewIcon />}
                    onClick={() => learn.mutate(p.id)}
                    disabled={learn.isPending}
                  >
                    {p.learnedAt ? "Learn again" : "Start learning"}
                  </Button>
                )}
              </Stack>
            </Stack>
            {p.status === "learning" && <LinearProgress sx={{ mt: 3 }} />}
          </Card>

          <Section
            title="How MetaMate learned your product"
            subtitle="Start to end, step by step. It updates live while MetaMate works."
          >
            <LearningFlow p={p} />
          </Section>
          <Box sx={{ mb: 3 }} />

          {manage && (
            <>
              <AgentTester p={p} />
              <Box sx={{ mb: 3 }} />
            </>
          )}

          <Grid container spacing={2.5}>
            <Grid size={12}>
              <Stack spacing={2.5}>
                <Section
                  title="Connection"
                  subtitle="How MetaMate signs in and where it is allowed to go"
                >
                  <Grid container spacing={3}>
                    <Grid size={{ xs: 12, md: 4 }}>
                      <Typography variant="overline" color="text.secondary">
                        Demo login
                      </Typography>
                      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 0.5 }}>
                        <LockOutlinedIcon fontSize="small" sx={{ color: "text.secondary" }} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                            {p.demoUsername ?? "No demo login"}
                          </Typography>
                          <Typography variant="caption">
                            {p.hasDemoSecret ? "Password stored encrypted" : "No password saved"}
                          </Typography>
                        </Box>
                      </Stack>
                    </Grid>
                    <Grid size={{ xs: 12, md: 4 }}>
                      <Typography variant="overline" color="text.secondary">
                        MetaMate stays inside
                      </Typography>
                      <Stack
                        direction="row"
                        spacing={0.75}
                        flexWrap="wrap"
                        useFlexGap
                        sx={{ mt: 0.5 }}
                      >
                        {p.allowedDomains.length ? (
                          p.allowedDomains.map((d) => (
                            <Chip key={d} size="small" variant="outlined" label={d} />
                          ))
                        ) : (
                          <Typography variant="caption">Any page on the web address</Typography>
                        )}
                      </Stack>
                    </Grid>
                    <Grid size={{ xs: 12, md: 4 }}>
                      <Typography variant="overline" color="text.secondary">
                        Limits
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.5 }}>
                        Reads up to {p.pageLimit} pages
                      </Typography>
                      <Typography variant="caption">
                        It never changes anything in the product.
                      </Typography>
                      {p.status === "approved" && (
                        <Typography
                          variant="caption"
                          display="block"
                          sx={{ wordBreak: "break-all", mt: 0.5 }}
                        >
                          Prospect link:{" "}
                          {typeof window !== "undefined" ? window.location.origin : ""}
                          {demoLink}
                        </Typography>
                      )}
                    </Grid>
                  </Grid>
                </Section>
                <DemoEmbedSection product={p} />
              </Stack>
            </Grid>

            <Grid size={12}>
              <Stack spacing={2.5}>
                {(map.workflows?.length ?? 0) > 0 && (
                  <Section
                    title="Workflows it can walk through"
                    subtitle="Each one is a short story MetaMate can demo"
                  >
                    <Stack spacing={2}>
                      {map.workflows!.map((w) => (
                        <Box key={w.name}>
                          <Typography sx={{ fontWeight: 650, mb: 0.75 }}>{w.name}</Typography>
                          <Stack
                            direction="row"
                            alignItems="center"
                            flexWrap="wrap"
                            useFlexGap
                            spacing={0.75}
                            sx={{ rowGap: 0.75 }}
                          >
                            {w.steps.map((s, i) => (
                              <Stack key={i} direction="row" alignItems="center" spacing={0.75}>
                                <Chip
                                  size="small"
                                  avatar={
                                    <Box
                                      component="span"
                                      sx={{ fontSize: "0.7rem", fontWeight: 700 }}
                                    >
                                      {i + 1}
                                    </Box>
                                  }
                                  label={s}
                                  variant="outlined"
                                />
                                {i < w.steps.length - 1 && (
                                  <ArrowForwardIcon
                                    sx={{ fontSize: 14, color: "text.secondary" }}
                                  />
                                )}
                              </Stack>
                            ))}
                          </Stack>
                        </Box>
                      ))}
                    </Stack>
                  </Section>
                )}

                {((map.vocabulary?.length ?? 0) > 0 || (map.avoid?.length ?? 0) > 0) && (
                  <Section
                    title="How it will speak"
                    subtitle="Words from your product, and things to stay away from"
                  >
                    <Stack spacing={2}>
                      {(map.vocabulary?.length ?? 0) > 0 && (
                        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                          {map.vocabulary!.map((v) => (
                            <Chip
                              key={v.use}
                              label={
                                <span>
                                  say <b>“{v.use}”</b>, not “{v.avoid}”
                                </span>
                              }
                            />
                          ))}
                        </Stack>
                      )}
                      {(map.avoid?.length ?? 0) > 0 && (
                        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                          {map.avoid!.map((a) => (
                            <Chip
                              key={a}
                              color="warning"
                              variant="outlined"
                              label={`Avoid: ${a}`}
                            />
                          ))}
                        </Stack>
                      )}
                    </Stack>
                  </Section>
                )}

                <Section
                  title="Demo routes"
                  subtitle="Paths MetaMate practised. A route marked “avoid” is never shown live, a teammate covers it instead."
                >
                  {p.routes.length === 0 ? (
                    <EmptyState
                      title="No routes yet"
                      text={
                        p.status === "learning"
                          ? "MetaMate is planning them now. They appear here in a moment."
                          : "MetaMate plans and rehearses demo routes while it learns the product."
                      }
                      action={
                        manage && p.status !== "learning" ? (
                          <Button
                            variant="contained"
                            startIcon={<AutorenewIcon />}
                            onClick={() => learn.mutate(p.id)}
                            disabled={learn.isPending}
                          >
                            Start learning
                          </Button>
                        ) : undefined
                      }
                    />
                  ) : (
                    <Stack spacing={1.5}>
                      {p.routes.map((r) => (
                        <Card
                          key={r.id}
                          sx={{
                            p: 2,
                            bgcolor: "elevated",
                            borderLeft: `4px solid ${r.status === "passed" ? theme.palette.success.main : r.status === "failed" ? theme.palette.error.main : theme.palette.warning.main}`,
                          }}
                        >
                          <Stack
                            direction={{ xs: "column", sm: "row" }}
                            spacing={2}
                            alignItems={{ sm: "center" }}
                            justifyContent="space-between"
                          >
                            <Box sx={{ minWidth: 0 }}>
                              <Stack direction="row" spacing={1} alignItems="center">
                                <RouteOutlinedIcon
                                  fontSize="small"
                                  sx={{ color: "text.secondary" }}
                                />
                                <Typography sx={{ fontWeight: 650 }}>{r.name}</Typography>
                                <Chip size="small" variant="outlined" label={r.persona} />
                              </Stack>
                              <Box sx={{ mt: 1 }}>
                                <ScreenPath steps={r.steps} />
                              </Box>
                              {r.note && (
                                <Typography
                                  variant="caption"
                                  color="warning.main"
                                  display="block"
                                  sx={{ mt: 0.75 }}
                                >
                                  {r.note}
                                </Typography>
                              )}
                            </Box>
                            {manage ? (
                              <TextField
                                select
                                size="small"
                                value={r.status}
                                onChange={(e) =>
                                  route.mutate({ id: p.id, routeId: r.id, status: e.target.value })
                                }
                                sx={{ width: 130, flexShrink: 0 }}
                                aria-label={`Status of ${r.name}`}
                              >
                                {["passed", "failed", "avoid"].map((s) => (
                                  <MenuItem key={s} value={s} sx={{ textTransform: "capitalize" }}>
                                    {s}
                                  </MenuItem>
                                ))}
                              </TextField>
                            ) : (
                              <StatusChip status={r.status} />
                            )}
                          </Stack>
                        </Card>
                      ))}
                    </Stack>
                  )}
                </Section>
              </Stack>
            </Grid>
          </Grid>
        </>
      )}

      <Dialog open={adding} onClose={() => setAdding(false)} maxWidth="sm" fullWidth>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <DialogTitle>Add a product</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {err && <Alert severity="error">{err.message}</Alert>}
              <TextField
                label="Product name"
                placeholder="TaskNest Pro"
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                required
                autoFocus
                error={!!err?.fields["name"]}
                helperText={err?.fields["name"]}
              />
              <TextField
                label="Web address"
                placeholder="https://app.yourproduct.com"
                value={f.url}
                onChange={(e) => setF({ ...f, url: e.target.value })}
                required
                error={!!err?.fields["url"]}
                helperText={
                  err?.fields["url"] ??
                  "Where MetaMate logs in. Addresses ending in .example use the built-in sample."
                }
              />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  label="Demo account username"
                  value={f.demoUsername}
                  onChange={(e) => setF({ ...f, demoUsername: e.target.value })}
                />
                <TextField
                  label="Demo account password"
                  type="password"
                  value={f.demoPassword}
                  onChange={(e) => setF({ ...f, demoPassword: e.target.value })}
                  autoComplete="new-password"
                  helperText="Stored encrypted"
                />
              </Stack>
              <TextField
                label="Allowed domains"
                value={f.allowedDomains}
                onChange={(e) => setF({ ...f, allowedDomains: e.target.value })}
                placeholder="app.yourproduct.com, docs.yourproduct.com"
                error={!!err?.fields["allowedDomains"]}
                helperText={
                  err?.fields["allowedDomains"] ?? "Optional. MetaMate stays inside these sites."
                }
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button variant="text" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={create.isPending}>
              {create.isPending ? "Adding…" : "Add product"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
