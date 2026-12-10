import { useState, type ReactNode } from "react";
import { Link as RouterLink, useRouterState } from "@tanstack/react-router";
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import MenuIcon from "@mui/icons-material/Menu";
import SpaceDashboardOutlinedIcon from "@mui/icons-material/SpaceDashboardOutlined";
import PhoneInTalkOutlinedIcon from "@mui/icons-material/PhoneInTalkOutlined";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import RecordVoiceOverOutlinedIcon from "@mui/icons-material/RecordVoiceOverOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import CodeOutlinedIcon from "@mui/icons-material/CodeOutlined";
import AltRouteOutlinedIcon from "@mui/icons-material/AltRouteOutlined";
import GroupOutlinedIcon from "@mui/icons-material/GroupOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import { api, POLL_MS } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Availability, InboxItem, Permission } from "@/lib/types";
import { initials } from "@/lib/format";
import { DRAWER_WIDTH } from "@/theme/tokens";
import { useColorMode } from "@/theme/AppThemeProvider";
import { ActorLegend, Logo, useToast } from "./ui";
import { ChangePasswordDialog } from "./ChangePasswordDialog";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  any: Permission[];
  exact?: boolean;
}
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [
      {
        to: "/app",
        label: "Dashboard",
        icon: <SpaceDashboardOutlinedIcon />,
        any: [],
        exact: true,
      },
      {
        to: "/app/inbox",
        label: "My alerts",
        icon: <NotificationsActiveOutlinedIcon />,
        any: ["handoff.respond"],
      },
      {
        to: "/app/calls",
        label: "Demo calls",
        icon: <PhoneInTalkOutlinedIcon />,
        any: ["calls.read_all", "calls.read_own"],
      },
      {
        to: "/app/voice",
        label: "Product Voice",
        icon: <RecordVoiceOverOutlinedIcon />,
        any: ["voice.read"],
      },
    ],
  },
  {
    group: "Integrate",
    items: [
      {
        to: "/app/integrations",
        label: "Embed a demo",
        icon: <CodeOutlinedIcon />,
        any: ["product.read"],
      },
    ],
  },
  {
    group: "Set up",
    items: [
      {
        to: "/app/product",
        label: "Products",
        icon: <Inventory2OutlinedIcon />,
        any: ["product.read"],
      },
      {
        to: "/app/routing",
        label: "Handoff routing",
        icon: <AltRouteOutlinedIcon />,
        any: ["routing.manage", "users.read"],
      },
      { to: "/app/users", label: "Users", icon: <GroupOutlinedIcon />, any: ["users.read"] },
      {
        to: "/app/roles",
        label: "Roles",
        icon: <AdminPanelSettingsOutlinedIcon />,
        any: ["users.read", "roles.manage"],
      },
      {
        to: "/app/company",
        label: "Company and plan",
        icon: <BusinessOutlinedIcon />,
        any: ["entity.read"],
      },
    ],
  },
];

const AVAIL: { v: Availability; label: string; color: string }[] = [
  { v: "free", label: "Free", color: "success.main" },
  { v: "busy", label: "Busy", color: "warning.main" },
  { v: "away", label: "Away", color: "text.secondary" },
];

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { can, me } = useAuth();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const inbox = useQuery({
    queryKey: ["inbox"],
    queryFn: () => api.get<InboxItem[]>("/handoffs/inbox"),
    enabled: can("handoff.respond"),
    refetchInterval: POLL_MS * 2,
  });
  const waiting = (inbox.data ?? []).filter((i) => i.status === "invited").length;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", px: 1.5, py: 2 }}>
      <Box sx={{ px: 1.5, pb: 2 }}>
        <Logo />
      </Box>
      <Box sx={{ px: 1.5, pb: 2 }}>
        <Typography variant="overline" color="text.secondary">
          Workspace
        </Typography>
        <Typography sx={{ fontWeight: 600 }} noWrap>
          {me.entity.name}
        </Typography>
      </Box>
      <Box sx={{ flex: 1, overflowY: "auto" }}>
        {NAV.map((g) => {
          const items = g.items.filter((i) => i.any.length === 0 || can(...i.any));
          if (!items.length) return null;
          return (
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
              {items.map((i) => {
                const active = i.exact
                  ? path === i.to
                  : path === i.to || path.startsWith(i.to + "/");
                return (
                  <ListItemButton
                    key={i.to}
                    component={RouterLink}
                    to={i.to}
                    selected={active}
                    onClick={onNavigate}
                    sx={{ mb: 0.25, "&.Mui-selected": { bgcolor: "action.selected" } }}
                  >
                    <ListItemIcon
                      sx={{ minWidth: 36, color: active ? "accent" : "text.secondary" }}
                    >
                      {i.to === "/app/inbox" ? (
                        <Badge color="warning" badgeContent={waiting} invisible={!waiting}>
                          {i.icon}
                        </Badge>
                      ) : (
                        i.icon
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={i.label}
                      slotProps={{
                        primary: { sx: { fontSize: "0.875rem", fontWeight: active ? 650 : 500 } },
                      }}
                    />
                  </ListItemButton>
                );
              })}
            </List>
          );
        })}
      </Box>
      <Divider sx={{ my: 1.5 }} />
      <Typography variant="caption" sx={{ px: 1.5 }}>
        Signed in as {me.username}
      </Typography>
    </Box>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"));
  const [open, setOpen] = useState(false);
  const { me, can, signOut, refresh } = useAuth();
  const { mode, toggle } = useColorMode();
  const toast = useToast();
  const qc = useQueryClient();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [pwOpen, setPwOpen] = useState(false);

  const setAvail = useMutation({
    mutationFn: (availability: Availability) =>
      api.patch(`/users/${me.id}/availability`, { availability }),
    onSuccess: async () => {
      await refresh();
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: Error) => toast(e.message, "error"),
  });

  return (
    <Box
      sx={{
        display: "flex",
        minHeight: "100vh",
        bgcolor: "background.default",
        color: "text.primary",
      }}
    >
      {wide ? (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            "& .MuiDrawer-paper": {
              width: DRAWER_WIDTH,
              borderRight: `1px solid ${theme.palette.divider}`,
            },
          }}
          open
        >
          <SideNav />
        </Drawer>
      ) : (
        <Drawer
          variant="temporary"
          open={open}
          onClose={() => setOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ "& .MuiDrawer-paper": { width: DRAWER_WIDTH } }}
        >
          <SideNav onNavigate={() => setOpen(false)} />
        </Drawer>
      )}
      <Box component="div" sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <AppBar position="sticky">
          <Toolbar sx={{ gap: 1.5 }}>
            {!wide && (
              <IconButton edge="start" aria-label="Open menu" onClick={() => setOpen(true)}>
                <MenuIcon />
              </IconButton>
            )}
            <Box sx={{ flex: 1 }} />
            {wide && <ActorLegend />}
            {can("handoff.respond") && (
              <ToggleButtonGroup
                exclusive
                size="small"
                value={me.availability}
                onChange={(_, v: Availability | null) => v && setAvail.mutate(v)}
                aria-label="Your availability for demo calls"
              >
                {AVAIL.map((a) => (
                  <ToggleButton
                    key={a.v}
                    value={a.v}
                    sx={{ textTransform: "none", px: 1.5, gap: 0.75 }}
                  >
                    <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: a.color }} />
                    {a.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            )}
            <Tooltip title={mode === "dark" ? "Switch to light" : "Switch to dark"}>
              <IconButton onClick={toggle} aria-label="Toggle colour theme">
                {mode === "dark" ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
              </IconButton>
            </Tooltip>
            <IconButton
              onClick={(e) => setMenu(e.currentTarget)}
              aria-label="Account menu"
              sx={{ p: 0.5 }}
            >
              <Avatar
                sx={{
                  width: 34,
                  height: 34,
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                }}
              >
                {initials(me.fullName)}
              </Avatar>
            </IconButton>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              <Stack sx={{ px: 2, py: 1 }}>
                <Typography sx={{ fontWeight: 600 }}>{me.fullName}</Typography>
                <Typography variant="caption">{me.email}</Typography>
                <Stack direction="row" spacing={0.5} sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
                  {me.roleKeys.map((k) => (
                    <Chip
                      key={k}
                      size="small"
                      variant="outlined"
                      label={k.replace(/_/g, " ")}
                      sx={{ textTransform: "capitalize" }}
                    />
                  ))}
                </Stack>
              </Stack>
              <Divider />
              <MenuItem
                onClick={() => {
                  setMenu(null);
                  setPwOpen(true);
                }}
              >
                Change password
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setMenu(null);
                  void signOut();
                }}
              >
                Sign out
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>
        <Box
          component="main"
          sx={{ flex: 1, p: { xs: 2, md: 4 }, maxWidth: 1360, width: "100%", mx: "auto" }}
        >
          {children}
        </Box>
      </Box>
      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
    </Box>
  );
}
