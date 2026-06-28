"use client";

import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { RoomEvent, Track, TranscriptionSegment, Participant } from "livekit-client";
import { Mic, MicOff, Video, VideoOff, PhoneOff } from "lucide-react";
import { useState, useEffect, useCallback, useRef } from "react";
import AiAvatar from "./ai-avatar";
import { VoiceFingerprint } from "@/lib/voice-fingerprint";

export interface SpeakingState {
  aiSpeaking: boolean;
  candidateSpeaking: boolean;
}

export interface LiveSegment {
  id: string;
  speaker: "ai" | "candidate";
  text: string;
  isFinal: boolean;
}

interface InterviewRoomProps {
  token: string;
  serverUrl: string;
  onDisconnect: () => void;
  onSpeakingChange?: (state: SpeakingState) => void;
  onLiveTranscription?: (segments: LiveSegment[]) => void;
  onVoiceMismatch?: (mismatch: boolean) => void;
  aiSpeaking?: boolean;
}

function ParticipantView() {
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const localTrack = tracks.find((t) => t.participant.isLocal);

  return (
    <div className="relative w-full aspect-video bg-gray-900 overflow-hidden rounded-2xl">
      {localTrack ? (
        <VideoTrack trackRef={localTrack} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-gray-500">
          <VideoOff className="w-12 h-12" />
        </div>
      )}
      <div className="absolute bottom-3 left-3 bg-black/50 text-white text-xs px-3 py-1 uppercase tracking-wider font-semibold rounded-full">
        You
      </div>
    </div>
  );
}

function Controls({ onEnd }: { onEnd: () => void }) {
  const { localParticipant } = useLocalParticipant();
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={() => {
          localParticipant.setMicrophoneEnabled(!micOn);
          setMicOn(!micOn);
        }}
        className={`w-12 h-12 flex items-center justify-center transition rounded-full ${
          micOn ? "bg-gray-700 hover:bg-gray-600 text-white" : "bg-red-500 text-white"
        }`}
      >
        {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
      </button>
      <button
        onClick={() => {
          localParticipant.setCameraEnabled(!camOn);
          setCamOn(!camOn);
        }}
        className={`w-12 h-12 flex items-center justify-center transition rounded-full ${
          camOn ? "bg-gray-700 hover:bg-gray-600 text-white" : "bg-red-500 text-white"
        }`}
      >
        {camOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
      </button>
      <button
        onClick={onEnd}
        className="w-12 h-12 bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition rounded-full"
      >
        <PhoneOff className="w-5 h-5" />
      </button>
    </div>
  );
}

function SpeakingDetector({ onChange }: { onChange: (state: SpeakingState) => void }) {
  const { localParticipant } = useLocalParticipant();
  const remoteParticipants = useRemoteParticipants();

  useEffect(() => {
    const agentParticipant = remoteParticipants.find(
      (p) => p.isAgent || p.identity.startsWith("agent")
    );
    onChange({
      aiSpeaking: agentParticipant?.isSpeaking ?? false,
      candidateSpeaking: localParticipant.isSpeaking ?? false,
    });
  }, [
    localParticipant.isSpeaking,
    remoteParticipants,
    onChange,
  ]);

  return null;
}

function AgentAvatarPanel({ aiSpeaking }: { aiSpeaking: boolean }) {
  const remoteParticipants = useRemoteParticipants();
  const tracks = useTracks([Track.Source.Microphone], { onlySubscribed: true });
  const [agentAudioTrack, setAgentAudioTrack] = useState<MediaStreamTrack | null>(null);

  useEffect(() => {
    const agentParticipant = remoteParticipants.find(
      (p) => (p as any).isAgent || p.identity.startsWith("agent")
    );
    if (!agentParticipant) {
      setAgentAudioTrack(null);
      return;
    }

    const agentTrack = tracks.find(
      (t) => t.participant.identity === agentParticipant.identity
    );

    if (agentTrack?.publication?.track?.mediaStreamTrack) {
      setAgentAudioTrack(agentTrack.publication.track.mediaStreamTrack);
    } else {
      setAgentAudioTrack(null);
    }
  }, [remoteParticipants, tracks]);

  return (
    <div className="absolute bottom-4 left-4 w-36 h-36 z-50 overflow-hidden border-[1.5px] border-gray-700/50 rounded-2xl">
      <AiAvatar
        audioTrack={agentAudioTrack}
        isSpeaking={aiSpeaking}
      />
    </div>
  );
}

function VoiceVerifier({ onMismatch }: { onMismatch: (mismatch: boolean) => void }) {
  const { localParticipant } = useLocalParticipant();
  const fingerprintRef = useRef<VoiceFingerprint | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
    const mediaTrack = micPub?.track?.mediaStreamTrack;
    if (!mediaTrack) return;

    startedRef.current = true;
    const stream = new MediaStream([mediaTrack]);
    const fp = new VoiceFingerprint();
    fingerprintRef.current = fp;
    fp.start(stream, (mismatch) => {
      onMismatch(mismatch);
    });

    return () => {
      fp.stop();
      fingerprintRef.current = null;
      startedRef.current = false;
    };
  }, [localParticipant, localParticipant.getTrackPublication(Track.Source.Microphone)?.track, onMismatch]);

  return null;
}

function TranscriptionListener({ onSegments }: { onSegments: (segments: LiveSegment[]) => void }) {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();

  useEffect(() => {
    const handleTranscription = (
      segments: TranscriptionSegment[],
      participant?: Participant,
    ) => {
      const isAgent =
        participant && !participant.isLocal &&
        ((participant as any).isAgent || participant.identity.startsWith("agent"));

      const speaker: "ai" | "candidate" = isAgent ? "ai" : "candidate";

      const liveSegments: LiveSegment[] = segments.map((seg) => ({
        id: seg.id,
        speaker,
        text: seg.text,
        isFinal: seg.final,
      }));

      onSegments(liveSegments);
    };

    room.on(RoomEvent.TranscriptionReceived, handleTranscription);
    return () => {
      room.off(RoomEvent.TranscriptionReceived, handleTranscription);
    };
  }, [room, localParticipant, onSegments]);

  return null;
}

export default function InterviewRoom({
  token,
  serverUrl,
  onDisconnect,
  onSpeakingChange,
  onLiveTranscription,
  onVoiceMismatch,
  aiSpeaking = false,
}: InterviewRoomProps) {
  return (
    <LiveKitRoom
      token={token}
      serverUrl={serverUrl}
      connect={true}
      audio={{
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }}
      video={true}
      onDisconnected={onDisconnect}
      className="h-full"
    >
      <div className="flex flex-col h-full relative">
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="relative w-full max-w-3xl">
            <ParticipantView />
            <AgentAvatarPanel aiSpeaking={aiSpeaking} />
          </div>
        </div>
        <div className="flex justify-center pb-6">
          <Controls onEnd={onDisconnect} />
        </div>
      </div>
      <RoomAudioRenderer />
      {onSpeakingChange && <SpeakingDetector onChange={onSpeakingChange} />}
      {onLiveTranscription && <TranscriptionListener onSegments={onLiveTranscription} />}
      {onVoiceMismatch && <VoiceVerifier onMismatch={onVoiceMismatch} />}
    </LiveKitRoom>
  );
}
