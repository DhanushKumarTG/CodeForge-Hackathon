import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  InputAdornment,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AddIcon from "@mui/icons-material/Add";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import SearchIcon from "@mui/icons-material/Search";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ago, initials, LANGUAGES, TIMEZONES } from "@/lib/format";
import type { RolesResponse, UserRow } from "@/lib/types";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoading,
  Section,
  StatusChip,
  useToast,
} from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/users")({
  head: () => ({ meta: [{ title: "Users · MetaMate" }] }),
  component: UsersPage,
});

interface Form {
  fullName: string;
  username: string;
  email: string;
  mobile: string;
  department: string;
  roleKeys: string[];
  timezone: string;
  workStart: string;
  workEnd: string;
  languages: string[];
  status: "active" | "inactive";
}
const blank: Form = {
  fullName: "",
  username: "",
  email: "",
  mobile: "",
  department: "",
  roleKeys: [],
  timezone: "Asia/Kolkata",
  workStart: "09:00",
  workEnd: "18:00",
  languages: ["English"],
  status: "active",
};

function UsersPage() {
  const { can, me } = useAuth();
  const manage = can("users.manage");
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [edit, setEdit] = useState<{ id: string | null; form: Form } | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; user: UserRow } | null>(null);
  const [reset, setReset] = useState<UserRow | null>(null);

  const users = useQuery({
    queryKey: ["users", q, role],
    queryFn: () =>
      api.get<UserRow[]>(
        `/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}) })}`,
      ),
  });
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => api.get<RolesResponse>("/roles") });

  const save = useMutation({
    mutationFn: (a: { id: string | null; form: Form }) => {
      const { username, ...rest } = a.form;
      return a.id ? api.patch(`/users/${a.id}`, rest) : api.post("/users", { ...a.form });
    },
    onSuccess: (_, a) => {
      toast(a.id ? "User updated" : "User added");
      setEdit(null);
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.invalidateQueries({ queryKey: ["roles"] });
      qc.invalidateQueries({ queryKey: ["entity"] });
    },
  });
  const toggle = useMutation({
    mutationFn: (u: UserRow) =>
      api.patch(`/users/${u.id}`, { status: u.status === "active" ? "inactive" : "active" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.invalidateQueries({ queryKey: ["entity"] });
    },
    onError: (e: Error) => toast(e.message, "error"),
  });
  const doReset = useMutation({
    mutationFn: (u: UserRow) => api.post(`/users/${u.id}/reset-password`),
    onSuccess: () => {
      toast("Password reset to the default");
      setReset(null);
    },
    onError: (e: Error) => {
      toast(e.message, "error");
      setReset(null);
    },
  });

  const err = save.error as ApiError | null;
  const fe = (k: string) => err?.fields[k];
  const f = edit?.form;
  const setF = (patch: Partial<Form>) =>
    setEdit((p) => p && { ...p, form: { ...p.form, ...patch } });

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="The people who run demos and answer handoffs. Roles decide who is asked about what."
        actions={
          manage ? (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                save.reset();
                setEdit({ id: null, form: blank });
              }}
            >
              Add user
            </Button>
          ) : undefined
        }
      />
      <Section padded={false}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ p: 2.5, pb: 1.5 }}>
          <TextField
            placeholder="Search name, email or username"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            sx={{ maxWidth: 340 }}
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
          <TextField
            select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            sx={{ width: 220 }}
            slotProps={{ select: { displayEmpty: true } }}
            aria-label="Filter by role"
          >
            <MenuItem value="">All roles</MenuItem>
            {roles.data?.roles.map((r) => (
              <MenuItem key={r.id} value={r.key}>
                {r.name}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
        {users.isLoading ? (
          <Box sx={{ p: 2.5 }}>
            <PageLoading />
          </Box>
        ) : users.isError ? (
          <Box sx={{ p: 2.5 }}>
            <ErrorState error={users.error} onRetry={() => users.refetch()} />
          </Box>
        ) : (users.data?.length ?? 0) === 0 ? (
          <EmptyState title="No users match" />
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Person</TableCell>
                  <TableCell>Roles</TableCell>
                  <TableCell>Contact</TableCell>
                  <TableCell>Hours</TableCell>
                  <TableCell>Availability</TableCell>
                  <TableCell>Status</TableCell>
                  {manage && <TableCell />}
                </TableRow>
              </TableHead>
              <TableBody>
                {users.data!.map((u) => (
                  <TableRow key={u.id} hover sx={{ opacity: u.status === "inactive" ? 0.55 : 1 }}>
                    <TableCell>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Avatar sx={{ width: 34, height: 34 }}>{initials(u.fullName)}</Avatar>
                        <Box>
                          <Typography sx={{ fontWeight: 600 }}>
                            {u.fullName}
                            {u.id === me.id ? " (you)" : ""}
                          </Typography>
                          <Typography variant="caption">
                            @{u.username} · {u.department ?? "No department"}
                          </Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                        {u.roles.map((r) => (
                          <Chip key={r.id} size="small" variant="outlined" label={r.name} />
                        ))}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{u.email}</Typography>
                      <Typography variant="caption">{u.mobile ?? "-"}</Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      <Typography variant="body2">
                        {u.workStart} to {u.workEnd}
                      </Typography>
                      <Typography variant="caption">
                        {u.timezone.split("/")[1]?.replace("_", " ")}
                        {u.workingNow ? " · on now" : ""}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Tooltip title={u.availabilityNote ?? ""}>
                        <span>
                          <StatusChip status={u.availability} />
                        </span>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <StatusChip status={u.status} />
                      <Typography variant="caption" display="block">
                        Seen {ago(u.lastLoginAt)}
                      </Typography>
                    </TableCell>
                    {manage && (
                      <TableCell align="right">
                        <IconButton
                          aria-label={`Actions for ${u.fullName}`}
                          onClick={(e) => setMenu({ el: e.currentTarget, user: u })}
                        >
                          <MoreVertIcon />
                        </IconButton>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Section>

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            const u = menu!.user;
            setMenu(null);
            save.reset();
            setEdit({
              id: u.id,
              form: {
                fullName: u.fullName,
                username: u.username,
                email: u.email,
                mobile: u.mobile ?? "",
                department: u.department ?? "",
                roleKeys: u.roles.map((r) => r.key),
                timezone: u.timezone,
                workStart: u.workStart,
                workEnd: u.workEnd,
                languages: u.languages,
                status: u.status,
              },
            });
          }}
        >
          Edit
        </MenuItem>
        <MenuItem
          onClick={() => {
            const u = menu!.user;
            setMenu(null);
            setReset(u);
          }}
        >
          Reset password
        </MenuItem>
        <MenuItem
          disabled={menu?.user.id === me.id}
          onClick={() => {
            const u = menu!.user;
            setMenu(null);
            toggle.mutate(u);
          }}
        >
          {menu?.user.status === "active" ? "Deactivate" : "Reactivate"}
        </MenuItem>
      </Menu>

      <ConfirmDialog
        open={!!reset}
        title="Reset password?"
        text={`${reset?.fullName} will sign in with the company’s default password again.`}
        confirmLabel="Reset"
        busy={doReset.isPending}
        onConfirm={() => reset && doReset.mutate(reset)}
        onClose={() => setReset(null)}
      />

      <Dialog open={!!edit} onClose={() => setEdit(null)} maxWidth="sm" fullWidth>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (edit) save.mutate(edit);
          }}
        >
          <DialogTitle>{edit?.id ? "Edit user" : "Add a user"}</DialogTitle>
          <DialogContent>
            {f && (
              <Stack spacing={2} sx={{ pt: 1 }}>
                {err && <Alert severity="error">{err.message}</Alert>}
                {!edit?.id && (
                  <Alert severity="info">
                    They sign in with their username and the company’s default password. No email is
                    sent.
                  </Alert>
                )}
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField
                    label="Full name"
                    value={f.fullName}
                    onChange={(e) => setF({ fullName: e.target.value })}
                    error={!!fe("fullName")}
                    helperText={fe("fullName")}
                    required
                    autoFocus
                  />
                  <TextField
                    label="Username"
                    value={f.username}
                    onChange={(e) => setF({ username: e.target.value })}
                    disabled={!!edit?.id}
                    error={!!fe("username")}
                    helperText={fe("username")}
                    required
                  />
                </Stack>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField
                    label="Email"
                    type="email"
                    value={f.email}
                    onChange={(e) => setF({ email: e.target.value })}
                    error={!!fe("email")}
                    helperText={fe("email")}
                    required
                  />
                  <TextField
                    label="Mobile"
                    placeholder="+919800011111"
                    value={f.mobile}
                    onChange={(e) => setF({ mobile: e.target.value })}
                    error={!!fe("mobile")}
                    helperText={fe("mobile") ?? "With country code"}
                  />
                </Stack>
                <TextField
                  label="Department"
                  value={f.department}
                  onChange={(e) => setF({ department: e.target.value })}
                />
                <Autocomplete
                  multiple
                  options={roles.data?.roles ?? []}
                  getOptionLabel={(r) => r.name}
                  value={(roles.data?.roles ?? []).filter((r) => f.roleKeys.includes(r.key))}
                  onChange={(_, v) => setF({ roleKeys: v.map((r) => r.key) })}
                  renderInput={(p) => (
                    <TextField
                      {...p}
                      label="Roles"
                      error={!!fe("roleKeys")}
                      helperText={
                        fe("roleKeys") ??
                        "Roles decide which questions this person is asked to join for"
                      }
                    />
                  )}
                />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField
                    select
                    label="Time zone"
                    value={f.timezone}
                    onChange={(e) => setF({ timezone: e.target.value })}
                  >
                    {TIMEZONES.map((t) => (
                      <MenuItem key={t} value={t}>
                        {t}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Starts"
                    type="time"
                    value={f.workStart}
                    onChange={(e) => setF({ workStart: e.target.value })}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                  <TextField
                    label="Ends"
                    type="time"
                    value={f.workEnd}
                    onChange={(e) => setF({ workEnd: e.target.value })}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                </Stack>
                <Autocomplete
                  multiple
                  freeSolo
                  options={LANGUAGES}
                  value={f.languages}
                  onChange={(_, v) => setF({ languages: v })}
                  renderInput={(p) => <TextField {...p} label="Languages" />}
                />
                {edit?.id && (
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={f.status === "active"}
                        onChange={(e) => setF({ status: e.target.checked ? "active" : "inactive" })}
                        disabled={edit.id === me.id}
                      />
                    }
                    label="Active"
                  />
                )}
              </Stack>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button variant="text" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={save.isPending}>
              {edit?.id ? "Save changes" : "Add user"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
