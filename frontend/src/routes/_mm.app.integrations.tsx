import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddLinkOutlinedIcon from "@mui/icons-material/AddLinkOutlined";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import OpenInNewOutlinedIcon from "@mui/icons-material/OpenInNewOutlined";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL, api } from "@/lib/api";
import type { Product } from "@/lib/types";
import { ErrorState, PageLoading, PageHeader, useToast } from "@/components/app/ui";

const PUBLIC_API_BASE_URL =
  (import.meta.env["VITE_API_PUBLIC_URL"] as string | undefined) ??
  (import.meta.env.DEV
    ? new URL(
        API_BASE_URL,
        (import.meta.env["VITE_API_PROXY_TARGET"] as string | undefined) ?? "http://127.0.0.1:4000",
      ).toString()
    : API_BASE_URL);

export const Route = createFileRoute("/_mm/app/integrations")({
  head: () => ({ meta: [{ title: "Embed a demo · MetaMate" }] }),
  component: IntegrationsPage,
});

interface MeetingSession {
  id: string;
  status: "created" | "active" | "ended";
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  joinUrl: string;
}

interface CreatedMeeting extends MeetingSession {
  productName: string;
}

function IntegrationsPage() {
  const [productId, setProductId] = useState("");
  const [apiBaseUrl, setApiBaseUrl] = useState(PUBLIC_API_BASE_URL.replace(/\/+$/, ""));
  const toast = useToast();
  const queryClient = useQueryClient();
  const products = useQuery({
    queryKey: ["products"],
    queryFn: () => api.get<Product[]>("/products"),
  });

  useEffect(() => {
    if (!productId && products.data?.length) setProductId(products.data[0]!.id);
  }, [productId, products.data]);

  useEffect(() => {
    setApiBaseUrl(
      new URL(PUBLIC_API_BASE_URL, window.location.origin).toString().replace(/\/+$/, ""),
    );
  }, []);

  const sessions = useQuery({
    queryKey: ["meetings", productId],
    queryFn: () => api.get<MeetingSession[]>(`/products/${productId}/meetings`),
    enabled: Boolean(productId),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["meetings", productId] });
  const create = useMutation({
    mutationFn: () => api.post<CreatedMeeting>(`/meeting/create/${productId}`),
    onSuccess: async (meeting) => {
      await refresh();
      toast(`Meeting link created for ${meeting.productName}`);
    },
    onError: (error: Error) => toast(error.message, "error"),
  });
  const end = useMutation({
    mutationFn: (id: string) => api.post(`/products/${productId}/meetings/${id}/end`),
    onSuccess: refresh,
    onError: (error: Error) => toast(error.message, "error"),
  });

  const selectedProduct = products.data?.find((product) => product.id === productId);
  const allowedHosts = selectedProduct
    ? [...new Set([...selectedProduct.allowedDomains, new URL(selectedProduct.url).hostname])]
    : [];
  const createEndpoint = `${apiBaseUrl}/meeting/create/${productId || "PRODUCT_ID"}`;
  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${label} copied`);
    } catch {
      toast("Could not access the clipboard. Copy the link manually.", "error");
    }
  };

  if (products.isLoading) return <PageLoading />;
  if (products.isError)
    return <ErrorState error={products.error} onRetry={() => products.refetch()} />;

  return (
    <>
      <PageHeader
        title="Embed a live demo"
        subtitle="Create a shareable LiveKit meeting for a product, then link it to your website’s View demo button."
      />

      {products.data?.length ? (
        <Stack spacing={3}>
          <Card sx={{ p: { xs: 2, md: 3 } }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              alignItems={{ sm: "center" }}
            >
              <TextField
                select
                label="Product"
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                sx={{ minWidth: { sm: 260 }, flex: 1 }}
              >
                {products.data!.map((product) => (
                  <MenuItem key={product.id} value={product.id}>
                    {product.name}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                variant="contained"
                startIcon={<AddLinkOutlinedIcon />}
                onClick={() => create.mutate()}
                disabled={!productId || create.isPending}
              >
                {create.isPending ? "Creating…" : "Create meeting link"}
              </Button>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              Each new link creates its own meeting session. The same link can be joined by anyone
              you share it with.
            </Typography>
          </Card>

          <Card sx={{ p: { xs: 2, md: 3 } }}>
            <Typography variant="h4" component="h2">
              Create a session from your website
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.75 }}>
              Call this endpoint when a visitor clicks View demo. Every call creates a new meeting
              session and returns a join URL.
            </Typography>
            <Box
              sx={{
                mt: 1.5,
                p: 1.5,
                display: "flex",
                alignItems: "center",
                gap: 1,
                border: 1,
                borderColor: "divider",
                borderRadius: 1,
                bgcolor: "action.hover",
                overflow: "hidden",
              }}
            >
              <Typography
                component="code"
                variant="body2"
                sx={{ flex: 1, minWidth: 0, overflowX: "auto", whiteSpace: "nowrap" }}
              >
                {createEndpoint}
              </Typography>
              <IconButton
                aria-label="Copy meeting creation endpoint"
                onClick={() => copy(createEndpoint, "Creation endpoint")}
                disabled={!productId}
                size="small"
              >
                <ContentCopyOutlinedIcon fontSize="small" />
              </IconButton>
            </Box>
            {allowedHosts.length ? (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
                <Typography variant="body2" color="text.secondary" sx={{ alignSelf: "center" }}>
                  Allowed calling hostnames:
                </Typography>
                {allowedHosts.map((domain) => (
                  <Chip key={domain} size="small" label={domain} />
                ))}
              </Stack>
            ) : (
              <Alert severity="warning" sx={{ mt: 1.5 }}>
                Add your website’s hostname to this product’s Allowed domains before calling this
                public endpoint.
              </Alert>
            )}
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              Add any additional website hostname under Products → Allowed domains.
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              The browser request must come from an allowed domain; do not put LiveKit credentials
              in your website.
            </Typography>
          </Card>

          <Box>
            <Typography variant="h4" component="h2" sx={{ mb: 1.5 }}>
              {selectedProduct?.name} meeting sessions
            </Typography>
            {sessions.isLoading ? (
              <PageLoading />
            ) : sessions.isError ? (
              <ErrorState error={sessions.error} onRetry={() => sessions.refetch()} />
            ) : sessions.data?.length ? (
              <Stack spacing={1.5}>
                {sessions.data.map((meeting) => (
                  <Card key={meeting.id} sx={{ p: 2 }}>
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1.5}
                      alignItems={{ sm: "center" }}
                    >
                      <Stack sx={{ minWidth: 0, flex: 1 }} spacing={0.5}>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Typography sx={{ fontWeight: 650 }}>
                            Created {new Date(meeting.createdAt).toLocaleString()}
                          </Typography>
                          <Chip
                            size="small"
                            label={meeting.status}
                            color={meeting.status === "active" ? "success" : "default"}
                          />
                        </Stack>
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {meeting.joinUrl}
                        </Typography>
                      </Stack>
                      <Stack direction="row" spacing={1}>
                        <Button
                          size="small"
                          startIcon={<ContentCopyOutlinedIcon />}
                          onClick={() => copy(meeting.joinUrl, "Meeting link")}
                        >
                          Copy link
                        </Button>
                        <Button
                          size="small"
                          component="a"
                          href={meeting.joinUrl}
                          target="_blank"
                          rel="noreferrer"
                          startIcon={<OpenInNewOutlinedIcon />}
                        >
                          Preview
                        </Button>
                        {meeting.status !== "ended" && (
                          <Button
                            size="small"
                            color="error"
                            startIcon={<StopCircleOutlinedIcon />}
                            onClick={() => end.mutate(meeting.id)}
                            disabled={end.isPending}
                          >
                            End
                          </Button>
                        )}
                      </Stack>
                    </Stack>
                  </Card>
                ))}
              </Stack>
            ) : (
              <Alert severity="info">
                No sessions yet. Create a meeting link above; every session will be saved here.
              </Alert>
            )}
          </Box>
        </Stack>
      ) : (
        <Alert severity="info">Add a product first, then create meeting links for its demos.</Alert>
      )}
    </>
  );
}
