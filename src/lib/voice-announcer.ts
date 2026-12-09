'use client';

import { playNotificationChime } from './notifications';

const THAI_DIGIT_WORDS: Record<string, string> = {
  '0': 'ศูนย์',
  '1': 'หนึ่ง',
  '2': 'สอง',
  '3': 'สาม',
  '4': 'สี่',
  '5': 'ห้า',
  '6': 'หก',
  '7': 'เจ็ด',
  '8': 'แปด',
  '9': 'เก้า',
};

// Thai consonant reading names so TTS never swallows adjacent consonants (e.g. ฒฒ, กข)
const THAI_LETTER_NAMES: Record<string, string> = {
  ก: 'กอ',
  ข: 'ขอ',
  ฃ: 'ขอ',
  ค: 'คอ',
  ฅ: 'คอ',
  ฆ: 'คอ',
  ง: 'งอ',
  จ: 'จอ',
  ฉ: 'ฉอ',
  ช: 'ชอ',
  ซ: 'ซอ',
  ฌ: 'ชอ',
  ญ: 'ยอ',
  ฎ: 'ดอ',
  ฏ: 'ตอ',
  ฐ: 'ถอ',
  ฑ: 'ทอ',
  ฒ: 'ทอ',
  ณ: 'นอ',
  ด: 'ดอ',
  ต: 'ตอ',
  ถ: 'ถอ',
  ท: 'ทอ',
  ธ: 'ทอ',
  น: 'นอ',
  บ: 'บอ',
  ป: 'ปอ',
  ผ: 'ผอ',
  ฝ: 'ฝอ',
  พ: 'พอ',
  ฟ: 'ฟอ',
  ภ: 'พอ',
  ม: 'มอ',
  ย: 'ยอ',
  ร: 'รอ',
  ล: 'ลอ',
  ว: 'วอ',
  ศ: 'สอ',
  ษ: 'สอ',
  ส: 'สอ',
  ห: 'หอ',
  ฬ: 'ลอ',
  อ: 'ออ',
  ฮ: 'ฮอ',
};

export function isThaiVoiceSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/**
 * Formats a Thai license plate (e.g. "3ฒฒ8743", "กข 1234") so Thai TTS reads
 * each letter and digit clearly one-by-one like a real showroom/airport announcer.
 */
export function formatPlateForThaiSpeech(rawPlate: string): string {
  const cleaned = rawPlate.trim();
  if (!cleaned) return '';

  const tokens: string[] = [];
  for (const ch of cleaned) {
    if (THAI_DIGIT_WORDS[ch]) {
      tokens.push(THAI_DIGIT_WORDS[ch]);
    } else if (THAI_LETTER_NAMES[ch]) {
      tokens.push(THAI_LETTER_NAMES[ch]);
    } else if (/[a-zA-Z]/.test(ch)) {
      tokens.push(ch.toUpperCase());
    }
  }
  return tokens.join(' ');
}

function pickBestThaiVoice(): SpeechSynthesisVoice | null {
  if (!isThaiVoiceSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const thaiVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('th'));
  if (thaiVoices.length === 0) return null;

  const preferredPatterns = [
    /premwadee/i, // Microsoft Online Natural Thai (Edge/Windows - very Siri-like!)
    /kanya/i, // Apple Siri Thai voice (iOS/iPadOS/macOS)
    /narisa/i, // Apple Thai voice
    /google.*ไทย|google.*thai/i, // Chrome neural Thai voice
    /achara|niwat/i, // Microsoft Thai voices
    /online|natural|neural|premium/i,
  ];

  for (const pattern of preferredPatterns) {
    const match = thaiVoices.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  return thaiVoices[0];
}

export function speakThaiAnnouncement(text: string, options?: { withChime?: boolean }): boolean {
  if (!isThaiVoiceSupported()) return false;

  const cleanText = text.trim();
  if (!cleanText) return false;

  const speakNow = () => {
    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = 'th-TH';
      utter.rate = 0.93;
      utter.pitch = 1.02;
      utter.volume = 1;

      const voice = pickBestThaiVoice();
      if (voice) {
        utter.voice = voice;
      }

      synth.speak(utter);
    } catch {
      // Ignore speech errors if browser blocks autoplay before first click
    }
  };

  if (options?.withChime !== false) {
    playNotificationChime('alert');
    setTimeout(speakNow, 580);
  } else {
    speakNow();
  }

  return true;
}

export function announceCarReadyThai(params: {
  licensePlate?: string;
  bookingCode: string;
  carModel?: string;
  bayNumber?: number | null;
}): void {
  const plateSpeech = formatPlateForThaiSpeech(params.licensePlate ?? '');
  const codeSpeech = formatPlateForThaiSpeech(params.bookingCode);
  const identifier = plateSpeech
    ? `ทะเบียน ${plateSpeech}`
    : `รหัสคิว ${codeSpeech}`;
  const modelPart = params.carModel?.trim() ? ` ${params.carModel.trim()}` : '';

  const message = `ขอเชิญเจ้าของรถ ${identifier}${modelPart} ค่ะ รถของท่านล้างเสร็จเรียบร้อยแล้ว เชิญรับรถที่หน้าร้านได้เลยค่ะ ขอบคุณค่ะ`;
  speakThaiAnnouncement(message, { withChime: true });
}

export function announceVoiceTest(shopName: string): void {
  const message = `เปิดระบบเสียงประกาศเรียกคิว ${shopName} เรียบร้อยแล้วค่ะ`;
  speakThaiAnnouncement(message, { withChime: true });
}
