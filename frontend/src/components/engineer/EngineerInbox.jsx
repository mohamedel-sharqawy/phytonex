import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Users,
  Microscope,
  MapPin,
  Sparkles,
  MessageSquareText,
  CalendarPlus,
  X,
} from 'lucide-react';
import {
  CROPS,
  getContacts,
  getMessages,
  sendMessage,
  proposeReminder,
  getConversationId,
  getActivePersonaForRole,
  subscribeStore,
} from '../../services/api';
import { formatArabicDateTime, inferArabicRegion } from '../../utils/imageValidation';
import CaseViewer from './CaseViewer';
import { VoiceMessagePlayer, VoiceMessageRecorder } from '../chat/VoiceMessage';

export default function EngineerInbox() {
  const engineerPersona = getActivePersonaForRole('engineer');
  const [inboxTab, setInboxTab] = useState('farmers'); // farmers | researchers
  const [contacts, setContacts] = useState([]);
  const [selectedContact, setSelectedContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedScanCase, setSelectedScanCase] = useState(null);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);

  // إرسال تذكير مقترح للمزارع
  const [showReminderForm, setShowReminderForm] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remCategory, setRemCategory] = useState('treatment');
  const [remCrop, setRemCrop] = useState('corn');
  const [remPriority, setRemPriority] = useState('high');
  const [remDueAt, setRemDueAt] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  const [remNotes, setRemNotes] = useState('');
  const [remSuccess, setRemSuccess] = useState('');
  const [remError, setRemError] = useState('');

  const bottomRef = useRef(null);

  const farmersList = contacts.filter((c) => c.role === 'farmer');
  const researchersList = contacts.filter((c) => c.role === 'researcher');
  const visibleContacts = inboxTab === 'farmers' ? farmersList : researchersList;

  useEffect(() => {
    const load = async () => {
      const list = await getContacts('engineer');
      setContacts(list);
    };
    load();
  }, []);

  useEffect(() => {
    if (visibleContacts.length > 0) {
      const stillVisible = visibleContacts.some((c) => c.id === selectedContact?.id);
      if (!stillVisible) {
        setSelectedContact(visibleContacts[0]);
      }
    } else {
      setSelectedContact(null);
    }
  }, [inboxTab, contacts]);

  useEffect(() => {
    if (!selectedContact) {
      setMessages([]);
      setSelectedScanCase(null);
      return;
    }

    const convId = getConversationId(
      'engineer',
      engineerPersona.id,
      selectedContact.role,
      selectedContact.id
    );

    const loadMsgs = async () => {
      const list = await getMessages(convId, 'engineer');
      setMessages(list);
      const scans = list.filter((m) => m.scanAttachment).map((m) => m.scanAttachment);
      setSelectedScanCase(scans.length > 0 ? scans[scans.length - 1] : null);
    };

    loadMsgs();
    const unsub = subscribeStore(() => {
      loadMsgs();
    });
    return unsub;
  }, [selectedContact]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!selectedContact || !draftText.trim()) return;
    setSending(true);
    try {
      const convId = getConversationId(
        'engineer',
        engineerPersona.id,
        selectedContact.role,
        selectedContact.id
      );
      await sendMessage({
        conversationId: convId,
        senderId: engineerPersona.id,
        senderRole: 'engineer',
        senderName: engineerPersona.name,
        recipientId: selectedContact.id,
        recipientRole: selectedContact.role,
        text: draftText.trim(),
      });
      setDraftText('');
      const updated = await getMessages(convId, 'engineer');
      setMessages(updated);
    } finally {
      setSending(false);
    }
  };

  const handleVoiceSend = async (audioBlob) => {
    if (!selectedContact) return;
    setSending(true);
    try {
      const convId = getConversationId(
        'engineer',
        engineerPersona.id,
        selectedContact.role,
        selectedContact.id
      );
      await sendMessage({
        conversationId: convId,
        senderId: engineerPersona.id,
        senderRole: 'engineer',
        senderName: engineerPersona.name,
        recipientId: selectedContact.id,
        recipientRole: selectedContact.role,
        audioBlob,
      });
      setMessages(await getMessages(convId, 'engineer'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Unified Inbox Header Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInboxTab('farmers')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
              inboxTab === 'farmers'
                ? 'bg-[#1B4332] text-white shadow-xs'
                : 'bg-[#F8F9FA] text-[#2D6A4F] hover:bg-[#D8F3DC]/60'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>استشارات المزارعين ({farmersList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setInboxTab('researchers')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
              inboxTab === 'researchers'
                ? 'bg-[#1B4332] text-white shadow-xs'
                : 'bg-[#F8F9FA] text-[#2D6A4F] hover:bg-[#D8F3DC]/60'
            }`}
          >
            <Microscope className="h-4 w-4" />
            <span>التواصل مع الباحثين ({researchersList.length})</span>
          </button>
        </div>

        <span className="text-xs font-semibold text-[#2D6A4F]">
          صندوق موحد للاستشارات الحقلية والتصعيد البحثي
        </span>
      </div>

      {/* 3-Column Split View: Contacts | Chat | CaseViewer */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Contacts + Chat Container */}
        <div className="grid min-h-[560px] grid-cols-1 overflow-hidden rounded-2xl border border-emerald-950/10 bg-white shadow-xs md:grid-cols-12 xl:col-span-8">
          {/* Contacts Sidebar */}
          <div className="border-b border-slate-100 bg-[#F8F9FA] md:col-span-5 md:border-b-0 md:border-l">
            <div className="border-b border-slate-200/70 px-4 py-3 text-xs font-extrabold text-[#1B4332]">
              {inboxTab === 'farmers' ? 'المزارعون النشطون' : 'شبكة الباحثين العلميين'}
            </div>
            <div className="divide-y divide-slate-100">
              {visibleContacts.map((person) => {
                const active = selectedContact?.id === person.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setSelectedContact(person)}
                    className={`flex w-full items-start gap-3 p-3.5 text-right transition ${
                      active ? 'bg-[#D8F3DC]/60' : 'hover:bg-white'
                    }`}
                  >
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2D6A4F] text-xs font-extrabold text-white">
                      {person.name.slice(0, 2)}
                      <span
                        className={`absolute -bottom-0.5 -left-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${
                          person.online ? 'bg-emerald-400' : 'bg-slate-400'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-extrabold text-[#1B4332]">
                        {person.name}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-600">
                        {person.title}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] font-bold text-[#40916C]">
                        <span>{person.region}</span>
                        {person.farmSize && <span>• {person.farmSize}</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chat Thread */}
          <div className="flex flex-col md:col-span-7">
            {selectedContact ? (
              <>
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#1B4332]">
                      {selectedContact.name}
                    </h4>
                    <p className="text-[11px] text-slate-500">{selectedContact.specialty}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedContact.role === 'farmer' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowReminderForm((v) => !v);
                          setRemSuccess('');
                          setRemError('');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#2D6A4F]/30 bg-[#D8F3DC]/60 px-2.5 py-1 text-[11px] font-extrabold text-[#1B4332] hover:bg-[#D8F3DC]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        <span>إرسال تذكير للمزارع</span>
                      </button>
                    )}
                    <span className="rounded-full bg-[#EDF1CE] px-2.5 py-1 text-[10px] font-extrabold text-[#1B4332]">
                      {selectedContact.role === 'farmer' ? 'مزارع' : 'باحث علمي'}
                    </span>
                  </div>
                </div>

                {remSuccess && (
                  <div className="mx-4 mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                    {remSuccess}
                  </div>
                )}
                {remError && (
                  <div className="mx-4 mt-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                    {remError}
                  </div>
                )}

                {showReminderForm && selectedContact.role === 'farmer' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!remTitle.trim()) return;
                      setRemError('');
                      try {
                        await proposeReminder({
                          user_id: selectedContact.id,
                          title: remTitle.trim(),
                          category: remCategory,
                          crop_type: remCrop,
                          priority: remPriority,
                          due_at: new Date(remDueAt).toISOString(),
                          notes: remNotes.trim(),
                          proposed_by: engineerPersona.name,
                        });
                        const convId = getConversationId(
                          'engineer',
                          engineerPersona.id,
                          'farmer',
                          selectedContact.id
                        );
                        await sendMessage({
                          conversationId: convId,
                          senderId: engineerPersona.id,
                          senderRole: 'engineer',
                          senderName: engineerPersona.name,
                          recipientId: selectedContact.id,
                          recipientRole: 'farmer',
                          text: `أرسلت لك تذكيراً مقترحاً: «${remTitle.trim()}» — يرجى الموافقة عليه من صفحة التذكيرات ليضاف إلى جدولك.`,
                        });
                        setRemTitle('');
                        setRemNotes('');
                        setShowReminderForm(false);
                        setRemSuccess(`تم إرسال التذكير المقترح إلى ${selectedContact.name} بانتظار موافقته.`);
                      } catch (error) {
                        setRemError(error?.message || 'تعذر إرسال اقتراح التذكير.');
                      }
                    }}
                    className="mx-4 mt-3 space-y-2.5 rounded-xl border border-[#2D6A4F]/25 bg-[#F8F9FA] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-extrabold text-[#1B4332]">
                      <span>اقتراح تذكير زراعي لـ {selectedContact.name}</span>
                      <button type="button" onClick={() => setShowReminderForm(false)}>
                        <X className="h-4 w-4 text-slate-500" />
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={remTitle}
                      onChange={(e) => setRemTitle(e.target.value)}
                      placeholder="عنوان التذكير (مثال: رش مبيد فطري وقائي)"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <select
                        value={remCategory}
                        onChange={(e) => setRemCategory(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                      >
                        <option value="treatment">تسميد ومكافحة</option>
                        <option value="irrigation">جدول الري</option>
                        <option value="scan">فحص متابعة</option>
                      </select>
                      <select
                        value={remCrop}
                        onChange={(e) => setRemCrop(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                      >
                        {CROPS.map((c) => (
                          <option key={c.id} value={c.id}>{c.name_ar}</option>
                        ))}
                      </select>
                      <select
                        value={remPriority}
                        onChange={(e) => setRemPriority(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                      >
                        <option value="high">أولوية عالية</option>
                        <option value="medium">متوسطة</option>
                        <option value="low">عادية</option>
                      </select>
                      <input
                        type="datetime-local"
                        required
                        value={remDueAt}
                        onChange={(e) => setRemDueAt(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px]"
                        dir="ltr"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        className="rounded-lg bg-[#1B4332] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#2D6A4F]"
                      >
                        إرسال للموافقة
                      </button>
                    </div>
                  </form>
                )}

                <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8F9FA]/60 p-4">
                  {messages.length === 0 ? (
                    <div className="flex h-56 flex-col items-center justify-center text-center text-slate-400">
                      <MessageSquareText className="mb-2 h-8 w-8 text-emerald-900/20" />
                      <p className="text-xs font-bold text-slate-600">
                        لا توجد رسائل في هذه المحادثة بعد
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderRole === 'engineer';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
                        >
                          <div
                            className={`max-w-[90%] rounded-2xl p-3 text-xs shadow-2xs ${
                              isMine
                                ? 'rounded-tr-xs bg-[#1B4332] text-white'
                                : 'rounded-tl-xs border border-emerald-900/10 bg-white text-[#1B4332]'
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-3 text-[10px] opacity-75">
                              <span className="font-bold">{msg.senderName}</span>
                              <span>{formatArabicDateTime(msg.timestamp)}</span>
                            </div>
                            {msg.text && <p className="leading-relaxed">{msg.text}</p>}
                            <VoiceMessagePlayer src={msg.audioUrl} />

                            {msg.scanAttachment && (
                              <button
                                type="button"
                                onClick={() => setSelectedScanCase(msg.scanAttachment)}
                                className={`mt-2.5 flex w-full items-center gap-2.5 rounded-xl border p-2 text-right transition ${
                                  isMine
                                    ? 'border-white/20 bg-[#2D6A4F] text-white hover:bg-[#40916C]'
                                    : 'border-emerald-900/15 bg-[#D8F3DC]/40 text-[#1B4332] hover:bg-[#D8F3DC]/70'
                                }`}
                              >
                                <Sparkles className="h-4 w-4 shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-extrabold">
                                    {msg.scanAttachment.class_name_ar}
                                  </div>
                                  <div className="flex items-center gap-2 text-[10px] opacity-85">
                                    <span>{msg.scanAttachment.crop_name_ar}</span>
                                    <span>• ثقة {msg.scanAttachment.confidence}%</span>
                                    <span className="inline-flex items-center gap-0.5">
                                      <MapPin className="h-2.5 w-2.5" />
                                      {inferArabicRegion(
                                        msg.scanAttachment.latitude,
                                        msg.scanAttachment.longitude
                                      )}
                                    </span>
                                  </div>
                                </div>
                                <span className="shrink-0 text-[10px] font-extrabold underline">
                                  معاينة
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <form
                  onSubmit={handleSend}
                  className="flex items-center gap-2 border-t border-slate-100 bg-white p-3"
                >
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder={`اكتب ردك لـ ${selectedContact.name}...`}
                    className="flex-1 rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 py-2 text-xs text-[#1B4332] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
                  />
                  <VoiceMessageRecorder
                    key={selectedContact.id}
                    onSend={handleVoiceSend}
                    disabled={sending}
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftText.trim()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 text-xs font-extrabold text-white hover:bg-[#2D6A4F] disabled:bg-slate-300"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>إرسال</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-400">
                اختر محادثة لعرض التفاصيل
              </div>
            )}
          </div>
        </div>

        {/* Case Viewer Panel */}
        <div className="xl:col-span-4">
          <CaseViewer
            scanCase={selectedScanCase}
            researchers={researchersList}
            engineerPersona={engineerPersona}
            onEscalated={(targetRes) => {
              setInboxTab('researchers');
              setSelectedContact(targetRes);
            }}
          />
        </div>
      </div>
    </div>
  );
}
