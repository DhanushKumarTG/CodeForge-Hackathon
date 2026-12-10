import { Box, Chip, Stack, Typography, useTheme } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import AccountTreeOutlinedIcon from "@mui/icons-material/AccountTreeOutlined";
import AltRouteOutlinedIcon from "@mui/icons-material/AltRouteOutlined";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import LanguageIcon from "@mui/icons-material/Language";
import LoginOutlinedIcon from "@mui/icons-material/LoginOutlined";
import PsychologyOutlinedIcon from "@mui/icons-material/PsychologyOutlined";
import TravelExploreOutlinedIcon from "@mui/icons-material/TravelExploreOutlined";
import type { LearnStage, Product } from "@/lib/types";

const spin = keyframes`to { transform: rotate(360deg); }`;
const pulse = keyframes`0%{box-shadow:0 0 0 0 var(--glow)}70%{box-shadow:0 0 0 14px transparent}100%{box-shadow:0 0 0 0 transparent}`;
const flow = keyframes`from{background-position:0 0}to{background-position:24px 0}`;

const STAGE_ICON = [
  <LoginOutlinedIcon />,
  <TravelExploreOutlinedIcon />,
  <PsychologyOutlinedIcon />,
  <AccountTreeOutlinedIcon />,
  <AltRouteOutlinedIcon />,
  <FactCheckOutlinedIcon />,
];
/** Plain words for what each step does, so nobody has to guess. */
const STAGE_WHAT = [
  "Signs in with the demo account",
  "Opens every menu and page",
  "Works out what each page is for",
  "Writes down every feature",
  "Plans demo journeys",
  "Rehearses each journey",
];

const tidy = (s?: string) =>
  s?.replace(/\b1 (pages|features|routes|workflows)\b/g, (_, w: string) => `1 ${w.slice(0, -1)}`);

type State = LearnStage["status"];

function Connector({ left, right }: { left: State | "done"; right: State }) {
  const theme = useTheme();
  const c = theme.palette.ai;
  const live = left === "done" && right === "running";
  const solid = left === "done" && (right === "done" || right === "failed");
  return (
    <Box
      sx={{
        flex: "1 1 24px",
        minWidth: 24,
        height: 4,
        alignSelf: "flex-start",
        mt: "34px",
        borderRadius: 1,
        background: solid
          ? c
          : live
            ? `repeating-linear-gradient(90deg, ${c} 0 8px, transparent 8px 16px)`
            : `repeating-linear-gradient(90deg, ${theme.palette.divider} 0 6px, transparent 6px 12px)`,
        animation: live ? `${flow} .6s linear infinite` : "none",
        transition: "background .4s",
      }}
    />
  );
}

function Node({
  icon,
  state,
  title,
  what,
  metric,
  kind = "step",
}: {
  icon: React.ReactNode;
  state: State;
  title: string;
  what: string;
  metric?: string | undefined;
  kind?: "start" | "step" | "end";
}) {
  const theme = useTheme();
  // The AI does the work (violet); the finish line hands over to your team (lime).
  const c = kind === "end" ? theme.palette.human : theme.palette.ai;
  const ct = kind === "end" ? theme.palette.humanText : theme.palette.aiText;
  const bad = theme.palette.error.main;
  const running = state === "running";
  const done = state === "done";
  const failed = state === "failed";
  const ring = failed ? bad : c;
  return (
    <Stack
      alignItems="center"
      spacing={0.75}
      sx={{ width: 96, flexShrink: 0, textAlign: "center" }}
    >
      <Box sx={{ position: "relative", width: 68, height: 68 }}>
        {running && (
          <Box
            sx={{
              position: "absolute",
              inset: -5,
              borderRadius: "50%",
              border: `3px solid transparent`,
              borderTopColor: c,
              borderRightColor: `${c}66`,
              animation: `${spin} 1s linear infinite`,
            }}
          />
        )}
        <Box
          sx={{
            "--glow": `${c}88`,
            width: 68,
            height: 68,
            borderRadius: kind === "step" ? "50%" : 1.5,
            display: "grid",
            placeItems: "center",
            border: `2px solid ${done || running || failed || kind !== "step" ? ring : theme.palette.divider}`,
            bgcolor: done || kind === "start" ? `${c}26` : failed ? `${bad}22` : "background.paper",
            color:
              done || running || kind !== "step" ? ct : failed ? "error.main" : "text.disabled",
            animation: running ? `${pulse} 1.4s ease-out infinite` : "none",
            transition: "all .4s",
            "& svg": { fontSize: 30 },
          }}
        >
          {icon}
        </Box>
        {(done || failed) && kind === "step" && (
          <Box
            sx={{
              position: "absolute",
              right: -4,
              bottom: -4,
              width: 22,
              height: 22,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              bgcolor: failed ? "error.main" : c,
              color: "#fff",
              border: `2px solid ${theme.palette.background.default}`,
            }}
          >
            {failed ? (
              <CloseRoundedIcon sx={{ fontSize: 14 }} />
            ) : (
              <CheckRoundedIcon sx={{ fontSize: 14 }} />
            )}
          </Box>
        )}
      </Box>
      <Typography sx={{ fontWeight: 700, fontSize: "0.82rem", lineHeight: 1.2 }}>
        {title}
      </Typography>
      <Typography
        variant="caption"
        color={running ? "text.primary" : "text.secondary"}
        sx={{ lineHeight: 1.25, minHeight: 30 }}
      >
        {what}
      </Typography>
      {metric && (
        <Chip
          size="small"
          label={metric}
          color={failed ? "error" : "default"}
          variant="outlined"
          sx={{
            ...(!failed && (done || running) && { color: ct, borderColor: `${c}88` }),
            maxWidth: 96,
            "& .MuiChip-label": { overflow: "hidden", textOverflow: "ellipsis" },
          }}
        />
      )}
    </Stack>
  );
}

export function LearningFlow({ p }: { p: Product }) {
  const theme = useTheme();
  const learning = p.status === "learning";
  const lp = p.learnProgress;
  const stages: LearnStage[] = lp.stages.length
    ? lp.stages
    : [
        "Open and log in",
        "Explore every menu",
        "Understand each page",
        "Write the product map",
        "Plan demo routes",
        "Practise and verify",
      ].map((label): LearnStage => ({ key: label, label, status: "pending" }));
  const done = stages.filter((s) => s.status === "done").length;
  const failed = stages.some((s) => s.status === "failed");
  const finished = p.status === "review" || p.status === "approved";
  const pct = finished ? 100 : Math.round((done / stages.length) * 100);
  const running = stages.find((s) => s.status === "running");
  const startState: State = p.status === "draft" ? "pending" : "done";
  const endState: State = finished ? "done" : failed ? "failed" : "pending";
  const pages = lp.pages ?? [];
  const nFeatures = p.productMap.features?.length ?? 0;

  return (
    <Stack spacing={2.5}>
      <Stack
        direction="row"
        spacing={2}
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
        useFlexGap
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary">
            {learning ? "Now" : failed ? "Stopped" : finished ? "Finished" : "Not started"}
          </Typography>
          <Typography sx={{ fontWeight: 650 }} noWrap>
            {learning
              ? running
                ? `${running.label}${running.detail ? ` · ${tidy(running.detail)}` : ""}`
                : "Getting ready"
              : failed
                ? (lp.error ?? "Learning did not finish")
                : finished
                  ? `Learned ${nFeatures} feature${nFeatures === 1 ? "" : "s"} from ${p.productMap.pagesVisited ?? 0} page${p.productMap.pagesVisited === 1 ? "" : "s"}`
                  : "Press Start learning to watch MetaMate work"}
          </Typography>
        </Box>
        <Typography
          sx={{
            fontSize: "2rem",
            fontWeight: 800,
            color: failed ? "error.main" : finished ? "humanText" : "aiText",
          }}
        >
          {pct}%
        </Typography>
      </Stack>

      <Box sx={{ overflowX: "auto", pb: 1 }}>
        <Stack direction="row" alignItems="flex-start" sx={{ minWidth: 900, px: 0.5 }}>
          <Node
            kind="start"
            icon={<LanguageIcon />}
            state={startState}
            title="START"
            what="Your website and demo login"
            metric={p.url.replace(/^https?:\/\//, "").replace(/\/.*$/, "")}
          />
          {stages.map((s, i) => (
            <Box key={s.key} sx={{ display: "contents" }}>
              <Connector left={i === 0 ? startState : stages[i - 1]!.status} right={s.status} />
              <Node
                icon={STAGE_ICON[i] ?? <PsychologyOutlinedIcon />}
                state={s.status}
                title={`${i + 1}. ${s.label}`}
                what={STAGE_WHAT[i] ?? ""}
                metric={tidy(s.detail)?.split(" · ")[0]}
              />
            </Box>
          ))}
          <Connector left={stages[stages.length - 1]!.status} right={endState} />
          <Node
            kind="end"
            icon={<FlagRoundedIcon />}
            state={endState}
            title="END"
            what={finished ? "Ready for your review" : "Product map and demo routes"}
            metric={finished ? `${nFeatures} features` : undefined}
          />
        </Stack>
      </Box>

      {pages.length > 0 && (
        <Box>
          <Typography variant="overline" color="text.secondary">
            Pages MetaMate has opened
          </Typography>
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
            {pages.slice(-12).map((pg) => (
              <Chip
                key={pg.url}
                size="small"
                variant="outlined"
                icon={<TravelExploreOutlinedIcon />}
                label={pg.title || pg.url}
                sx={{ maxWidth: 220, borderColor: `${theme.palette.ai}55` }}
              />
            ))}
          </Stack>
        </Box>
      )}
    </Stack>
  );
}
