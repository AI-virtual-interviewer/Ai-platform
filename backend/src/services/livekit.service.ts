import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

function getConfig() {
  const livekitHost = process.env.LIVEKIT_URL || "http://localhost:7880";
  const apiKey = process.env.LIVEKIT_API_KEY || "devkey";
  const apiSecret = process.env.LIVEKIT_API_SECRET || "secret";
  const httpHost = livekitHost.replace("ws://", "http://").replace("wss://", "https://");
  return { httpHost, apiKey, apiSecret };
}

export async function createRoom(roomName: string, metadata?: string) {
  const { httpHost, apiKey, apiSecret } = getConfig();
  const roomService = new RoomServiceClient(httpHost, apiKey, apiSecret);
  const room = await roomService.createRoom({
    name: roomName,
    metadata: metadata || "",
    emptyTimeout: 600,  // 10 min
    maxParticipants: 3,
  });

  // Agent auto-dispatches via LiveKit when a registered worker exists
  return room;
}

export async function generateToken(
  roomName: string,
  participantIdentity: string,
  participantName: string
): Promise<string> {
  const { apiKey, apiSecret } = getConfig();
  const token = new AccessToken(apiKey, apiSecret, {
    identity: participantIdentity,
    name: participantName,
  });
  token.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
  });
  return await token.toJwt();
}

export async function deleteRoom(roomName: string) {
  const { httpHost, apiKey, apiSecret } = getConfig();
  const roomService = new RoomServiceClient(httpHost, apiKey, apiSecret);
  await roomService.deleteRoom(roomName);
}
