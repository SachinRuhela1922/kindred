import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useCalls } from '@/lib/calls';
import { cn } from '@/lib/utils';
import UserAvatar from './UserAvatar';

function Timer({ since }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.floor((Date.now() - since) / 1000);
  return (
    <span className="tabular-nums">
      {String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}
    </span>
  );
}

function VideoEl({ stream, muted, className }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />;
}

function RoundBtn({ onClick, className, children, label }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button onClick={onClick} aria-label={label} className={cn('flex h-16 w-16 items-center justify-center rounded-full transition active:scale-95 [&_svg]:h-7 [&_svg]:w-7', className)}>
        {children}
      </button>
      <span className="text-xs text-white/80">{label}</span>
    </div>
  );
}

/** Full-screen ringing / in-call UI. Rendered once inside the app shell. */
export default function CallScreen() {
  const { call, accept, decline, hangUp, localStream, remoteStream, muted, cameraOff, toggleMute, toggleCamera } = useCalls();
  const isVideo = call?.kind === 'video';
  const status =
    call?.state === 'incoming' ? `Incoming ${call.kind} call…` : call?.state === 'outgoing' ? 'Ringing…' : call?.state === 'connecting' ? 'Connecting…' : null;

  return (
    <AnimatePresence>
      {call && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex flex-col bg-zinc-950 text-white">
          {/* Remote video fills the screen; otherwise a blurred photo backdrop */}
          {isVideo && remoteStream ? (
            <VideoEl stream={remoteStream} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              {call.peer.photo && <img src={call.peer.photo} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />}
              {!isVideo && remoteStream && <VideoEl stream={remoteStream} className="hidden" />}
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" />

          <div className="relative flex flex-1 flex-col items-center pt-20">
            {!(isVideo && remoteStream) && (
              <div className="relative mb-6">
                {(call.state === 'incoming' || call.state === 'outgoing') && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-primary/50" />}
                <UserAvatar src={call.peer.photo} name={call.peer.name} size="2xl" className="ring-4 ring-white/20" />
              </div>
            )}
            <h2 className="text-3xl font-bold drop-shadow">{call.peer.name}</h2>
            <p className="mt-2 text-white/80">{status || (call.startedAt ? <Timer since={call.startedAt} /> : 'Connected')}</p>
          </div>

          {/* Self view */}
          {isVideo && localStream && (
            <motion.div drag dragMomentum={false} className="absolute right-4 top-4 z-10 h-44 w-32 cursor-grab overflow-hidden rounded-2xl border-2 border-white/30 shadow-card md:h-56 md:w-40">
              {cameraOff ? <div className="flex h-full items-center justify-center bg-zinc-800"><VideoOff /></div> : <VideoEl stream={localStream} muted className="h-full w-full scale-x-[-1] object-cover" />}
            </motion.div>
          )}

          <div className="safe-bottom relative flex items-center justify-center gap-6 pb-12">
            {call.state === 'incoming' ? (
              <>
                <RoundBtn onClick={decline} label="Decline" className="bg-red-500 hover:bg-red-600">
                  <PhoneOff />
                </RoundBtn>
                <RoundBtn onClick={accept} label="Accept" className="animate-bounce bg-emerald-500 hover:bg-emerald-600">
                  {isVideo ? <Video /> : <Phone />}
                </RoundBtn>
              </>
            ) : (
              <>
                <RoundBtn onClick={toggleMute} label={muted ? 'Unmute' : 'Mute'} className={muted ? 'bg-white text-zinc-900' : 'bg-white/15 backdrop-blur'}>
                  {muted ? <MicOff /> : <Mic />}
                </RoundBtn>
                {isVideo && (
                  <RoundBtn onClick={toggleCamera} label={cameraOff ? 'Camera on' : 'Camera off'} className={cameraOff ? 'bg-white text-zinc-900' : 'bg-white/15 backdrop-blur'}>
                    {cameraOff ? <VideoOff /> : <Video />}
                  </RoundBtn>
                )}
                <RoundBtn onClick={hangUp} label="End" className="bg-red-500 hover:bg-red-600">
                  <PhoneOff />
                </RoundBtn>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
