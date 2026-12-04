import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useSession, chime } from './session.jsx';

const CallCtx = createContext(null);
export const useCalls = () => useContext(CallCtx);

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const ENDED_TEXT = { missed: 'No answer', rejected: 'Call declined', ended: 'Call ended', failed: 'Call failed' };

/**
 * Voice & video calls between matches over WebRTC.
 * Signaling (offer / answer / ICE) travels over the app's socket; media goes peer-to-peer.
 * state: idle | outgoing | incoming | connecting | active
 */
export function CallProvider({ children }) {
  const { socket } = useSession();
  const [call, setCall] = useState(null); // { id, kind, peer:{email,name,photo}, direction, state, startedAt }
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const pcRef = useRef(null);
  const pendingIce = useRef([]);
  const callRef = useRef(null);
  const ringRef = useRef(null);
  callRef.current = call;

  const stopRing = () => {
    clearInterval(ringRef.current);
    ringRef.current = null;
  };
  const startRing = () => {
    stopRing();
    chime('message');
    ringRef.current = setInterval(() => chime('message'), 2200);
  };

  const cleanup = useCallback(() => {
    stopRing();
    pcRef.current?.close();
    pcRef.current = null;
    pendingIce.current = [];
    setLocalStream((s) => {
      s?.getTracks().forEach((t) => t.stop());
      return null;
    });
    setRemoteStream(null);
    setMuted(false);
    setCameraOff(false);
    setCall(null);
  }, []);

  const getMedia = async (kind) => {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' ? { facingMode: 'user', width: { ideal: 1280 } } : false });
    } catch (err) {
      throw new Error(err.name === 'NotAllowedError' ? 'Allow microphone' + (kind === 'video' ? ' and camera' : '') + ' access to make calls' : 'Could not access your microphone/camera');
    }
  };

  const createPeer = useCallback(
    (callId, stream) => {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => e.candidate && socket.emit('call:signal', { callId, data: { type: 'ice', candidate: e.candidate.toJSON() } });
      pc.ontrack = (e) => setRemoteStream(e.streams[0]);
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setCall((c) => (c ? { ...c, state: 'active', startedAt: c.startedAt || Date.now() } : c));
        if (pc.connectionState === 'failed') {
          toast.error('Call connection failed', { description: 'The network blocked a direct connection.' });
          socket.emit('call:end', { callId });
          cleanup();
        }
      };
      pcRef.current = pc;
      return pc;
    },
    [socket, cleanup]
  );

  const flushIce = async () => {
    for (const c of pendingIce.current) await pcRef.current?.addIceCandidate(c).catch(() => {});
    pendingIce.current = [];
  };

  const startCall = useCallback(
    async (peer, kind) => {
      if (!socket) return;
      if (callRef.current) return toast('You are already on a call');
      try {
        const stream = await getMedia(kind);
        setLocalStream(stream);
        const r = await new Promise((res) => socket.emit('call:invite', { to: peer.email, kind }, res));
        if (!r?.ok) {
          stream.getTracks().forEach((t) => t.stop());
          setLocalStream(null);
          return toast.error(r?.error || 'Could not start the call');
        }
        setCall({ id: r.callId, kind, peer, direction: 'out', state: 'outgoing' });
      } catch (err) {
        toast.error(err.message);
        cleanup();
      }
    },
    [socket, cleanup]
  );

  const accept = useCallback(async () => {
    const c = callRef.current;
    if (!c) return;
    stopRing();
    try {
      const stream = await getMedia(c.kind);
      setLocalStream(stream);
      createPeer(c.id, stream); // ready before the caller sends the offer
      setCall({ ...c, state: 'connecting' });
      const r = await new Promise((res) => socket.emit('call:accept', { callId: c.id }, res));
      if (!r?.ok) {
        toast(r?.error || 'Call ended');
        cleanup();
      }
    } catch (err) {
      toast.error(err.message);
      socket.emit('call:reject', { callId: c.id });
      cleanup();
    }
  }, [socket, createPeer, cleanup]);

  const decline = useCallback(() => {
    const c = callRef.current;
    if (c) socket?.emit('call:reject', { callId: c.id });
    cleanup();
  }, [socket, cleanup]);

  const hangUp = useCallback(() => {
    const c = callRef.current;
    if (c) socket?.emit('call:end', { callId: c.id });
    cleanup();
  }, [socket, cleanup]);

  const toggleMute = () => {
    localStream?.getAudioTracks().forEach((t) => (t.enabled = muted));
    setMuted(!muted);
  };
  const toggleCamera = () => {
    localStream?.getVideoTracks().forEach((t) => (t.enabled = cameraOff));
    setCameraOff(!cameraOff);
  };

  useEffect(() => {
    if (!socket) return;
    const onIncoming = ({ callId, kind, from }) => {
      if (callRef.current) return socket.emit('call:reject', { callId }); // busy
      setCall({ id: callId, kind, peer: from, direction: 'in', state: 'incoming' });
      startRing();
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification(`Incoming ${kind} call`, { body: `${from.name} is calling you` });
    };
    const onAccepted = async ({ callId }) => {
      const c = callRef.current;
      if (!c || c.id !== callId) return;
      setCall({ ...c, state: 'connecting' });
      const stream = localStreamRef.current;
      const pc = createPeer(callId, stream);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('call:signal', { callId, data: { type: 'offer', sdp: offer.sdp } });
    };
    const onSignal = async ({ callId, data }) => {
      const c = callRef.current;
      const pc = pcRef.current;
      if (!c || c.id !== callId || !pc) return;
      if (data.type === 'offer') {
        await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
        await flushIce();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('call:signal', { callId, data: { type: 'answer', sdp: answer.sdp } });
      } else if (data.type === 'answer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
        await flushIce();
      } else if (data.type === 'ice' && data.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
        else pendingIce.current.push(data.candidate);
      }
    };
    const onEnded = ({ callId, status }) => {
      if (callRef.current?.id !== callId) return;
      toast(ENDED_TEXT[status] || 'Call ended');
      cleanup();
    };
    const onTaken = ({ callId }) => callRef.current?.id === callId && callRef.current.state === 'incoming' && cleanup();
    socket.on('call:incoming', onIncoming);
    socket.on('call:accepted', onAccepted);
    socket.on('call:signal', onSignal);
    socket.on('call:ended', onEnded);
    socket.on('call:taken', onTaken);
    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:accepted', onAccepted);
      socket.off('call:signal', onSignal);
      socket.off('call:ended', onEnded);
      socket.off('call:taken', onTaken);
    };
  }, [socket, createPeer, cleanup]);

  const localStreamRef = useRef(null);
  localStreamRef.current = localStream;

  return (
    <CallCtx.Provider value={{ call, startCall, accept, decline, hangUp, localStream, remoteStream, muted, cameraOff, toggleMute, toggleCamera }}>
      {children}
    </CallCtx.Provider>
  );
}
