import { useCallback, useEffect, useRef, useState } from "react";

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
};

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Browser speech-to-text for the chat composer. Reports interim text while the
 * user is speaking and calls onFinal with each completed phrase.
 */
export function useVoiceInput(options: { lang?: string; onFinal: (text: string) => void }) {
  const { lang = "en-US", onFinal } = options;
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;

  useEffect(() => {
    setSupported(!!getRecognitionCtor());
    return () => recognitionRef.current?.abort();
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
    setInterim("");
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return { ok: false as const, error: "Voice input is not supported in this browser." };

    try {
      recognitionRef.current?.abort();
      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event: any) => {
        let pending = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) {
            const trimmed = text.trim();
            if (trimmed) finalRef.current(trimmed);
          } else {
            pending += text;
          }
        }
        setInterim(pending);
      };

      recognition.onerror = (event: any) => {
        setListening(false);
        setInterim("");
        if (event?.error && event.error !== "aborted" && event.error !== "no-speech") {
          console.warn("voice input error", event.error);
        }
      };

      recognition.onend = () => {
        setListening(false);
        setInterim("");
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
      return { ok: true as const };
    } catch (error) {
      console.warn("voice input failed to start", error);
      setListening(false);
      return { ok: false as const, error: "Could not start the microphone. Check browser permissions." };
    }
  }, [lang]);

  return { supported, listening, interim, start, stop };
}
