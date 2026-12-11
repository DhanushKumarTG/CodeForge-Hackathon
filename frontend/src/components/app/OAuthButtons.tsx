import { useQuery } from "@tanstack/react-query";
import { Button, Stack, Typography } from "@mui/material";
import GoogleIcon from "@mui/icons-material/Google";
import { api } from "@/lib/api";

interface ProviderStatus {
  id: "google" | "microsoft";
  enabled: boolean;
}

/**
 * Starts a provider flow. The backend's /start endpoint returns the consent URL as JSON,
 * so we fetch it and then navigate the browser to Google (a full redirect is required for
 * the provider to redirect back to our callback).
 */
function useStart() {
  return async (provider: string, purpose: "identity" | "calendar") => {
    const { url } = await api.get<{ url: string }>(
      `/oauth/${provider}/start?purpose=${purpose}`,
    );
    window.location.href = url;
  };
}

/**
 * "Continue with Google" for sign-in/sign-up. Hidden when the backend has no Google client
 * configured, so a fresh checkout shows nothing until OAuth credentials are added.
 */
export function GoogleSignInButton({ label = "Continue with Google" }: { label?: string }) {
  const start = useStart();
  const providers = useQuery({
    queryKey: ["oauth-providers"],
    queryFn: () => api.get<{ providers: ProviderStatus[] }>("/oauth/providers"),
    staleTime: Infinity,
    retry: false,
  });
  const google = providers.data?.providers.find((p) => p.id === "google");
  if (!google?.enabled) return null;
  return (
    <Stack spacing={1}>
      <Button
        variant="outlined"
        size="large"
        fullWidth
        startIcon={<GoogleIcon />}
        onClick={() => start("google", "identity")}
      >
        {label}
      </Button>
      <Typography variant="caption" color="text.secondary" textAlign="center">
        New here? We create a workspace for you automatically.
      </Typography>
    </Stack>
  );
}

/** Calendar connection button for an already signed-in teammate. */
export function CalendarConnectButton({ connected }: { connected: boolean }) {
  const start = useStart();
  return (
    <Button
      variant={connected ? "outlined" : "contained"}
      size="small"
      startIcon={<GoogleIcon />}
      onClick={() => start("google", "calendar")}
    >
      {connected ? "Reconnect Google Calendar" : "Connect Google Calendar"}
    </Button>
  );
}
