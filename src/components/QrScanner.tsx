import jsQR from 'jsqr';
import { CameraOff, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { sfx, vibrate } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';
import { Btn } from './ui';

/**
 * Full-screen camera QR scanner. Calls `onResult` with the first decoded text that
 * `accept` returns a value for (e.g. a valid room code). Uses the back camera.
 */
export function QrScanner<T>({
  accept,
  onResult,
  onClose,
}: {
  accept: (text: string) => T | null;
  onResult: (value: T) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const vibration = useStore((s) => s.settings.vibration);
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'starting' | 'scanning' | 'error' | 'invalid'>('starting');

  useEffect(() => {
    // Per-run flag: React may run this effect twice in development, and a camera stream that
    // arrives after cleanup must be stopped rather than attached.
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tick = () => {
      const v = video.current;
      if (cancelled) return;
      if (v && ctx && v.readyState >= 2 && v.videoWidth) {
        // Scan a centred square at modest resolution: fast and accurate enough.
        const side = Math.min(v.videoWidth, v.videoHeight);
        const size = Math.min(side, 640);
        canvas.width = size;
        canvas.height = size;
        ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, size, size);
        const img = ctx.getImageData(0, 0, size, size);
        const hit = jsQR(img.data, size, size, { inversionAttempts: 'dontInvert' });
        if (hit?.data) {
          const value = accept(hit.data);
          if (value !== null) {
            cancelled = true;
            stream?.getTracks().forEach((tr) => tr.stop());
            sfx.correct();
            vibrate(60, vibration);
            onResult(value);
            return;
          }
          setState('invalid');
        }
      }
      timer = window.setTimeout(tick, 180);
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled || !video.current) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
        if (cancelled) return;
        setState('scanning');
        tick();
      } catch {
        if (!cancelled) setState('error');
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label={t('scanQr')}>
      <div className="safe-top flex items-center justify-between px-4 pb-2">
        <h2 className="font-display text-xl font-bold">{t('scanQr')}</h2>
        <button aria-label={t('close')} onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/10">
          <X size={26} />
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
        {state !== 'error' && (
          <div className="relative aspect-square w-[70vw] max-w-[320px] rounded-3xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        )}
        {state === 'starting' && <Loader2 className="absolute animate-spin" size={40} />}
        {state === 'error' && (
          <div className="relative mx-6 text-center">
            <CameraOff size={56} className="mx-auto opacity-80" />
            <p className="mt-3 text-lg">{t('cameraError')}</p>
          </div>
        )}
      </div>
      <div className="safe-bottom px-6 pt-4 text-center">
        <p className="mb-3 text-white/85">{state === 'invalid' ? t('qrNotRoom') : t('scanHint')}</p>
        <Btn variant="outline" className="w-full !border-white/70 !bg-transparent !text-white" onClick={onClose}>
          {t('typeCodeInstead')}
        </Btn>
      </div>
    </div>
  );
}
