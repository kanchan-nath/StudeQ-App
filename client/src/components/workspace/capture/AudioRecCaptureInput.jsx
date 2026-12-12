import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Upload, Trash2, AlertCircle, FileAudio } from 'lucide-react';

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.webm', '.ogg', '.flac'];

const formatTimer = (sec = 0) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const formatSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export default function AudioRecCaptureInput({
  file = null,
  onFileSelect,
  disabled = false,
  compact = false,
}) {
  const [mode, setMode] = useState('record'); // 'record' | 'upload'
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const validateAndSelect = (candidate) => {
    if (!candidate) return;
    setError('');
    if (candidate.size === 0) {
      setError('Audio file is empty (0 bytes).');
      return;
    }
    if (candidate.size > MAX_AUDIO_BYTES) {
      setError('Audio file exceeds the 25 MB limit.');
      return;
    }
    const lowerName = String(candidate.name || '').toLowerCase();
    const isAudioMime = String(candidate.type || '').startsWith('audio/');
    const hasValidExt = ALLOWED_AUDIO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!isAudioMime && !hasValidExt) {
      setError('Unsupported audio format. Upload MP3, WAV, M4A, WebM, OGG, or FLAC.');
      return;
    }
    onFileSelect?.(candidate);
  };

  const startRecording = async () => {
    if (disabled || isRecording) return;
    setError('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser. Switch to Upload Audio.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('MediaRecorder API is unavailable in this browser. Switch to Upload Audio.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const supportedMime = preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        if (timerRef.current) clearInterval(timerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setIsRecording(false);

        const mime = recorder.mimeType || supportedMime || 'audio/webm';
        const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size === 0) {
          setError('Recording was empty. Please speak into your microphone and try again.');
          return;
        }
        const recordedFile = new File([blob], `lecture-recording-${Date.now()}.${ext}`, { type: mime });
        validateAndSelect(recordedFile);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setElapsedSec(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    } catch (err) {
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow mic access or switch to Upload Audio.'
          : 'Could not start microphone recording. Check your audio input device.'
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const clearAudio = () => {
    setError('');
    onFileSelect?.(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-xl border border-[#e9e4d9] bg-[#f3efe6] p-1">
        <button
          type="button"
          disabled={disabled || isRecording}
          onClick={() => {
            setMode('record');
            setError('');
          }}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            mode === 'record'
              ? 'bg-[#ffffff] text-[#5b21b6] shadow-xs border border-[#d9ccf8]'
              : 'text-[#686274] hover:text-[#1c1926]'
          }`}
        >
          <Mic className="h-3.5 w-3.5" />
          Record Mic
        </button>
        <button
          type="button"
          disabled={disabled || isRecording}
          onClick={() => {
            setMode('upload');
            setError('');
          }}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            mode === 'upload'
              ? 'bg-[#ffffff] text-[#5b21b6] shadow-xs border border-[#d9ccf8]'
              : 'text-[#686274] hover:text-[#1c1926]'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          Upload Audio
        </button>
      </div>

      {!file && mode === 'record' && (
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border border-dashed ${
            isRecording ? 'border-[#7c3aed] bg-[#efe9fd]/60' : 'border-[#d9ccf8] bg-[#fbfaf6]'
          } ${compact ? 'px-4 py-5' : 'px-6 py-7'} text-center transition-colors`}
        >
          <button
            type="button"
            disabled={disabled}
            onClick={isRecording ? stopRecording : startRecording}
            className={`flex h-12 w-12 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95 ${
              isRecording ? 'bg-[#b91c1c] hover:bg-[#991b1b]' : 'bg-[#7c3aed] hover:bg-[#6d28d9]'
            }`}
            aria-label={isRecording ? 'Stop recording' : 'Start microphone recording'}
          >
            {isRecording ? <Square className="h-5 w-5 fill-current" /> : <Mic className="h-5 w-5" />}
          </button>

          <p className="mt-3 text-sm font-medium text-[#1c1926]">
            {isRecording ? 'Recording lecture audio...' : 'Click to record lecture or voice notes'}
          </p>
          <p className="mt-1 font-mono text-xs text-[#686274]">
            {isRecording
              ? `Elapsed ${formatTimer(elapsedSec)} · Click square to finish`
              : 'Transcribed with Groq Whisper · Up to 25 MB'}
          </p>
        </div>
      )}

      {!file && mode === 'upload' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!disabled && e.dataTransfer?.files?.[0]) {
              validateAndSelect(e.dataTransfer.files[0]);
            }
          }}
          onClick={() => !disabled && fileInputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border border-dashed ${
            isDragging ? 'border-[#7c3aed] bg-[#efe9fd]/60' : 'border-[#d9ccf8] bg-[#fbfaf6] hover:bg-[#efe9fd]/30'
          } ${compact ? 'px-4 py-5' : 'px-6 py-7'} text-center transition-colors`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac"
            disabled={disabled}
            onChange={(e) => validateAndSelect(e.target.files?.[0])}
            className="hidden"
          />
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#efe9fd] text-[#7c3aed]">
            <Upload className="h-5 w-5" />
          </div>
          <p className="mt-2.5 text-sm font-medium text-[#1c1926]">
            Drop your audio recording here or click to browse
          </p>
          <p className="mt-1 font-mono text-xs text-[#686274]">
            MP3, WAV, M4A, WebM, OGG, FLAC · up to 25 MB
          </p>
        </div>
      )}

      {file && (
        <div className="rounded-xl border border-[#d9ccf8] bg-[#efe9fd]/45 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7c3aed] text-white">
                <FileAudio className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#1c1926]">{file.name}</p>
                <p className="font-mono text-[11px] text-[#686274]">
                  {formatSize(file.size)} · Ready for Whisper transcription
                </p>
              </div>
            </div>
            {!disabled && (
              <button
                type="button"
                onClick={clearAudio}
                aria-label="Remove audio"
                className="rounded-lg p-1.5 text-[#686274] hover:bg-[#ffffff] hover:text-[#b91c1c] transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
          {previewUrl && (
            <audio controls src={previewUrl} className="w-full h-9" />
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[#b91c1c]/20 bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
