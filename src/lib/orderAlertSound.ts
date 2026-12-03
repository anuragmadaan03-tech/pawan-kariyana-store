let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockOrderAlertAudio(): void {
  try {
    getAudioContext();
  } catch {
    // Non-blocking
  }
}

function playBellHarmonic(ctx: AudioContext, startTime: number, baseFreq: number, duration: number, gainLevel = 0.14) {
  const partials = [1, 2.0, 2.98, 4.1];
  const weights = [1, 0.45, 0.22, 0.12];

  partials.forEach((mult, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq * mult, startTime);

    const g = gainLevel * weights[idx];
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(g, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration / (1 + idx * 0.35));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  });
}

function playMelodyNote(ctx: AudioContext, startTime: number, freq: number, duration: number, gainLevel = 0.15) {
  const oscMain = ctx.createOscillator();
  const oscOctave = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  oscMain.type = 'triangle';
  oscMain.frequency.setValueAtTime(freq, startTime);

  oscOctave.type = 'sine';
  oscOctave.frequency.setValueAtTime(freq * 2, startTime);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1900, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(gainLevel, startTime + 0.035);
  gain.gain.setValueAtTime(gainLevel * 0.85, startTime + Math.max(0.04, duration * 0.6));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  oscMain.connect(filter);
  oscOctave.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  oscMain.start(startTime);
  oscOctave.start(startTime);
  oscMain.stop(startTime + duration + 0.04);
  oscOctave.stop(startTime + duration + 0.04);
}

/**
 * Plays a devotional temple bell + Bhupali raga "Jai Shree Ram" melody
 * and speaks "Jai Shree Ram, naya order aaya hai" via Web Speech API when available.
 */
export function playJaiShreeRamTune(options?: {
  speak?: boolean;
  orderNumber?: string;
  customerName?: string;
}): void {
  try {
    const ctx = getAudioContext();
    if (ctx) {
      const now = ctx.currentTime + 0.03;

      // Opening Temple Bell Chime
      playBellHarmonic(ctx, now, 523.25, 1.3, 0.14); // C5 resonant temple bell

      // Bhupali Raga devotional "Jai Shree Ram" melody phrase (twice)
      // Notes: Sa(C5)=523.25, Re(D5)=587.33, Ga(E5)=659.25, Pa(G4)=392.00, Dha(A4)=440.00
      const phrase1: Array<[number, number, number]> = [
        [0.18, 392.0, 0.24],  // Jai
        [0.44, 440.0, 0.24],  // Shree
        [0.7, 523.25, 0.5],   // Raaam
        [1.26, 587.33, 0.24], // Jai
        [1.52, 659.25, 0.28], // Shree
        [1.82, 587.33, 0.24], // Raa-
        [2.08, 523.25, 0.62], // -aam
      ];

      const phrase2: Array<[number, number, number]> = [
        [2.82, 523.25, 0.24], // Jai
        [3.08, 587.33, 0.24], // Shree
        [3.34, 659.25, 0.45], // Raaam
        [3.84, 587.33, 0.24], // Jai
        [4.1, 440.0, 0.24],   // Shree
        [4.36, 523.25, 0.78], // Raaam
      ];

      for (const [offset, freq, dur] of [...phrase1, ...phrase2]) {
        playMelodyNote(ctx, now + offset, freq, dur, 0.14);
      }

      // Closing gentle bell chime
      playBellHarmonic(ctx, now + 4.36, 523.25, 1.4, 0.11);
    }

    if (options?.speak !== false && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const voices = window.speechSynthesis.getVoices();
        const hindiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
        const indianVoice = voices.find((v) => v.lang.toLowerCase() === 'en-in');

        const text = hindiVoice
          ? options?.orderNumber
            ? `जय श्री राम! नया ऑर्डर ${options.orderNumber} आया है`
            : 'जय श्री राम! नया ऑर्डर आया है'
          : options?.orderNumber
            ? `Jai Shree Ram! New order ${options.orderNumber} received.`
            : 'Jai Shree Ram! Naya order aaya hai.';

        const utter = new SpeechSynthesisUtterance(text);
        if (hindiVoice) {
          utter.voice = hindiVoice;
          utter.lang = 'hi-IN';
        } else if (indianVoice) {
          utter.voice = indianVoice;
          utter.lang = 'en-IN';
        } else {
          utter.lang = 'en-IN';
        }
        utter.rate = 0.94;
        utter.pitch = 1.05;
        utter.volume = 1;

        setTimeout(() => {
          try {
            window.speechSynthesis.speak(utter);
          } catch {
            // Non-blocking
          }
        }, 250);
      } catch {
        // Non-blocking
      }
    }
  } catch {
    // Non-blocking
  }
}

export function stopOrderAlertAudio(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
