import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { getApiMode } from '../../services/api';

const MAX_RECORDING_MS = 120_000;

export function VoiceMessagePlayer({ src }) {
  if (!src) return null;
  return (
    <audio
      controls
      preload="none"
      src={src}
      className="mt-2 h-9 max-w-full"
      aria-label="رسالة صوتية"
    />
  );
}

export function VoiceMessageRecorder({ onSend, disabled = false }) {
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timeoutRef = useRef(null);

  useEffect(() => () => {
    clearTimeout(timeoutRef.current);
    const recorder = recorderRef.current;
    if (recorder?.state === 'recording') {
      recorder.onstop = null;
      recorder.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  if (getApiMode() !== 'live') return null;

  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('تسجيل الصوت غير مدعوم في هذا المتصفح.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const supportedType = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(
        stream,
        supportedType ? { mimeType: supportedType } : undefined
      );
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        clearTimeout(timeoutRef.current);
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (!blob.size) {
          setError('لم يتم تسجيل صوت. حاول مرة أخرى.');
          return;
        }

        setSending(true);
        try {
          await onSend(blob);
        } catch (sendError) {
          setError(sendError?.message || 'تعذر إرسال الرسالة الصوتية.');
        } finally {
          setSending(false);
        }
      };
      recorder.start();
      setRecording(true);
      timeoutRef.current = setTimeout(() => recorder.stop(), MAX_RECORDING_MS);
    } catch (recordError) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError(
        recordError?.name === 'NotAllowedError'
          ? 'يرجى السماح باستخدام الميكروفون لإرسال رسالة صوتية.'
          : 'تعذر بدء تسجيل الصوت.'
      );
    }
  };

  const stopRecording = () => {
    clearTimeout(timeoutRef.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  return (
    <div className="relative flex shrink-0 flex-col items-center gap-1">
      <button
        type="button"
        disabled={disabled || sending}
        onClick={recording ? stopRecording : startRecording}
        title={recording ? 'إيقاف التسجيل وإرساله' : 'تسجيل رسالة صوتية'}
        aria-label={recording ? 'إيقاف التسجيل وإرساله' : 'تسجيل رسالة صوتية'}
        className={`flex h-10 w-10 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-50 ${
          recording
            ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700'
            : 'border-emerald-900/15 bg-[#F8F9FA] text-[#2D6A4F] hover:bg-[#D8F3DC]'
        }`}
      >
        {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
      </button>
      {error && (
        <span className="absolute mt-12 max-w-56 rounded bg-rose-50 px-2 py-1 text-[10px] text-rose-700 shadow">
          {error}
        </span>
      )}
    </div>
  );
}
