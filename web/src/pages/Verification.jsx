import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Camera, Clock, Loader2, RefreshCw, Upload, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/PageHeader';
import { api, uploadImage } from '@/lib/api';
import { useSession } from '@/lib/session';

const POSES = ['✌️ Peace sign next to your face', '👍 Thumbs up', '🖐️ Open hand next to your cheek', '☝️ Point at your chin'];

export default function Verification() {
  const { profile, setProfile, socket, refreshProfile } = useSession();
  const [pose] = useState(() => POSES[Math.floor(Math.random() * POSES.length)]);
  const [stream, setStream] = useState(null);
  const [shot, setShot] = useState(null); // Blob
  const [busy, setBusy] = useState(false);
  const video = useRef(null);
  const file = useRef(null);
  const status = profile.verification?.status || 'none';

  useEffect(() => {
    if (!socket) return;
    const h = () => refreshProfile();
    socket.on('profile:refresh', h);
    return () => socket.off('profile:refresh', h);
  }, [socket, refreshProfile]);
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream;
  }, [stream]);

  const openCamera = async () => {
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }));
      setShot(null);
    } catch {
      toast.error('Camera not available — upload a selfie instead');
    }
  };
  const capture = () => {
    const v = video.current;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0);
    c.toBlob((b) => setShot(b), 'image/jpeg', 0.9);
    stream.getTracks().forEach((t) => t.stop());
    setStream(null);
  };
  const submit = async () => {
    setBusy(true);
    try {
      const up = await uploadImage(new File([shot], 'selfie.jpg', { type: shot.type || 'image/jpeg' }));
      const r = await api('/me/verification', { method: 'POST', body: { selfie: up } });
      setProfile(r.profile);
      setShot(null);
      toast.success('Selfie submitted', { description: 'Our team usually reviews within a few hours.' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pb-10">
      <PageHeader back title="Photo verification" />
      <div className="mx-auto max-w-md space-y-5 p-4">
        {status === 'approved' ? (
          <div className="flex flex-col items-center py-12 text-center">
            <BadgeCheck className="h-24 w-24 fill-sky-500 text-white" />
            <h2 className="mt-4 text-2xl font-extrabold">You're verified!</h2>
            <p className="mt-1 text-muted-foreground">Your profile shows the blue badge, so people know you're really you.</p>
          </div>
        ) : status === 'pending' ? (
          <div className="flex flex-col items-center py-12 text-center">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-amber-50">
              <Clock className="h-12 w-12 text-amber-500" />
            </div>
            <h2 className="mt-4 text-2xl font-extrabold">In review</h2>
            <p className="mt-1 text-muted-foreground">We're comparing your selfie with your profile photos. You'll get a notification when it's done.</p>
          </div>
        ) : (
          <>
            {status === 'rejected' && (
              <div className="flex gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
                <XCircle className="h-5 w-5 shrink-0" />
                <div>
                  <b>Your last selfie wasn't approved.</b> {profile.verification?.note || 'Make sure your face is clearly visible and matches your photos.'}
                </div>
              </div>
            )}
            <div className="rounded-3xl bg-brand-soft p-5 text-center">
              <BadgeCheck className="mx-auto h-12 w-12 fill-sky-500 text-white" />
              <h2 className="mt-2 text-xl font-extrabold">Get the blue badge</h2>
              <p className="mt-1 text-sm text-muted-foreground">Take a selfie copying this pose. Only our safety team sees it.</p>
              <div className="mt-4 rounded-2xl bg-background p-4 text-lg font-bold">{pose}</div>
            </div>
            <div className="relative aspect-[3/4] overflow-hidden rounded-3xl bg-secondary">
              {stream ? (
                <video ref={video} autoPlay playsInline muted className="h-full w-full scale-x-[-1] object-cover" />
              ) : shot ? (
                <img src={URL.createObjectURL(shot)} alt="Your selfie" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
                  <Camera className="h-12 w-12" />
                  <span className="text-sm">Your selfie will appear here</span>
                </div>
              )}
              {stream && <div className="pointer-events-none absolute inset-[12%] rounded-[50%] border-4 border-dashed border-white/70" />}
            </div>
            {stream ? (
              <Button variant="brand" size="lg" className="w-full" onClick={capture}>
                <Camera /> Take selfie
              </Button>
            ) : shot ? (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="lg" onClick={openCamera}>
                  <RefreshCw /> Retake
                </Button>
                <Button variant="brand" size="lg" onClick={submit} disabled={busy}>
                  {busy && <Loader2 className="animate-spin" />} Submit
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="brand" size="lg" onClick={openCamera}>
                  <Camera /> Open camera
                </Button>
                <Button variant="outline" size="lg" onClick={() => file.current?.click()}>
                  <Upload /> Upload
                </Button>
              </div>
            )}
            <input ref={file} type="file" accept="image/*" capture="user" hidden onChange={(e) => (setShot(e.target.files[0] || null), (e.target.value = ''))} />
          </>
        )}
      </div>
    </div>
  );
}
