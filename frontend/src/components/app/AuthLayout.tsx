import type { ReactNode } from "react";
import { Link as RouterLink } from "@tanstack/react-router";
import { Box, Stack, Typography, useTheme } from "@mui/material";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import { Logo } from "./ui";

const POINTS = [
  "Learns your product from its web address",
  "Gives a live demo in a real call",
  "Brings the right teammate in when it matters",
  "Shows what every prospect asked and where they got lost",
];

export function AuthLayout({
  title,
  subtitle,
  children,
  wide,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "minmax(360px, 5fr) 7fr" },
        bgcolor: "background.default",
        color: "text.primary",
      }}
    >
      <Box
        sx={{
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
          justifyContent: "space-between",
          p: 6,
          position: "relative",
          overflow: "hidden",
          borderRight: `1px solid ${theme.palette.divider}`,
          background: `radial-gradient(900px 500px at 0% 0%, ${theme.palette.primary.main}2e, transparent 60%), radial-gradient(700px 500px at 100% 100%, ${theme.palette.violet}26, transparent 60%)`,
        }}
      >
        <Box component={RouterLink} to="/" sx={{ textDecoration: "none", color: "inherit" }}>
          <Logo size={34} />
        </Box>
        <Box>
          <Typography variant="h1" sx={{ maxWidth: 440 }}>
            Your demo’s best teammate.
          </Typography>
          <Stack spacing={1.5} sx={{ mt: 4 }}>
            {POINTS.map((p) => (
              <Stack key={p} direction="row" spacing={1.5} alignItems="center">
                <CheckCircleOutlineIcon sx={{ color: "accent" }} fontSize="small" />
                <Typography color="text.secondary">{p}</Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
        <Typography variant="caption">MetaThon 1.0 · Built by Metayb</Typography>
      </Box>
      <Box sx={{ display: "grid", placeItems: "center", p: { xs: 2.5, md: 6 } }}>
        <Box sx={{ width: "100%", maxWidth: wide ? 640 : 420 }}>
          <Box sx={{ display: { md: "none" }, mb: 4 }}>
            <Logo />
          </Box>
          <Typography variant="h2" component="h1">
            {title}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.75, mb: 3 }}>
            {subtitle}
          </Typography>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
