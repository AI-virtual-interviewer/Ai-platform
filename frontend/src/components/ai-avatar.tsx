"use client";

import { useRef, useEffect, useState } from "react";

interface AiAvatarProps {
  audioTrack?: MediaStreamTrack | null;
  isSpeaking: boolean;
  transcriptionText?: string;
}

export default function AiAvatar({
  audioTrack,
  isSpeaking,
}: AiAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const [audioLevel, setAudioLevel] = useState(0);

  // Audio analysis
  useEffect(() => {
    if (!audioTrack) {
      analyserRef.current = null;
      return;
    }

    const audioCtx = new AudioContext();
    const stream = new MediaStream([audioTrack]);
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.7;
    source.connect(analyser);
    analyserRef.current = analyser;

    return () => {
      cancelAnimationFrame(rafRef.current);
      audioCtx.close();
      analyserRef.current = null;
    };
  }, [audioTrack]);

  // Visualizer rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const maybeCtx = canvas.getContext("2d");
    if (!maybeCtx) return;
    const ctx: CanvasRenderingContext2D = maybeCtx;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const W = rect.width;
    const H = rect.height;
    const centerX = W / 2;
    const centerY = H / 2;
    const baseRadius = Math.min(W, H) * 0.25;
    const barCount = 48;

    function draw() {
      ctx.clearRect(0, 0, W, H);

      let dataArray: Uint8Array<ArrayBuffer> | null = null;
      if (analyserRef.current) {
        dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
      }

      // Calculate overall level
      let level = 0;
      if (dataArray) {
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        level = sum / dataArray.length / 255;
      }
      setAudioLevel(level);

      const t = performance.now() * 0.001;

      // Outer glow when speaking
      if (isSpeaking && level > 0.02) {
        const glowRadius = baseRadius + 20 + level * 30;
        const gradient = ctx.createRadialGradient(
          centerX, centerY, baseRadius,
          centerX, centerY, glowRadius
        );
        gradient.addColorStop(0, `rgba(196, 160, 154, ${0.15 + level * 0.2})`);
        gradient.addColorStop(1, "rgba(196, 160, 154, 0)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(centerX, centerY, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Central circle
      const cGrad = ctx.createRadialGradient(
        centerX - 5, centerY - 5, 0,
        centerX, centerY, baseRadius
      );
      cGrad.addColorStop(0, "#6b4040");
      cGrad.addColorStop(1, "#3f2323");
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.arc(centerX, centerY, baseRadius, 0, Math.PI * 2);
      ctx.fill();

      // Audio bars around the circle
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;

        let barHeight: number;
        if (isSpeaking && dataArray && dataArray.length > 0) {
          const idx = Math.floor((i / barCount) * dataArray.length);
          const val = dataArray[idx] / 255;
          // Add slight wave animation
          const wave = Math.sin(t * 3 + i * 0.3) * 0.15;
          barHeight = (val + wave) * 28 + 2;
        } else {
          // Idle breathing animation
          barHeight = 2 + Math.sin(t * 1.5 + i * 0.15) * 2;
        }

        barHeight = Math.max(2, Math.min(barHeight, 35));

        const innerR = baseRadius + 4;
        const outerR = innerR + barHeight;
        const x1 = centerX + Math.cos(angle) * innerR;
        const y1 = centerY + Math.sin(angle) * innerR;
        const x2 = centerX + Math.cos(angle) * outerR;
        const y2 = centerY + Math.sin(angle) * outerR;

        const alpha = isSpeaking ? 0.5 + (barHeight / 35) * 0.5 : 0.3;
        ctx.strokeStyle = `rgba(217, 184, 174, ${alpha})`;
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // "AI" label in center
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.font = `bold ${Math.round(baseRadius * 0.35)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("AI", centerX, centerY);

      rafRef.current = requestAnimationFrame(draw);
    }

    draw();
    return () => cancelAnimationFrame(rafRef.current);
  }, [isSpeaking]);

  return (
    <div className="relative w-full h-full bg-gradient-to-br from-night-edge to-night rounded-xl overflow-hidden">
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ display: "block" }}
      />
      {isSpeaking && (
        <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[10px] text-emerald-400 font-medium">Speaking</span>
        </div>
      )}
    </div>
  );
}
