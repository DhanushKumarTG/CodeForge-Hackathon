import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Skeleton,
  Snackbar,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import InboxOutlinedIcon from "@mui/icons-material/InboxOutlined";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import { Link as TanLink } from "@tanstack/react-router";
import { errorMessage } from "@/lib/api";

/** Router link for MUI `component=` props. MUI cannot carry the router's route typing, so params are checked at runtime by the router. */
export const AppLink = TanLink as unknown as React.ElementType;

/* ---------------------------------------------------------------- brand */
export function Logo({ size = 30 }: { size?: number }) {
  const theme = useTheme();
  return (
    <Stack direction="row" alignItems="center" spacing={1.25}>
      <Box
        sx={{ position: "relative", width: size * 1.35, height: size, flexShrink: 0 }}
        aria-hidden
      >
        <Box
          sx={{
            position: "absolute",
            left: 0,
            width: size,
            height: size,
            borderRadius: "50%",
            bgcolor: "ai",
            display: "grid",
            placeItems: "center",
            color: "#fff",
          }}
        >
          <AutoAwesomeIcon sx={{ fontSize: size * 0.55 }} />
        </Box>
        <Box
          sx={{
            position: "absolute",
            right: 0,
            width: size,
            height: size,
            borderRadius: "50%",
            bgcolor: "human",
            color: "primary.contrastText",
            display: "grid",
            placeItems: "center",
            border: `2px solid ${theme.palette.background.default}`,
            boxSizing: "border-box",
          }}
        >
          <PersonRoundedIcon sx={{ fontSize: size * 0.58 }} />
        </Box>
      </Box>
      <Typography
        sx={{
          fontWeight: 700,
          fontSize: size * 0.6,
          letterSpacing: "-0.02em",
          color: theme.palette.text.primary,
        }}
      >
        MetaMate
      </Typography>
    </Stack>
  );
}

/* ---------------------------------------------------------------- layout pieces */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      spacing={2}
      justifyContent="space-between"
      alignItems={{ sm: "center" }}
      sx={{ mb: 3 }}
    >
      <Box>
        <Typography variant="h2" component="h1">
          {title}
        </Typography>
        {subtitle && (
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && (
        <Stack direction="row" spacing={1} flexShrink={0}>
          {actions}
        </Stack>
      )}
    </Stack>
  );
}

export function Section({
  title,
  subtitle,
  action,
  children,
  padded = true,
  fill = false,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  padded?: boolean;
  /** Stretch to the height of the row, so cards in one row line up. */
  fill?: boolean;
}) {
  return (
    <Card sx={fill ? { height: "100%" } : undefined}>
      {(title || action) && (
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ px: 2.5, pt: 2.25, pb: 1.5 }}
        >
          <Box>
            {title && (
              <Typography variant="h4" component="h2">
                {title}
              </Typography>
            )}
            {subtitle && (
              <Typography variant="body2" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>
          {action}
        </Stack>
      )}
      <Box sx={padded ? { px: 2.5, pb: 2.5, pt: title ? 0.5 : 2.5 } : undefined}>{children}</Box>
    </Card>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "primary",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: "primary" | "violet" | "orange" | "blue" | "pink" | "ai" | "human";
}) {
  const theme = useTheme();
  const color =
    tone === "primary" || tone === "human"
      ? theme.palette.humanText
      : tone === "ai"
        ? theme.palette.aiText
        : theme.palette[tone];
  return (
    <Card sx={{ p: 2.25, height: "100%" }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        <Typography variant="overline" color="text.secondary">
          {label}
        </Typography>
        {icon && <Box sx={{ color, display: "flex" }}>{icon}</Box>}
      </Stack>
      <Typography
        sx={{
          fontSize: "2rem",
          fontWeight: 700,
          letterSpacing: "-0.02em",
          lineHeight: 1.2,
          mt: 0.75,
        }}
      >
        {value}
      </Typography>
      {hint && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {hint}
        </Typography>
      )}
    </Card>
  );
}

const STATUS_COLOR: Record<
  string,
  "default" | "success" | "warning" | "error" | "info" | "primary" | "secondary"
> = {
  active: "success",
  approved: "success",
  completed: "success",
  joined: "success",
  passed: "success",
  free: "success",
  ended: "default",
  live: "primary",
  learning: "info",
  review: "warning",
  draft: "default",
  invited: "warning",
  booked: "info",
  open: "info",
  closed: "default",
  inactive: "default",
  failed: "error",
  declined: "error",
  no_answer: "error",
  avoid: "warning",
  busy: "warning",
  away: "default",
  lobby: "default",
};
const STATUS_TEXT: Record<string, string> = {
  no_answer: "no answer",
  business_analyst: "Business Analyst",
};
export function StatusChip({ status, label }: { status: string; label?: string }) {
  return (
    <Chip
      size="small"
      label={label ?? STATUS_TEXT[status] ?? status}
      color={STATUS_COLOR[status] ?? "default"}
      variant={status === "live" ? "filled" : "outlined"}
      sx={{
        textTransform: "capitalize",
        // MetaMate working on its own is the AI colour.
        ...(status === "learning" && {
          color: "aiText",
          borderColor: "ai",
          bgcolor: (t) => `${t.palette.ai}1f`,
        }),
      }}
    />
  );
}

/* ---------------------------------------------------------------- who did it */
export type Actor = "ai" | "human" | "prospect";

/** The one place that decides how AI, teammate and prospect look. */
export function useActor(who: Actor) {
  const t = useTheme().palette;
  return who === "ai"
    ? { color: t.ai, text: t.aiText, soft: `${t.ai}26`, label: "MetaMate AI" }
    : who === "human"
      ? { color: t.human, text: t.humanText, soft: `${t.human}2e`, label: "Teammate" }
      : { color: t.text.secondary, text: t.text.primary, soft: t.action.hover, label: "Prospect" };
}

export function ActorAvatar({ who, size = 28 }: { who: Actor; size?: number }) {
  const a = useActor(who);
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        bgcolor: who === "prospect" ? "action.selected" : a.color,
        color: who === "ai" ? "#fff" : who === "human" ? "primary.contrastText" : "text.secondary",
        "& svg": { fontSize: size * 0.58 },
      }}
    >
      {who === "ai" ? <AutoAwesomeIcon /> : <PersonRoundedIcon />}
    </Box>
  );
}

export function ActorTag({ who, label }: { who: Actor; label?: string }) {
  const a = useActor(who);
  return (
    <Chip
      size="small"
      icon={who === "ai" ? <AutoAwesomeIcon /> : <PersonRoundedIcon />}
      label={label ?? a.label}
      sx={{
        bgcolor: a.soft,
        color: a.text,
        border: `1px solid ${a.color}55`,
        "& .MuiChip-icon": { color: a.text, fontSize: 14 },
      }}
    />
  );
}

/** A small key that teaches the two colours. */
export function ActorLegend() {
  return (
    <Stack direction="row" spacing={1} aria-label="Colour key">
      <ActorTag who="ai" />
      <ActorTag who="human" label="Your team" />
    </Stack>
  );
}

/* ---------------------------------------------------------------- states */
export function PageLoading({ rows = 4 }: { rows?: number }) {
  return (
    <Stack spacing={1.5} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} variant="rounded" height={i === 0 ? 96 : 64} />
      ))}
    </Stack>
  );
}
export function Spinner() {
  return (
    <Box sx={{ display: "grid", placeItems: "center", py: 8 }}>
      <CircularProgress size={28} />
    </Box>
  );
}
export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <Stack alignItems="center" spacing={1} sx={{ py: 4, textAlign: "center" }}>
      <InboxOutlinedIcon sx={{ fontSize: 36, color: "text.secondary" }} />
      <Typography variant="h4">{title}</Typography>
      {text && (
        <Typography color="text.secondary" sx={{ maxWidth: 420 }}>
          {text}
        </Typography>
      )}
      {action}
    </Stack>
  );
}
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Alert
      severity="error"
      icon={<ErrorOutlineIcon />}
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    >
      {errorMessage(error)}
    </Alert>
  );
}

/* ---------------------------------------------------------------- dialogs and toasts */
export function ConfirmDialog({
  open,
  title,
  text,
  confirmLabel = "Confirm",
  danger,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{text}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} variant="text">
          Cancel
        </Button>
        <Button
          onClick={onConfirm}
          variant="contained"
          color={danger ? "error" : "primary"}
          disabled={busy}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

type Toast = { message: string; severity: "success" | "error" | "info" };
const ToastCtx = createContext<(message: string, severity?: Toast["severity"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null);
  const show = useCallback(
    (message: string, severity: Toast["severity"] = "success") =>
      setToast({ message, severity, key: Date.now() }),
    [],
  );
  const value = useMemo(() => show, [show]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <Snackbar
        key={toast?.key}
        open={!!toast}
        autoHideDuration={4200}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        {toast ? (
          <Alert
            severity={toast.severity}
            variant="filled"
            onClose={() => setToast(null)}
            sx={{ width: "100%" }}
          >
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </ToastCtx.Provider>
  );
}
