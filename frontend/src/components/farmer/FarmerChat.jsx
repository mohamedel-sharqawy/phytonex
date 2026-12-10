import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Paperclip,
  ShieldCheck,
  MapPin,
  Clock,
  Sparkles,
  CheckCircle2,
  X,
  MessageSquareText,
  Award,
} from 'lucide-react';
import {
  getContacts,
  getMessages,
  sendMessage,
  getConversationId,
  getActivePersonaForRole,
  getRecentScans,
  subscribeStore,
} from '../../services/api';
import { formatArabicDateTime, inferArabicRegion } from '../../utils/imageValidation';
import { VoiceMessagePlayer, VoiceMessageRecorder } from '../chat/VoiceMessage';

export default function FarmerChat({ pendingScan, onClearPendingScan }) {
  const farmerPersona = getActivePersonaForRole('farmer');
  const [engineers, setEngineers] = useState([]);
  const [selectedEngineer, setSelectedEngineer] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState('');
  const [attachedScan, setAttachedScan] = useState(pendingScan || null);
  const [showScanPicker, setShowScanPicker] = useState(false);
  const [recentScans, setRecentScans] = useState([]);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const bottomRef = useRef(null);

  useEffect(() => {
    if (pendingScan) {
      setAttachedScan(pendingScan);
      if (!draftText) {
        setDraftText(
          `مرحباً، أود استشارتكم بخصوص نتيجة فحص (${pendingScan.crop_name_ar}): ${pendingScan.class_name_ar} بنسبة ثقة ${pendingScan.confidence}%.`
        );
      }
    }
  }, [pendingScan]);

  const loadContactsAndScans = async () => {
    // يلتزم endpoint بعرض المهندسين الزراعيين فقط للمزارع
    const list = await getContacts('farmer');
    setEngineers(list);
    setRecentScans(getRecentScans());
    if (!selectedEngineer && list.length > 0) {
      setSelectedEngineer(list[0]);
    }
  };

  useEffect(() => {
    loadContactsAndScans();
    const unsub = subscribeStore(() => {
      setRecentScans(getRecentScans());
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!selectedEngineer) return;
    const convId = getConversationId('farmer', farmerPersona.id, 'engineer', selectedEngineer.id);
    const loadMsgs = async () => {
      const list = await getMessages(convId, 'farmer');
      setMessages(list);
    };
    loadMsgs();

    const unsub = subscribeStore(() => {
      loadMsgs();
    });
    return unsub;
  }, [selectedEngineer]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!selectedEngineer || (!draftText.trim() && !attachedScan)) return;

    setSending(true);
    setErrorMsg('');
    try {
      const convId = getConversationId('farmer', farmerPersona.id, 'engineer', selectedEngineer.id);
      await sendMessage({
        conversationId: convId,
        senderId: farmerPersona.id,
        senderRole: 'farmer',
        senderName: farmerPersona.name,
        recipientId: selectedEngineer.id,
        recipientRole: 'engineer',
        text: draftText.trim() || 'مرفق نتيجة فحص ورقة النبات للمراجعة.',
        scanAttachment: attachedScan || null,
      });

      setDraftText('');
      setAttachedScan(null);
      if (onClearPendingScan) onClearPendingScan();
      const updated = await getMessages(convId, 'farmer');
      setMessages(updated);
    } catch (err) {
      setErrorMsg(err?.message || 'تعذر إرسال الرسالة.');
    } finally {
      setSending(false);
    }
  };

  const handleVoiceSend = async (audioBlob) => {
    if (!selectedEngineer) return;
    setSending(true);
    setErrorMsg('');
    try {
      const convId = getConversationId('farmer', farmerPersona.id, 'engineer', selectedEngineer.id);
      await sendMessage({
        conversationId: convId,
        senderId: farmerPersona.id,
        senderRole: 'farmer',
        senderName: farmerPersona.name,
        recipientId: selectedEngineer.id,
        recipientRole: 'engineer',
        audioBlob,
      });
      setMessages(await getMessages(convId, 'farmer'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Strict Permission Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-900/10 bg-[#D8F3DC]/45 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#1B4332]">
          <ShieldCheck className="h-4 w-4 text-[#2D6A4F]" />
          <span>
            المحادثات المباشرة متاحة حصرياً مع المهندسين الزراعيين المعتمدين لحماية خصوصيتك.
          </span>
        </div>
        <span className="rounded-full bg-white px-3 py-1 font-bold text-[#2D6A4F]">
          {engineers.length} مهندسين متاحين للاستشارة
        </span>
      </div>

      {/* Split Chat Layout */}
      <div className="grid min-h-[580px] grid-cols-1 overflow-hidden rounded-2xl border border-emerald-950/10 bg-white shadow-xs lg:grid-cols-12">
        {/* Engineers Contact List */}
        <aside className="border-b border-slate-100 bg-[#F8F9FA] lg:col-span-4 lg:border-b-0 lg:border-l">
          <div className="border-b border-slate-200/70 px-4 py-3.5">
            <h3 className="text-sm font-extrabold text-[#1B4332]">المهندسون الزراعيون</h3>
            <p className="text-[11px] text-slate-500">اختر مهندساً لبدء الاستشارة الحقلية</p>
          </div>

          <div className="divide-y divide-slate-100">
            {engineers.map((eng) => {
              const active = selectedEngineer?.id === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => setSelectedEngineer(eng)}
                  className={`flex w-full items-start gap-3 p-4 text-right transition ${
                    active ? 'bg-[#D8F3DC]/55' : 'hover:bg-white'
                  }`}
                >
                  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1B4332] text-sm font-extrabold text-[#D8F3DC]">
                    {eng.name.replace('م. ', '').slice(0, 2)}
                    <span
                      className={`absolute -bottom-0.5 -left-0.5 h-3 w-3 rounded-full border-2 border-white ${
                        eng.online ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-extrabold text-[#1B4332]">
                        {eng.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          eng.online
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {eng.online ? 'متصل الآن' : 'غير متصل'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-slate-600">
                      {eng.title}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#EDF1CE] px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                        <Award className="h-3 w-3 text-[#2D6A4F]" />
                        {eng.specialty}
                      </span>
                      <span className="text-[10px] text-slate-500">{eng.region}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Conversation Thread */}
        <div className="flex flex-col lg:col-span-8">
          {selectedEngineer ? (
            <>
              {/* Chat Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <div>
                  <h4 className="text-sm font-extrabold text-[#1B4332]">{selectedEngineer.name}</h4>
                  <p className="text-[11px] text-[#2D6A4F]">
                    {selectedEngineer.title} • خبرة {selectedEngineer.experienceYears} سنوات
                  </p>
                </div>
                <span className="rounded-full bg-[#D8F3DC]/60 px-3 py-1 text-[11px] font-bold text-[#1B4332]">
                  قناة استشارة مباشرة
                </span>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 space-y-4 overflow-y-auto bg-[#F8F9FA]/60 p-4 sm:p-5">
                {messages.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-center text-slate-400">
                    <MessageSquareText className="mb-2 h-10 w-10 text-emerald-900/20" />
                    <p className="text-xs font-bold text-slate-600">
                      لا توجد رسائل سابقة مع {selectedEngineer.name}
                    </p>
                    <p className="mt-1 text-[11px]">
                      ابدأ بإرسال استفسارك أو أرفق نتيجة فحص الورقة من الأسفل.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderRole === 'farmer';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl p-3.5 shadow-2xs sm:max-w-[75%] ${
                            isMine
                              ? 'rounded-tr-xs bg-[#1B4332] text-white'
                              : 'rounded-tl-xs border border-emerald-900/10 bg-white text-[#1B4332]'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-3 text-[10px] opacity-75">
                            <span className="font-bold">{msg.senderName}</span>
                            <span>{formatArabicDateTime(msg.timestamp)}</span>
                          </div>
                          {msg.text && <p className="text-xs leading-relaxed sm:text-sm">{msg.text}</p>}
                          <VoiceMessagePlayer src={msg.audioUrl} />

                          {/* Embedded Scan Attachment Card */}
                          {msg.scanAttachment && (
                            <div
                              className={`mt-3 overflow-hidden rounded-xl border p-3 text-xs ${
                                isMine
                                  ? 'border-white/15 bg-[#2D6A4F] text-white'
                                  : 'border-emerald-900/10 bg-[#F8F9FA] text-[#1B4332]'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                {msg.scanAttachment.imagePreviewUrl && (
                                  <img
                                    src={msg.scanAttachment.imagePreviewUrl}
                                    alt="صورة الورقة المرفقة"
                                    className="h-16 w-16 shrink-0 rounded-lg border border-white/20 object-cover"
                                  />
                                )}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-extrabold">
                                      {msg.scanAttachment.crop_name_ar}
                                    </span>
                                    <span className="font-extrabold">
                                      {msg.scanAttachment.class_name_ar}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] opacity-90">
                                    <span>الثقة: {msg.scanAttachment.confidence}%</span>
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="h-3 w-3" />
                                      {inferArabicRegion(
                                        msg.scanAttachment.latitude,
                                        msg.scanAttachment.longitude
                                      )}
                                    </span>
                                  </div>
                                  <div className="text-[10px] opacity-75" dir="ltr">
                                    hash: {msg.scanAttachment.image_hash}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Pending Scan Attachment Preview */}
              {attachedScan && (
                <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#40916C]/40 bg-[#D8F3DC]/45 p-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    {attachedScan.imagePreviewUrl && (
                      <img
                        src={attachedScan.imagePreviewUrl}
                        alt="مرفق الفحص"
                        className="h-10 w-10 rounded-lg object-cover"
                      />
                    )}
                    <div>
                      <div className="font-extrabold text-[#1B4332]">
                        مرفق فحص: {attachedScan.class_name_ar} ({attachedScan.confidence}%)
                      </div>
                      <div className="text-[11px] text-[#2D6A4F]">
                        {attachedScan.crop_name_ar} •{' '}
                        {inferArabicRegion(attachedScan.latitude, attachedScan.longitude)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachedScan(null);
                      if (onClearPendingScan) onClearPendingScan();
                    }}
                    className="rounded-lg p-1 text-slate-600 hover:bg-white"
                    aria-label="إزالة المرفق"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Recent Scans Picker Drawer */}
              {showScanPicker && (
                <div className="mx-4 mt-2 rounded-xl border border-emerald-900/15 bg-[#F8F9FA] p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#1B4332]">
                    <span>اختر نتيجة فحص حديثة لإرفاقها:</span>
                    <button
                      type="button"
                      onClick={() => setShowScanPicker(false)}
                      className="text-slate-500 hover:text-slate-800"
                    >
                      إغلاق
                    </button>
                  </div>
                  {recentScans.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      لم تقم بأي فحص جديد في هذه الجلسة بعد. قم بفحص ورقة من تبويب "فحص أوراق النبات" لإرفاقها هنا.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {recentScans.map((scan, idx) => (
                        <button
                          key={`${scan.image_hash}_${idx}`}
                          type="button"
                          onClick={() => {
                            setAttachedScan(scan);
                            setShowScanPicker(false);
                          }}
                          className="flex items-center gap-2 rounded-lg border border-emerald-900/10 bg-white p-2 text-right text-xs hover:border-[#2D6A4F]"
                        >
                          <Sparkles className="h-4 w-4 shrink-0 text-[#40916C]" />
                          <div className="min-w-0">
                            <div className="truncate font-bold text-[#1B4332]">
                              {scan.class_name_ar}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {scan.crop_name_ar} • {scan.confidence}%
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="mx-4 mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {errorMsg}
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-slate-100 bg-white p-3 sm:p-4"
              >
                <button
                  type="button"
                  onClick={() => setShowScanPicker((v) => !v)}
                  title="إرفاق نتيجة فحص سابقة"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-900/15 bg-[#F8F9FA] text-[#2D6A4F] transition hover:bg-[#D8F3DC]"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={`اكتب رسالتك إلى ${selectedEngineer.name}...`}
                  className="flex-1 rounded-xl border border-slate-200 bg-[#F8F9FA] px-4 py-2.5 text-xs text-[#1B4332] placeholder:text-slate-400 focus:border-[#2D6A4F] focus:bg-white focus:outline-none sm:text-sm"
                />
                <VoiceMessageRecorder
                  key={selectedEngineer.id}
                  onSend={handleVoiceSend}
                  disabled={sending}
                />

                <button
                  type="submit"
                  disabled={sending || (!draftText.trim() && !attachedScan)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 text-xs font-extrabold text-white transition hover:bg-[#2D6A4F] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">إرسال</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-slate-500">
              لا يوجد مهندسون زراعيون متاحون حالياً.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
