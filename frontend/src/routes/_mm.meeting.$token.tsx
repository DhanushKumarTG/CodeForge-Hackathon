import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CircularProgress,
  Drawer,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import CallEndOutlinedIcon from "@mui/icons-material/CallEndOutlined";
import CloseIcon from "@mui/icons-material/Close";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import MicOutlinedIcon from "@mui/icons-material/MicOutlined";
import MicOffOutlinedIcon from "@mui/icons-material/MicOffOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import VideocamOffOutlinedIcon from "@mui/icons-material/VideocamOffOutlined";
import { alpha } from "@mui/material/styles";
import {
  LocalVideoTrack,
  Room,
  RoomEvent,
  Track,
  type RemoteAudioTrack,
  type RemoteVideoTrack,
} from "livekit-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { ErrorState } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/meeting/$token")({
  head: () => ({ meta: [{ title: "Join meeting · MetaMate" }] }),
  component: MeetingPage,
});

interface MeetingDetails {
  id: string;
  productName: string;
  productUrl: string;
  status: "created" | "active" | "ended";
  createdAt: string;
}

interface JoinCredentials {
  serverUrl: string;
  token: string;
}

function MeetingPage() {
  const { token } = Route.useParams();
  const [name, setName] = useState("");
  const [credentials, setCredentials] = useState<JoinCredentials | null>(null);
  const [left, setLeft] = useState(false);
  const meeting = useQuery({
    queryKey: ["public-meeting", token],
    queryFn: () => api.get<MeetingDetails>(`/meetings/${token}`),
    retry: false,
  });
  const join = useMutation({
    mutationFn: () => api.post<JoinCredentials>(`/meetings/${token}/join`, { name: name.trim() }),
    onSuccess: (value) => {
      setLeft(false);
      setCredentials(value);
    },
  });

  return (
    <Box
      sx={{
        height: "100dvh",
        maxHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        bgcolor: credentials ? "#202124" : "background.default",
        color: "text.primary",
      }}
    >
      <Box
        sx={{
          width: "100%",
          maxWidth: credentials ? "none" : 1050,
          flex: 1,
          minHeight: 0,
          mx: "auto",
          p: credentials ? { xs: 1, md: 1.5 } : { xs: 2, md: 4 },
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        {meeting.isLoading ? (
          <Box sx={{ flex: 1, display: "grid", placeItems: "center" }}>
            <CircularProgress />
          </Box>
        ) : meeting.isError ? (
          <Box sx={{ maxWidth: 520, mx: "auto", mt: 6 }}>
            <ErrorState error={meeting.error} />
            <Typography color="text.secondary" sx={{ mt: 2 }}>
              Ask the person who shared this link for a valid meeting URL.
            </Typography>
          </Box>
        ) : meeting.data?.status === "ended" ? (
          <Alert severity="info">This meeting has ended.</Alert>
        ) : credentials ? (
          <ConnectedMeeting
            credentials={credentials}
            demoUrl={meeting.data?.productUrl}
            productName={meeting.data?.productName ?? "product"}
            onLeave={() => {
              setCredentials(null);
              setLeft(true);
            }}
          />
        ) : (
          <Card
            sx={{
              maxWidth: 520,
              width: "100%",
              mx: "auto",
              my: "auto",
              p: { xs: 2.5, sm: 4 },
              overflow: "auto",
            }}
          >
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="h2" component="h1">
                  Join {meeting.data?.productName}
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 0.75 }}>
                  Enter your name to join this live product demo.
                </Typography>
              </Box>
              {left && <Alert severity="success">You left the meeting.</Alert>}
              {join.isError && <Alert severity="error">{join.error.message}</Alert>}
              <TextField
                label="Your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                inputProps={{ maxLength: 80 }}
              />
              <Button
                variant="contained"
                size="large"
                disabled={!name.trim() || join.isPending}
                onClick={() => join.mutate()}
              >
                {join.isPending ? "Joining…" : "Join meeting"}
              </Button>
            </Stack>
          </Card>
        )}
      </Box>
    </Box>
  );
}

interface VideoTile {
  id: string;
  participantId: string;
  name: string;
  track: LocalVideoTrack | RemoteVideoTrack;
}

interface AudioItem {
  id: string;
  participantId: string;
  track: RemoteAudioTrack;
}

interface MeetingPerson {
  id: string;
  name: string;
  isLocal: boolean;
}

function safeHttpUrl(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function VideoElement({ track, muted }: { track: VideoTile["track"]; muted: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const element = ref.current;
    track.attach(element);
    element.autoplay = true;
    element.playsInline = true;
    element.muted = muted;
    return () => {
      track.detach(element);
    };
  }, [track, muted]);
  return <video ref={ref} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
}

function AudioElement({ track }: { track: RemoteAudioTrack }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const element = track.attach(ref.current);
    element.autoplay = true;
    return () => {
      track.detach(element);
    };
  }, [track]);
  return <audio ref={ref} />;
}

function ParticipantGrid({ people, videos }: { people: MeetingPerson[]; videos: VideoTile[] }) {
  return (
    <Box
      aria-label="People in the meeting"
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "repeat(3, minmax(0, 1fr))",
          sm: "repeat(2, minmax(0, 1fr))",
        },
        gap: 0.75,
        alignContent: "start",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      {people.map((person) => {
        const video = videos.find((item) => item.participantId === person.id);
        const initials = person.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
          .toUpperCase();
        return (
          <Card
            key={person.id}
            sx={{
              position: "relative",
              justifySelf: "center",
              width: "100%",
              maxWidth: 160,
              height: "auto",
              aspectRatio: "1 / 1",
              minWidth: 0,
              minHeight: 0,
              overflow: "hidden",
              bgcolor: "#3c4043",
              border: "1px solid rgba(255,255,255,.08)",
              borderRadius: 1.5,
            }}
          >
            {video ? (
              <VideoElement track={video.track} muted={person.isLocal} />
            ) : (
              <Box sx={{ height: "100%", display: "grid", placeItems: "center" }}>
                <Avatar
                  sx={{
                    width: { xs: 24, sm: 34 },
                    height: { xs: 24, sm: 34 },
                    bgcolor: "#5f6368",
                    fontSize: { xs: 10, sm: 14 },
                  }}
                >
                  {initials || "?"}
                </Avatar>
              </Box>
            )}
            <Typography
              variant="caption"
              noWrap
              sx={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                px: 0.75,
                py: 0.25,
                bgcolor: alpha("#000", 0.62),
                color: "#fff",
                fontSize: { xs: 9, sm: 11 },
                textAlign: "center",
              }}
            >
              {person.name}
              {person.isLocal ? " (you)" : ""}
            </Typography>
          </Card>
        );
      })}
    </Box>
  );
}

function MeetingControls({
  micEnabled,
  cameraEnabled,
  onToggleMic,
  onToggleCamera,
  onLeave,
}: {
  micEnabled: boolean;
  cameraEnabled: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onLeave: () => void;
}) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="center" spacing={1}>
      <Tooltip title={micEnabled ? "Mute microphone" : "Unmute microphone"}>
        <IconButton
          sx={{
            width: 44,
            height: 44,
            color: micEnabled ? "#5f6368" : "#e8eaed",
            bgcolor: micEnabled ? "transparent" : "#b3261e",
            "&:hover": { bgcolor: micEnabled ? "rgba(255,255,255,.12)" : "#c5362f" },
          }}
          onClick={onToggleMic}
          aria-label={micEnabled ? "Mute microphone" : "Unmute microphone"}
        >
          {micEnabled ? <MicOutlinedIcon /> : <MicOffOutlinedIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip title={cameraEnabled ? "Turn camera off" : "Turn camera on"}>
        <IconButton
          sx={{
            width: 44,
            height: 44,
            color: cameraEnabled ? "#5f6368" : "#e8eaed",
            bgcolor: cameraEnabled ? "transparent" : "#b3261e",
            "&:hover": { bgcolor: cameraEnabled ? "rgba(255,255,255,.12)" : "#c5362f" },
          }}
          onClick={onToggleCamera}
          aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
        >
          {cameraEnabled ? <VideocamOutlinedIcon /> : <VideocamOffOutlinedIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip title="Leave meeting">
        <IconButton
          sx={{
            width: 44,
            height: 44,
            color: "#fff",
            bgcolor: "#b3261e",
            "&:hover": { bgcolor: "#c5362f" },
          }}
          onClick={onLeave}
          aria-label="Leave meeting"
        >
          <CallEndOutlinedIcon />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

function ConnectedMeeting({
  credentials,
  demoUrl,
  productName,
  onLeave,
}: {
  credentials: JoinCredentials;
  demoUrl: string | undefined;
  productName: string;
  onLeave: () => void;
}) {
  const [room, setRoom] = useState<Room | null>(null);
  const [videos, setVideos] = useState<VideoTile[]>([]);
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [people, setPeople] = useState<MeetingPerson[]>([]);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [peopleOpen, setPeopleOpen] = useState(false);
  const embedUrl = safeHttpUrl(demoUrl);

  useEffect(() => {
    let disposed = false;
    const activeRoom = new Room({ adaptiveStream: true, dynacast: true });
    setRoom(activeRoom);
    const syncPeople = () => {
      const local = activeRoom.localParticipant;
      setPeople(
        [local, ...activeRoom.remoteParticipants.values()].map((participant) => ({
          id: participant.sid || participant.identity,
          name: participant.name || participant.identity,
          isLocal: participant === local,
        })),
      );
    };

    activeRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
      if (track.kind === Track.Kind.Video && publication.source === Track.Source.Camera) {
        const id = track.sid ?? `${participant.sid}-${track.kind}`;
        setVideos((items) => [
          ...items.filter((item) => item.id !== id),
          {
            id,
            participantId: participant.sid,
            name: participant.name || participant.identity,
            track: track as RemoteVideoTrack,
          },
        ]);
      } else if (track.kind === Track.Kind.Audio) {
        const id = track.sid ?? `${participant.sid}-${track.kind}`;
        setAudios((items) => [
          ...items.filter((item) => item.id !== id),
          { id, participantId: participant.sid, track: track as RemoteAudioTrack },
        ]);
      }
      syncPeople();
    });
    activeRoom.on(RoomEvent.TrackUnsubscribed, (track, publication) => {
      if (publication.source === Track.Source.Camera) {
        setVideos((items) => items.filter((item) => item.track !== track));
      }
      setAudios((items) => items.filter((item) => item.track !== track));
      syncPeople();
    });
    activeRoom.on(RoomEvent.ParticipantConnected, syncPeople);
    activeRoom.on(RoomEvent.ParticipantDisconnected, (participant) => {
      setVideos((items) => items.filter((item) => item.participantId !== participant.sid));
      setAudios((items) => items.filter((item) => item.participantId !== participant.sid));
      syncPeople();
    });
    activeRoom.on(RoomEvent.LocalTrackPublished, (publication) => {
      if (
        publication.source === Track.Source.Camera &&
        publication.track instanceof LocalVideoTrack
      ) {
        const track = publication.track;
        const id = track.sid ?? `${activeRoom.localParticipant.sid}-camera`;
        setVideos((items) => [
          ...items.filter((item) => item.id !== id),
          {
            id,
            participantId: activeRoom.localParticipant.sid,
            name: activeRoom.localParticipant.name || "You",
            track,
          },
        ]);
      }
      syncPeople();
    });
    activeRoom.on(RoomEvent.LocalTrackUnpublished, (publication) => {
      if (publication.source === Track.Source.Camera) {
        setVideos((items) => items.filter((item) => item.track !== publication.track));
      }
      syncPeople();
    });
    activeRoom.on(RoomEvent.Disconnected, () => {
      if (!disposed) {
        setConnected(false);
        setError("The meeting connection was closed.");
      }
    });

    void (async () => {
      try {
        await activeRoom.connect(credentials.serverUrl, credentials.token);
        if (disposed) return;
        syncPeople();
        setConnected(true);
        try {
          await activeRoom.localParticipant.enableCameraAndMicrophone();
        } catch {
          if (!disposed) {
            setMicEnabled(false);
            setCameraEnabled(false);
          }
        }
      } catch {
        if (!disposed)
          setError("Could not connect to the meeting. Check your connection and try again.");
      }
    })();

    return () => {
      disposed = true;
      void activeRoom.disconnect();
    };
  }, [credentials]);

  const toggleMic = async () => {
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!micEnabled);
      setMicEnabled(!micEnabled);
    } catch {
      setError("Could not change microphone settings. Check your browser permissions.");
    }
  };
  const toggleCamera = async () => {
    if (!room) return;
    try {
      await room.localParticipant.setCameraEnabled(!cameraEnabled);
      setCameraEnabled(!cameraEnabled);
    } catch {
      setError("Could not change camera settings. Check your browser permissions.");
    }
  };

  if (!connected && !error) {
    return (
      <Box sx={{ flex: 1, minHeight: 0, display: "grid", placeItems: "center" }}>
        <CircularProgress />
      </Box>
    );
  }
  if (!connected) {
    return (
      <Stack spacing={2} alignItems="center" justifyContent="center" sx={{ flex: 1, minHeight: 0 }}>
        <Alert severity="error">{error}</Alert>
        <Button onClick={onLeave}>Return to meeting details</Button>
      </Stack>
    );
  }

  return (
    <Box
      sx={{
        position: "relative",
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        gap: 1,
        overflow: "hidden",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ flexShrink: 0, minHeight: 30, color: "#e8eaed" }}
      >
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          Live demo · {productName}
        </Typography>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Typography
            variant="caption"
            sx={{ display: { xs: "none", sm: "block" }, color: "#bdc1c6" }}
          >
            {people.length} {people.length === 1 ? "person" : "people"} in the call
          </Typography>
          <Button
            startIcon={<GroupsOutlinedIcon />}
            onClick={() => setPeopleOpen(true)}
            size="small"
            color="inherit"
            aria-label={`Show ${people.length} participants`}
            sx={{ display: { xs: "inline-flex", sm: "none" }, color: "#e8eaed" }}
          >
            {people.length}
          </Button>
        </Stack>
      </Stack>

      {error && (
        <Alert severity="warning" sx={{ flexShrink: 0 }}>
          {error}
        </Alert>
      )}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gap: 1,
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: peopleOpen ? "minmax(0, 1fr) 220px" : "minmax(0, 1fr) 56px",
            lg: peopleOpen ? "minmax(0, 1fr) 280px" : "minmax(0, 1fr) 56px",
          },
          gridTemplateRows: "minmax(0, 1fr)",
        }}
      >
        <Card
          sx={{
            gridColumn: 1,
            gridRow: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            bgcolor: "#303134",
            borderRadius: 2,
          }}
        >
          <Stack
            direction="row"
            alignItems="center"
            spacing={1}
            sx={{ flexShrink: 0, height: 36, px: 1.5, color: "#e8eaed" }}
          >
            <Typography variant="caption" sx={{ flex: 1 }} noWrap>
              {embedUrl ? new URL(embedUrl).hostname : "Product preview"}
            </Typography>
            <Tooltip title="The product site must allow embedding in its Content-Security-Policy or X-Frame-Options.">
              <IconButton size="small" color="inherit" aria-label="Iframe embedding requirements">
                <InfoOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            {embedUrl && (
              <Button
                component="a"
                href={embedUrl}
                target="_blank"
                rel="noreferrer noopener"
                size="small"
                color="inherit"
                startIcon={<OpenInNewIcon />}
                sx={{ whiteSpace: "nowrap" }}
              >
                Open site
              </Button>
            )}
          </Stack>
          <Box sx={{ flex: 1, minHeight: 0, bgcolor: "#fff" }}>
            {embedUrl ? (
              <Box
                component="iframe"
                src={embedUrl}
                title={`${productName} product demo`}
                allow="autoplay; clipboard-write; fullscreen"
                loading="eager"
                referrerPolicy="no-referrer"
                sandbox="allow-forms allow-popups allow-scripts allow-same-origin"
                sx={{ display: "block", width: "100%", height: "100%", border: 0 }}
              />
            ) : (
              <Box sx={{ height: "100%", display: "grid", placeItems: "center", p: 2 }}>
                <Typography color="text.secondary">
                  No embeddable product URL is configured.
                </Typography>
              </Box>
            )}
          </Box>
        </Card>

        <Box
          sx={{
            gridColumn: 2,
            gridRow: 1,
            minWidth: 0,
            minHeight: 0,
            display: { xs: "none", sm: "flex" },
            flexDirection: "column",
          }}
        >
          {peopleOpen ? (
            <Card
              sx={{
                flex: 1,
                minHeight: 0,
                p: 1,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                bgcolor: "#303134",
                color: "#e8eaed",
                borderRadius: 2,
              }}
            >
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{ flexShrink: 0, mb: 1, px: 0.5 }}
              >
                <Typography variant="caption" sx={{ color: "#bdc1c6" }}>
                  People · {people.length}
                </Typography>
                <IconButton
                  size="small"
                  aria-label="Minimize participants"
                  onClick={() => setPeopleOpen(false)}
                  sx={{ color: "#e8eaed" }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
              <ParticipantGrid people={people} videos={videos} />
            </Card>
          ) : (
            <Card
              sx={{
                alignSelf: "flex-start",
                p: 0.5,
                bgcolor: "#303134",
                color: "#e8eaed",
                borderRadius: 2,
              }}
            >
              <Stack alignItems="center" spacing={0.25}>
                <IconButton
                  aria-label={`Show ${people.length} participants`}
                  onClick={() => setPeopleOpen(true)}
                  sx={{ color: "#e8eaed" }}
                >
                  <GroupsOutlinedIcon />
                </IconButton>
                <Typography variant="caption" sx={{ color: "#bdc1c6" }}>
                  {people.length}
                </Typography>
              </Stack>
            </Card>
          )}
        </Box>
      </Box>

      <Box
        sx={{
          display: "flex",
          position: "absolute",
          bottom: { xs: 0.5, sm: 1 },
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 1,
          px: 1,
          py: 0.75,
        }}
      >
        <MeetingControls
          micEnabled={micEnabled}
          cameraEnabled={cameraEnabled}
          onToggleMic={() => void toggleMic()}
          onToggleCamera={() => void toggleCamera()}
          onLeave={onLeave}
        />
      </Box>

      <Drawer
        anchor="right"
        open={peopleOpen}
        onClose={() => setPeopleOpen(false)}
        sx={{
          display: { xs: "block", sm: "none" },
          "& .MuiDrawer-paper": {
            width: "min(86vw, 360px)",
            height: "100dvh",
            maxHeight: "100dvh",
            boxSizing: "border-box",
            p: 1.5,
            display: "flex",
            flexDirection: "column",
            bgcolor: "#303134",
            color: "#e8eaed",
            overflow: "hidden",
          },
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
          <Typography variant="subtitle1">People · {people.length}</Typography>
          <IconButton
            aria-label="Close participants"
            onClick={() => setPeopleOpen(false)}
            sx={{ color: "#e8eaed" }}
          >
            <CloseIcon />
          </IconButton>
        </Stack>
        <ParticipantGrid people={people} videos={videos} />
      </Drawer>

      {audios.map((item) => (
        <AudioElement key={item.id} track={item.track} />
      ))}
    </Box>
  );
}
