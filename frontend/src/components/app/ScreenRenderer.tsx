import { useEffect, useRef, useState } from "react";
import { Box, Chip, Stack, Typography, useTheme } from "@mui/material";
import { BASE } from "@/lib/api";
import { SCREEN_LABEL } from "@/lib/format";

/** The shared screen of the sample product, TaskNest. The agent or a teammate changes `screen`. */
const COLUMNS = [
  {
    name: "To do",
    cards: [
      { t: "Pune to Mumbai, 40 cartons", team: "Dispatch" },
      { t: "Cold chain, Kochi", team: "Cold chain" },
    ],
  },
  {
    name: "In progress",
    cards: [
      { t: "Bengaluru hub transfer", team: "Dispatch" },
      { t: "Retail restock, Delhi", team: "Retail" },
    ],
  },
  { name: "Done", cards: [{ t: "Chennai pickup", team: "Dispatch" }] },
];

function Card1({
  title,
  team,
  hot,
  children,
}: {
  title: string;
  team?: string;
  hot?: boolean;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        p: 1.25,
        borderRadius: 1,
        bgcolor: "elevated",
        border: `1px solid ${hot ? theme.palette.primary.main : theme.palette.divider}`,
        boxShadow: hot ? `0 0 0 3px ${theme.palette.primary.main}33` : "none",
        transition: "all .3s",
      }}
    >
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      {team && <Typography variant="caption">{team}</Typography>}
      {children}
    </Box>
  );
}

export function ScreenRenderer({
  screen,
  compact = false,
}: {
  screen: string;
  compact?: boolean | undefined;
}) {
  const theme = useTheme();
  const bars = [62, 78, 55, 90, 71, 84];
  const body = (() => {
    switch (screen) {
      case "assign":
        return (
          <Stack spacing={1.5} sx={{ maxWidth: 420 }}>
            <Card1 title="Bengaluru hub transfer">
              <Stack direction="row" spacing={1} sx={{ mt: 1 }} alignItems="center">
                <Typography variant="caption">Assign to</Typography>
                <Chip size="small" color="primary" label="Dispatch team" />
              </Stack>
            </Card1>
            <Stack spacing={0.75}>
              {["Dispatch team", "Cold chain", "Retail"].map((t) => (
                <Box
                  key={t}
                  sx={{
                    px: 1.5,
                    py: 0.75,
                    borderRadius: 1.5,
                    border: `1px solid ${t === "Dispatch team" ? theme.palette.primary.main : theme.palette.divider}`,
                    bgcolor:
                      t === "Dispatch team" ? `${theme.palette.primary.main}22` : "transparent",
                  }}
                >
                  <Typography variant="body2">{t}</Typography>
                </Box>
              ))}
            </Stack>
          </Stack>
        );
      case "reminders":
        return (
          <Stack spacing={1.5} sx={{ maxWidth: 420 }}>
            <Card1 title="Cold chain, Kochi" team="Cold chain" hot>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Chip size="small" label="Remind me" color="primary" />
                <Chip size="small" variant="outlined" label="Tomorrow, 9:00" />
              </Stack>
            </Card1>
            <Typography variant="caption">Reminders go to the card owner and the team.</Typography>
          </Stack>
        );
      case "filter":
        return (
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1}>
              <Chip
                size="small"
                color="primary"
                label="Team: Dispatch"
                onDelete={() => undefined}
              />
              <Chip size="small" variant="outlined" label="Add filter" />
            </Stack>
            <Stack direction="row" spacing={1.5}>
              {[COLUMNS[0]!.cards[0]!, COLUMNS[1]!.cards[0]!].map((c) => (
                <Box key={c.t} sx={{ flex: 1 }}>
                  <Card1 title={c.t} team={c.team} />
                </Box>
              ))}
            </Stack>
          </Stack>
        );
      case "approvals":
        return (
          <Stack spacing={1.5} sx={{ maxWidth: 440 }}>
            <Card1 title="Retail restock, Delhi" team="Retail" hot>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }} alignItems="center">
                <Chip size="small" color="warning" label="Waiting for approval" />
                <Chip size="small" color="primary" label="Approve" />
              </Stack>
            </Card1>
            <Typography variant="caption">
              A manager signs off before the card can close.
            </Typography>
          </Stack>
        );
      case "reports":
        return (
          <Stack spacing={1.5}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Closed on time, last 6 weeks
            </Typography>
            <Stack
              direction="row"
              alignItems="flex-end"
              spacing={1.5}
              sx={{ height: compact ? 90 : 130 }}
            >
              {bars.map((b, i) => (
                <Box
                  key={i}
                  sx={{
                    flex: 1,
                    height: `${b}%`,
                    borderRadius: 1,
                    bgcolor: i === 3 ? "primary.main" : "action.selected",
                  }}
                />
              ))}
            </Stack>
          </Stack>
        );
      default:
        return (
          <Stack direction="row" spacing={1.5} alignItems="flex-start">
            {COLUMNS.map((col) => (
              <Box key={col.name} sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="overline" color="text.secondary">
                  {col.name}
                </Typography>
                <Stack spacing={1} sx={{ mt: 0.75 }}>
                  {col.cards.map((c) => (
                    <Card1
                      key={c.t}
                      title={c.t}
                      team={c.team}
                      hot={screen === "board" && col.name === "In progress" && c === col.cards[0]}
                    />
                  ))}
                </Stack>
              </Box>
            ))}
          </Stack>
        );
    }
  })();

  return (
    <Box
      sx={{
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: 1.5,
        overflow: "hidden",
        bgcolor: "background.paper",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{
          px: 1.5,
          py: 1,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: "elevated",
        }}
      >
        {["#f28b7d", "#f5b041", "#5fd38d"].map((c) => (
          <Box key={c} sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: c }} />
        ))}
        <Typography variant="caption" sx={{ ml: 1, flex: 1 }}>
          tasknest.example / {SCREEN_LABEL[screen] ?? screen}
        </Typography>
      </Stack>
      <Box sx={{ p: compact ? 1.5 : 2.5, minHeight: compact ? 190 : 280 }}>{body}</Box>
    </Box>
  );
}

/** The real product, live in the window. `screen` is a path on the product's own site. */
/**
 * The product as the server's signed-in browser sees it, refreshed a couple of times a second.
 * The next picture is loaded off screen first, so the window never flashes blank.
 */
export function RemoteImage({
  token,
  screen,
  point = "",
  height,
  onBroken,
}: {
  token: string;
  screen: string;
  /** The control MetaMate is pointing at, drawn as a mouse pointer on the picture. */
  point?: string;
  height: number | string;
  onBroken: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const fails = useRef(0);
  // The parent re-renders often (the call polls every couple of seconds). Keeping the callback in a ref means
  // the picture loop only restarts when the page or screen really changes.
  const broken = useRef(onBroken);
  broken.current = onBroken;
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const url = `${BASE}/demo/${encodeURIComponent(token)}/frame?screen=${encodeURIComponent(screen)}${point ? `&point=${encodeURIComponent(point)}` : ""}&t=${Date.now()}`;
      const img = new Image();
      img.onload = () => {
        if (!alive) return;
        fails.current = 0;
        setSrc(url);
        timer = setTimeout(next, 1200);
      };
      img.onerror = () => {
        if (!alive) return;
        // After a few misses (too many windows open, browser missing) fall back to the plain page.
        if (++fails.current >= 3) return broken.current();
        timer = setTimeout(next, 2500);
      };
      img.src = url;
    };
    next();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [token, screen, point]);
  return src ? (
    <Box
      component="img"
      src={src}
      alt="The product, shown live"
      sx={{
        display: "block",
        width: "100%",
        height,
        objectFit: "contain",
        objectPosition: "center top",
        bgcolor: "transparent",
      }}
    />
  ) : (
    <Box sx={{ height, display: "grid", placeItems: "center" }}>
      <Typography variant="body2" color="text.secondary">
        Signing in to the product…
      </Typography>
    </Box>
  );
}

function LiveFrame({
  url,
  screen,
  height,
  token,
}: {
  url: string;
  screen: string;
  height: number | string;
  token?: string | undefined;
}) {
  const [broken, setBroken] = useState(false);
  const theme = useTheme();
  const base = new URL(url);
  let target = base.toString();
  try {
    if (screen.startsWith("/")) target = new URL(screen, base).toString();
  } catch {
    /* keep the home page */
  }
  return (
    <Box
      sx={{
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: 1.5,
        overflow: "hidden",
        bgcolor: "background.paper",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{
          px: 1.5,
          py: 1,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: "elevated",
        }}
      >
        {["#f28b7d", "#f5b041", "#5fd38d"].map((c) => (
          <Box key={c} sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: c }} />
        ))}
        <Typography variant="caption" noWrap sx={{ ml: 1, flex: 1 }}>
          {target.replace(/^https?:\/\//, "")}
        </Typography>
        <Typography
          component="a"
          href={target}
          target="_blank"
          rel="noreferrer noopener"
          variant="caption"
          sx={{ color: "accent", whiteSpace: "nowrap" }}
        >
          Open in a new tab
        </Typography>
      </Stack>
      {token && !broken ? (
        <RemoteImage
          token={token}
          screen={screen}
          height={height}
          onBroken={() => setBroken(true)}
        />
      ) : (
        <Box
          component="iframe"
          key={target}
          src={target}
          title="The product, live"
          loading="lazy"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          sx={{ display: "block", width: "100%", height, border: 0, bgcolor: "#fff" }}
        />
      )}
    </Box>
  );
}

/** Shows the live product when it has an address, otherwise the drawn sample screens. */
export function ProductWindow({
  screen,
  url,
  compact,
  height = 460,
  remoteToken,
}: {
  screen: string;
  url?: string | null;
  compact?: boolean | undefined;
  height?: number | string;
  /** The demo link's token. When set, the product is shown signed in through the server's browser. */
  remoteToken?: string | undefined;
}) {
  return url ? (
    <LiveFrame url={url} screen={screen} height={height} token={remoteToken} />
  ) : (
    <ScreenRenderer screen={screen} compact={compact} />
  );
}
