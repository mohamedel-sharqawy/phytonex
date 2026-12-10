/**
 * خدمة القراءة الصوتية التلقائية للتشخيص والتوصيات باللغة العربية
 * Uses the browser's Web Speech API (window.speechSynthesis)
 */

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeech() {
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakDiagnosisAndRecommendations(prediction, { onStart, onEnd } = {}) {
  if (!isSpeechSupported() || !prediction) return false;

  window.speechSynthesis.cancel();

  const crop = prediction.crop_name_ar || '';
  const diagnosis = prediction.class_name_ar || '';
  const confidence = prediction.confidence ? `بنسبة ثقة ${prediction.confidence} في المائة.` : '';
  const summary = prediction.summary_ar ? `${prediction.summary_ar}.` : '';
  const recs = Array.isArray(prediction.recommendations_ar) && prediction.recommendations_ar.length > 0
    ? `التوصيات الزراعية: ${prediction.recommendations_ar.join('، ثم ')}`
    : '';

  const fullScript = `نتيجة فحص محصول ${crop}: ${diagnosis}. ${confidence} ${summary} ${recs}`.trim();

  const utterance = new SpeechSynthesisUtterance(fullScript);
  utterance.lang = 'ar-EG';
  utterance.rate = 0.96;
  utterance.pitch = 1.0;

  // اختيار صوت عربي متاح إن وجد
  const voices = window.speechSynthesis.getVoices();
  const arabicVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('ar'));
  if (arabicVoice) {
    utterance.voice = arabicVoice;
  }

  utterance.onstart = () => {
    if (onStart) onStart();
  };
  utterance.onend = () => {
    if (onEnd) onEnd();
  };
  utterance.onerror = () => {
    if (onEnd) onEnd();
  };

  window.speechSynthesis.speak(utterance);
  return true;
}
