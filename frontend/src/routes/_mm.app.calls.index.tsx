import { useState } from "react";
import { Link as RouterLink, createFileRoute } from "@tanstack/react-router";
import {
  Box,
  Chip,
  InputAdornment,
  Pagination,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import SearchIcon from "@mui/icons-material/Search";
import { api } from "@/lib/api";
import { dateTime, duration } from "@/lib/format";
import type { CallListItem } from "@/lib/types";
import {
  ActorTag,
  AppLink,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoading,
  Section,
  StatusChip,
} from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/calls/")({
  head: () => ({ meta: [{ title: "Demo calls · MetaMate" }] }),
  component: CallsPage,
});

const PAGE = 15;

function CallsPage() {
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["calls", status, q, page],
    queryFn: () =>
      api.get<{ total: number; items: CallListItem[] }>(
        `/calls?limit=${PAGE}&offset=${(page - 1) * PAGE}${status ? `&status=${status}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });
  const items = query.data?.items ?? [];

  return (
    <>
      <PageHeader title="Demo calls" subtitle="Every demo, who joined and what came up." />
      <Section padded={false}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          justifyContent="space-between"
          alignItems={{ md: "center" }}
          spacing={2}
          sx={{ px: 2.5, pt: 1, pb: 1 }}
        >
          <Tabs
            value={status}
            onChange={(_, v: string) => {
              setStatus(v);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <Tab label="All" value="" />
            <Tab label="Live" value="live" />
            <Tab label="Finished" value="ended" />
          </Tabs>
          <TextField
            sx={{ maxWidth: 280 }}
            placeholder="Search prospect or company"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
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
        {query.isLoading ? (
          <Box sx={{ p: 2.5 }}>
            <PageLoading />
          </Box>
        ) : query.isError ? (
          <Box sx={{ p: 2.5 }}>
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          </Box>
        ) : items.length === 0 ? (
          <EmptyState
            title="No calls found"
            text="Try another filter, or share the demo link to get the first call."
          />
        ) : (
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
                      <Typography
                        component={AppLink}
                        to="/app/calls/$callId"
                        params={{ callId: c.id }}
                        sx={{
                          fontWeight: 600,
                          color: "text.primary",
                          textDecoration: "none",
                          "&:hover": { textDecoration: "underline" },
                        }}
                      >
                        {c.prospectName}
                      </Typography>
                      <Typography variant="caption" display="block">
                        {c.prospectCompany ?? "-"}
                        {c.isSample ? " · sample" : ""}
                      </Typography>
                    </TableCell>
                    <TableCell>{dateTime(c.startedAt ?? c.createdAt)}</TableCell>
                    <TableCell>{duration(c.durationSec)}</TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5}>
                        <Chip size="small" variant="outlined" label={`${c.questions} asked`} />
                        {c.confusions > 0 && (
                          <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            label={`${c.confusions} lost`}
                          />
                        )}
                        {c.gaps > 0 && (
                          <Chip
                            size="small"
                            color="secondary"
                            variant="outlined"
                            label={`${c.gaps} gap`}
                          />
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
                    <TableCell sx={{ maxWidth: 240 }}>
                      <Typography variant="body2" noWrap title={c.nextStep ?? ""}>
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
        )}
        {(query.data?.total ?? 0) > PAGE && (
          <Stack alignItems="center" sx={{ py: 2 }}>
            <Pagination
              count={Math.ceil(query.data!.total / PAGE)}
              page={page}
              onChange={(_, p) => setPage(p)}
            />
          </Stack>
        )}
      </Section>
    </>
  );
}
