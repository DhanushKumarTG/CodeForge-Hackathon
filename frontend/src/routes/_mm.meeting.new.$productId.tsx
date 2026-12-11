import { useEffect, useRef } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Box, Card, CircularProgress, Stack, Typography } from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { ErrorState } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/meeting/new/$productId")({
  head: () => ({ meta: [{ title: "Starting demo · MetaMate" }] }),
  component: StartProductMeetingPage,
});

function extractMeetingToken(joinUrl: string): string | null {
  try {
    const pathname = new URL(joinUrl, "https://app.local").pathname;
    const segments = pathname.split("/").filter(Boolean);
    const meetingIdx = segments.lastIndexOf("meeting");
    if (meetingIdx >= 0 && segments[meetingIdx + 1]) {
      return segments[meetingIdx + 1]!;
    }
    return segments.at(-1) ?? null;
  } catch {
    return null;
  }
}

function StartProductMeetingPage() {
  const { productId } = Route.useParams();
  const navigate = useNavigate();
  const startedFor = useRef<string | null>(null);

  const create = useMutation({
    mutationFn: () => api.post<{ joinUrl: string }>(`/meeting/create/${productId}`),
    onSuccess: ({ joinUrl }) => {
      const token = extractMeetingToken(joinUrl);
      if (token) {
        void navigate({ to: "/meeting/$token", params: { token }, replace: true });
        return;
      }
      if (typeof window !== "undefined") {
        window.location.replace(joinUrl);
      }
    },
  });

  useEffect(() => {
    if (startedFor.current === productId) return;
    startedFor.current = productId;
    create.mutate();
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        p: 2,
      }}
    >
      {create.isError ? (
        <Box sx={{ width: "100%", maxWidth: 460 }}>
          <ErrorState error={create.error} onRetry={() => create.mutate()} />
        </Box>
      ) : (
        <Card sx={{ p: 4, maxWidth: 420, width: "100%", textAlign: "center" }}>
          <Stack spacing={2} alignItems="center">
            <CircularProgress size={32} />
            <Typography variant="h4" component="h1">
              Starting your product demo
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Creating a fresh meeting session and connecting you now…
            </Typography>
          </Stack>
        </Card>
      )}
    </Box>
  );
}
