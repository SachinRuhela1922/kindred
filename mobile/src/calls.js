import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, StyleSheet, Text, Vibration, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { mediaUrl } from './api';
import { Avatar, Press } from './components/ui';
import { clock } from './format';
import { appInForeground, showLocal } from './notifications';
import { useSession } from './session';
import { C } from './theme';

const CallCtx = createContext(null);
export const useCalls = () => useContext(CallCtx);

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const ENDED_TEXT = { missed: 'No answer', rejected: 'Call declined', ended: 'Call ended', failed: 'Call failed' };

/**
 * WebRTC runs inside a WebView (Expo Go has no native WebRTC module). The page gets
 * camera/mic, creates the peer connection and talks to us with postMessage; we relay
 * offer / answer / ICE over the app socket — the same signaling format the web app uses.
 */
const RTC_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}
#remote{position:fixed;top:0;left:0;width:100%;height:100%;object-fit:cover;background:#000}
#local{position:fixed;right:14px;top:110px;width:108px;height:160px;object-fit:cover;border-radius:18px;transform:scaleX(-1);background:#222;z-index:2;box-shadow:0 6px 20px rgba(0,0,0,.4)}
.voice #local,.voice #remote{opacity:0}</style></head><body>
<video id="remote" autoplay playsinline></video><video id="local" autoplay playsinline muted></video>
<script>
var post=function(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))};
var pc,stream,pending=[],facing='user';
window.init=async function(c){
  if(c.kind!=='video')document.body.className='voice';
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true,video:c.kind==='video'?{facingMode:'user'}:false});}
  catch(e){post({type:'error',message:String(e&&e.name||e)});return;}
  document.getElementById('local').srcObject=stream;
  pc=new RTCPeerConnection({iceServers:c.ice});
  stream.getTracks().forEach(function(t){pc.addTrack(t,stream)});
  pc.onicecandidate=function(e){if(e.candidate)post({type:'signal',data:{type:'ice',candidate:e.candidate.toJSON()}})};
  pc.ontrack=function(e){var r=document.getElementById('remote');if(r.srcObject!==e.streams[0]){r.srcObject=e.streams[0];r.play().catch(function(){})}};
  pc.onconnectionstatechange=function(){post({type:'state',state:pc.connectionState})};
  post({type:'ready'});
};
window.offer=async function(){var o=await pc.createOffer();await pc.setLocalDescription(o);post({type:'signal',data:{type:'offer',sdp:o.sdp}})};
var flush=async function(){for(var i=0;i<pending.length;i++)await pc.addIceCandidate(pending[i]).catch(function(){});pending=[]};
window.signal=async function(d){try{
  if(d.type==='offer'){await pc.setRemoteDescription({type:'offer',sdp:d.sdp});await flush();var a=await pc.createAnswer();await pc.setLocalDescription(a);post({type:'signal',data:{type:'answer',sdp:a.sdp}})}
  else if(d.type==='answer'){await pc.setRemoteDescription({type:'answer',sdp:d.sdp});await flush()}
  else if(d.type==='ice'&&d.candidate){if(pc.remoteDescription)await pc.addIceCandidate(d.candidate).catch(function(){});else pending.push(d.candidate)}
}catch(e){post({type:'log',message:String(e)})}};
window.mute=function(m){stream&&stream.getAudioTracks().forEach(function(t){t.enabled=!m})};
window.camera=function(off){stream&&stream.getVideoTracks().forEach(function(t){t.enabled=!off})};
window.flip=async function(){try{facing=facing==='user'?'environment':'user';
  var s=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing}});var t=s.getVideoTracks()[0];
  var sender=pc.getSenders().find(function(x){return x.track&&x.track.kind==='video'});if(sender)await sender.replaceTrack(t);
  stream.getVideoTracks().forEach(function(v){v.stop();stream.removeTrack(v)});stream.addTrack(t);
  var l=document.getElementById('local');l.srcObject=stream;l.style.transform=facing==='user'?'scaleX(-1)':'none';
}catch(e){post({type:'log',message:String(e)})}};
window.hangup=function(){try{pc&&pc.close();stream&&stream.getTracks().forEach(function(t){t.stop()})}catch(e){}};
post({type:'loaded'});
</script></body></html>`;

async function askPermissions(kind) {
  const mic = await requestRecordingPermissionsAsync();
  if (!mic.granted) throw new Error('Allow microphone access to make calls');
  if (kind === 'video') {
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (!cam.granted) throw new Error('Allow camera access to make video calls');
  }
}

export function CallProvider({ children }) {
  const { socket, toast } = useSession();
  const [call, setCall] = useState(null); // { id, kind, peer:{email,name,photo}, direction, state, startedAt }
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const callRef = useRef(null);
  const webRef = useRef(null);
  const ready = useRef(false);
  const queue = useRef([]);
  callRef.current = call;

  /** Run JS in the call page, or queue it until the page has its peer connection. */
  const run = (js) => {
    if (ready.current && webRef.current) webRef.current.injectJavaScript(js + ';true;');
    else queue.current.push(js);
  };

  const cleanup = useCallback(() => {
    Vibration.cancel();
    webRef.current?.injectJavaScript('window.hangup&&window.hangup();true;');
    ready.current = false;
    queue.current = [];
    setMuted(false);
    setCameraOff(false);
    setCall(null);
  }, []);

  const startCall = useCallback(
    async (peer, kind) => {
      if (!socket) return;
      if (callRef.current) return toast('You are already on a call');
      try {
        await askPermissions(kind);
        const r = await new Promise((res) => socket.emit('call:invite', { to: peer.email, kind }, res));
        if (!r?.ok) return toast(r?.error || 'Could not start the call', 'error');
        setCall({ id: r.callId, kind, peer, direction: 'out', state: 'outgoing' });
      } catch (err) {
        toast(err.message, 'error');
      }
    },
    [socket, toast]
  );

  const accept = useCallback(async () => {
    const c = callRef.current;
    if (!c) return;
    Vibration.cancel();
    try {
      await askPermissions(c.kind);
      setCall({ ...c, state: 'connecting' });
      const r = await new Promise((res) => socket.emit('call:accept', { callId: c.id }, res));
      if (!r?.ok) {
        toast(r?.error || 'Call ended');
        cleanup();
      }
    } catch (err) {
      toast(err.message, 'error');
      socket.emit('call:reject', { callId: c.id });
      cleanup();
    }
  }, [socket, cleanup, toast]);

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
    run(`window.mute(${!muted})`);
    setMuted(!muted);
  };
  const toggleCamera = () => {
    run(`window.camera(${!cameraOff})`);
    setCameraOff(!cameraOff);
  };
  const flip = () => run('window.flip()');

  // Messages from the call page
  const onWebMessage = (e) => {
    let m;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    const c = callRef.current;
    if (!c) return;
    if (m.type === 'loaded') webRef.current?.injectJavaScript(`window.init(${JSON.stringify({ kind: c.kind, ice: ICE })});true;`);
    else if (m.type === 'ready') {
      ready.current = true;
      queue.current.splice(0).forEach((js) => webRef.current?.injectJavaScript(js + ';true;'));
    } else if (m.type === 'signal') socket?.emit('call:signal', { callId: c.id, data: m.data });
    else if (m.type === 'state') {
      if (m.state === 'connected') setCall((x) => (x ? { ...x, state: 'active', startedAt: x.startedAt || Date.now() } : x));
      if (m.state === 'failed') {
        toast('Call connection failed', 'error');
        hangUp();
      }
    } else if (m.type === 'error') {
      toast(/NotAllowed/i.test(m.message) ? 'Microphone/camera permission was denied' : 'Could not access microphone/camera', 'error');
      hangUp();
    }
  };

  useEffect(() => {
    if (!socket) return;
    const onIncoming = ({ callId, kind, from }) => {
      if (callRef.current) return socket.emit('call:reject', { callId }); // busy
      setCall({ id: callId, kind, peer: from, direction: 'in', state: 'incoming' });
      Vibration.vibrate([0, 900, 700], true);
      if (!appInForeground()) showLocal(`Incoming ${kind} call`, `${from.name} is calling you`, { type: 'call', email: from.email });
    };
    const onAccepted = ({ callId }) => {
      const c = callRef.current;
      if (!c || c.id !== callId) return;
      setCall({ ...c, state: 'connecting' });
      run('window.offer()');
    };
    const onSignal = ({ callId, data }) => {
      if (callRef.current?.id !== callId) return;
      run(`window.signal(${JSON.stringify(data)})`);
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
  }, [socket, cleanup, toast]);

  return (
    <CallCtx.Provider value={{ call, startCall }}>
      {children}
      {call && (
        <CallScreen
          call={call}
          webRef={webRef}
          onWebMessage={onWebMessage}
          muted={muted}
          cameraOff={cameraOff}
          actions={{ accept, decline, hangUp, toggleMute, toggleCamera, flip }}
        />
      )}
    </CallCtx.Provider>
  );
}

function CtrlButton({ icon: Icon, label, onPress, bg = 'rgba(255,255,255,0.18)', size = 64 }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Press onPress={onPress} scale={0.9} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={size * 0.42} color={C.white} />
      </Press>
      {!!label && <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' }}>{label}</Text>}
    </View>
  );
}

function CallScreen({ call, webRef, onWebMessage, muted, cameraOff, actions }) {
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(Date.now());
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    const a = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, useNativeDriver: true }));
    a.start();
    return () => {
      clearInterval(t);
      a.stop();
    };
  }, [pulse]);

  const isVideo = call.kind === 'video';
  const live = call.state === 'active';
  const showWeb = call.state !== 'incoming';
  const status = { outgoing: 'Calling…', incoming: `Incoming ${call.kind} call`, connecting: 'Connecting…', active: clock(Math.floor((now - (call.startedAt || now)) / 1000)) }[call.state];
  const photo = call.peer.photo || call.peer.photos?.[0]?.url;

  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={call.state === 'incoming' ? actions.decline : actions.hangUp}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {showWeb && (
          <WebView
            ref={webRef}
            source={{ html: RTC_HTML, baseUrl: 'https://kindred.call' }}
            originWhitelist={['*']}
            onMessage={onWebMessage}
            javaScriptEnabled
            mediaPlaybackRequiresUserAction={false}
            allowsInlineMediaPlayback
            mediaCapturePermissionGrantType="grant"
            androidLayerType={Platform.OS === 'android' ? 'hardware' : undefined}
            style={StyleSheet.absoluteFill}
            containerStyle={StyleSheet.absoluteFill}
          />
        )}
        {/* Voice call, or video before it connects: blurred photo background */}
        {(!isVideo || !live) && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {photo && <Image source={{ uri: mediaUrl(photo) }} style={StyleSheet.absoluteFill} blurRadius={40} contentFit="cover" />}
            <LinearGradient colors={['rgba(20,10,30,0.55)', 'rgba(10,5,15,0.92)']} style={StyleSheet.absoluteFill} />
          </View>
        )}
        <View style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 36, justifyContent: 'space-between' }]} pointerEvents="box-none">
          {isVideo && live ? (
            <LinearGradient colors={['rgba(0,0,0,0.6)', 'transparent']} style={{ marginTop: -insets.top - 24, paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 30 }}>
              <Text style={styles.nameSmall}>{call.peer.name}</Text>
              <Text style={styles.status}>{status}</Text>
            </LinearGradient>
          ) : (
            <View style={{ alignItems: 'center', gap: 14, marginTop: 40 }}>
              <View style={{ width: 150, height: 150, alignItems: 'center', justifyContent: 'center' }}>
                {!live && (
                  <Animated.View
                    style={[
                      StyleSheet.absoluteFill,
                      { borderRadius: 75, backgroundColor: C.primary, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.5] }) }] },
                    ]}
                  />
                )}
                <Avatar uri={photo} name={call.peer.name} size={130} />
              </View>
              <Text style={styles.name}>{call.peer.name}</Text>
              <Text style={styles.status}>{status}</Text>
            </View>
          )}

          {call.state === 'incoming' ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 30 }}>
              <CtrlButton icon={PhoneOff} label="Decline" bg={C.danger} size={72} onPress={actions.decline} />
              <CtrlButton icon={isVideo ? Video : Phone} label="Accept" bg={C.success} size={72} onPress={actions.accept} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 22, flexWrap: 'wrap', paddingHorizontal: 20 }}>
              <CtrlButton icon={muted ? MicOff : Mic} label={muted ? 'Unmute' : 'Mute'} bg={muted ? C.white + '55' : undefined} onPress={actions.toggleMute} />
              {isVideo && <CtrlButton icon={cameraOff ? VideoOff : Video} label="Camera" bg={cameraOff ? C.white + '55' : undefined} onPress={actions.toggleCamera} />}
              {isVideo && <CtrlButton icon={SwitchCamera} label="Flip" onPress={actions.flip} />}
              <CtrlButton icon={PhoneOff} label="End" bg={C.danger} onPress={actions.hangUp} />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  name: { color: C.white, fontSize: 30, fontWeight: '800' },
  nameSmall: { color: C.white, fontSize: 20, fontWeight: '800' },
  status: { color: 'rgba(255,255,255,0.8)', fontSize: 16, fontWeight: '500' },
});
