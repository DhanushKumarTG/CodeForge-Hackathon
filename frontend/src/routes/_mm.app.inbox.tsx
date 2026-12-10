import { useEffect, useState } from "react";
import { Link as RouterLink, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Box, Button, Card, Chip, Stack, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import { api, POLL_MS } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import type { InboxItem } from "@/lib/types";
import {
  AppLink,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoading,
  StatusChip,
  useToast,
} from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/inbox")({
  head: () => ({ meta: [{ title: "My alerts · MetaMate" }] }),
  component: InboxPage,
});

function useCountdown(seconds: number | null, stamp: number) {
  const [left, setLeft] = useState(seconds ?? 0);
  useEffect(() => {
    setLeft(seconds ?? 0);
    if (seconds === null) return;
    const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(t);
  }, [seconds, stamp]);
  return left;
}

function Alert1({ item, stamp, onDone }: { item: InboxItem; stamp: number; onDone: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const left = useCountdown(item.secondsLeft, stamp);
  const accept = useMutation({
    mutationFn: () => api.post(`/handoffs/${item.id}/accept`),
    onSuccess: () => navigate({ to: "/app/handoff/$handoffId", params: { handoffId: item.id } }),
    onError: (e: Error) => {
      toast(e.message, "error");
      onDone();
    },
  });
  const decline = useMutation({
    mutationFn: () => api.post(`/handoffs/${item.id}/decline`),
    onSuccess: () => {
      toast("Declined. Someone else will be asked.", "info");
      onDone();
    },
    onError: (e: Error) => toast(e.message, "error"),
  });
  return (
    <Card
      sx={{
        p: 2.5,
        borderColor: "warning.main",
        boxShadow: (t) => `0 0 0 3px ${t.palette.warning.main}22`,
      }}
    >
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        justifyContent="space-between"
        alignItems={{ md: "center" }}
      >
        <Stack direction="row" spacing={2} alignItems="center">
          <NotificationsActiveOutlinedIcon color="warning" />
          <Box>
            <Typography variant="h4">
              {item.prospectName}
              {item.prospectCompany ? `, ${item.prospectCompany}` : ""} needs you
            </Typography>
            <Typography color="text.secondary">
              Topic: {item.topicLabel}. They are on a live demo right now.
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Chip
            color={left <= 15 ? "error" : "warning"}
            label={`${left}s left`}
            sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}
          />
          <Button
            variant="text"
            onClick={() => decline.mutate()}
            disabled={decline.isPending || accept.isPending}
          >
            Can’t join
          </Button>
          <Button
            variant="contained"
            size="large"
            onClick={() => accept.mutate()}
            disabled={accept.isPending || left === 0}
          >
            Join the call
          </Button>
        </Stack>
      </Stack>
    </Card>
  );
}

function InboxPage() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["inbox"],
    queryFn: () => api.get<InboxItem[]>("/handoffs/inbox"),
    refetchInterval: POLL_MS,
  });
  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const items = q.data ?? [];
  const invited = items.filter((i) => i.status === "invited");
  const joined = items.filter((i) => i.status === "joined");
  const rest = items.filter((i) => !["invited", "joined"].includes(i.status));

  return (
    <>
      <PageHeader
        title="My alerts"
        subtitle="When a prospect needs someone in your role, the alert shows up here. Keep your availability on Free to receive them."
      />
      <Stack spacing={2.5}>
        {invited.map((i) => (
          <Alert1
            key={i.id}
            item={i}
            stamp={q.dataUpdatedAt}
            onDone={() => qc.invalidateQueries({ queryKey: ["inbox"] })}
          />
        ))}
        {joined.map((i) => (
          <Card key={i.id} sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Box>
                <Typography variant="h4">In a call with {i.prospectName}</Typography>
                <Typography color="text.secondary">{i.topicLabel}</Typography>
              </Box>
              <Button
                component={AppLink}
                to="/app/handoff/$handoffId"
                params={{ handoffId: i.id }}
                variant="contained"
              >
                Return to call
              </Button>
            </Stack>
          </Card>
        ))}
        {invited.length === 0 && joined.length === 0 && (
          <Card>
            <EmptyState
              title="No alerts right now"
              text="You will see a countdown here the moment a prospect needs you."
            />
          </Card>
        )}
        {rest.length > 0 && (
          <Box>
            <Typography variant="h4" sx={{ mb: 1.5 }}>
              Earlier
            </Typography>
            <Stack spacing={1}>
              {rest.map((i) => (
                <Card key={i.id} sx={{ px: 2.5, py: 1.5 }}>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    spacing={2}
                  >
                    <Box>
                      <Typography sx={{ fontWeight: 600 }}>
                        {i.prospectName}
                        {i.prospectCompany ? `, ${i.prospectCompany}` : ""}
                      </Typography>
                      <Typography variant="caption">
                        {i.topicLabel} · {ago(i.invitedAt)}
                        {i.bookedSlot ? ` · follow-up ${dateTime(i.bookedSlot)}` : ""}
                      </Typography>
                    </Box>
                    <StatusChip status={i.status} />
                  </Stack>
                </Card>
              ))}
            </Stack>
          </Box>
        )}
      </Stack>
    </>
  );
}
