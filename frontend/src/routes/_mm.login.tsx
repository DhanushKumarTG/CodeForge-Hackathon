import { useState } from "react";
import { Link as RouterLink, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  InputAdornment,
  IconButton,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import { AuthLayout } from "@/components/app/AuthLayout";
import { api, DEFAULT_WORKSPACE } from "@/lib/api";
import type { Me } from "@/lib/types";

export const Route = createFileRoute("/_mm/login")({
  head: () => ({ meta: [{ title: "Sign in · MetaMate" }] }),
  component: LoginPage,
});

const WS_KEY = "mm_workspace";

function LoginPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [workspace, setWorkspace] = useState(
    () =>
      (typeof window !== "undefined" ? window.localStorage.getItem(WS_KEY) : null) ??
      DEFAULT_WORKSPACE,
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  const login = useMutation({
    mutationFn: () => api.post<Me>("/auth/login", { workspace, username, password }),
    onSuccess: (me) => {
      window.localStorage.setItem(WS_KEY, workspace);
      qc.setQueryData(["me"], me);
      void navigate({
        to:
          me.permissions.includes("handoff.respond") && !me.permissions.includes("calls.read_all")
            ? "/app/inbox"
            : "/app",
      });
    },
  });

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in with the username your admin gave you.">
      <Box
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate();
        }}
        noValidate
      >
        <Stack spacing={2}>
          {login.error && <Alert severity="error">{login.error.message}</Alert>}
          <TextField
            label="Company address"
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value)}
            autoComplete="organization"
            helperText="The short name your company chose, like tasknest"
            required
          />
          <TextField
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
            required
          />
          <TextField
            label="Password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={show ? "Hide password" : "Show password"}
                      onClick={() => setShow((s) => !s)}
                      edge="end"
                      size="small"
                    >
                      {show ? (
                        <VisibilityOffOutlinedIcon fontSize="small" />
                      ) : (
                        <VisibilityOutlinedIcon fontSize="small" />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={login.isPending || !workspace || !username || !password}
          >
            {login.isPending ? "Signing in…" : "Sign in"}
          </Button>
          <Typography variant="body2" color="text.secondary" textAlign="center">
            New company?{" "}
            <Link component={RouterLink} to="/signup" underline="hover" sx={{ color: "accent" }}>
              Create a workspace
            </Link>
          </Typography>
        </Stack>
      </Box>
    </AuthLayout>
  );
}
