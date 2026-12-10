import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  ShieldCheck,
  MapPin,
  Sparkles,
  MessageSquareText,
  UserCheck,
  Tractor,
} from 'lucide-react';
import {
  getContacts,
  getMessages,
  sendMessage,
  getConversationId,
  getActivePersonaForRole,
  subscribeStore,
} from '../../services/api';
import { formatArabicDateTime, inferArabicRegion } from '../../utils/imageValidation';
import { VoiceMessagePlayer, VoiceMessageRecorder } from '../chat/VoiceMessage';

const OUTREACH_TEMPLATES = [
  'تحية طيبة، نرصد حالياً انتشار المرض في منطقتكم ونرجو تزويدنا بعينات إضافية واضحة للمتابعة البحثية.',
  'شكراً على التصعيد الميداني؛ هل يمكن مشاركة الظروف المناخية ومعدل الرطوبة خلال آخر 48 ساعة؟',
];

export default function ResearcherMessaging() {
  const researcherPersona = getActivePersonaForRole('researcher');
  const [roleFilter, setRoleFilter] = useState('all'); // all | engineer | farmer
  const [contacts, setContacts] = useState([]);
  const [selectedContact, setSelectedContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);

  const bottomRef = useRef(null);

  useEffect(() => {
    const load = async () => {
      // الباحث يرى المهندسين الزراعيين والمزارعين معاً
      const list = await getContacts('researcher');
      setContacts(list);
      if (list.length > 0 && !selectedContact) {
        setSelectedContact(list[0]);
      }
    };
    load();
  }, []);

  const filteredContacts = contacts.filter((c) => {
    if (roleFilter === 'all') return true;
    return c.role === roleFilter;
  });

  useEffect(() => {
    if (filteredContacts.length > 0) {
      const exists = filteredContacts.some((c) => c.id === selectedContact?.id);
      if (!exists) setSelectedContact(filteredContacts[0]);
    } else {
      setSelectedContact(null);
    }
  }, [roleFilter, contacts]);

  useEffect(() => {
    if (!selectedContact) return;
    const convId = getConversationId(
      'researcher',
      researcherPersona.id,
      selectedContact.role,
      selectedContact.id
    );

    const loadMsgs = async () => {
      const list = await getMessages(convId, 'researcher');
      setMessages(list);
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
        'researcher',
        researcherPersona.id,
        selectedContact.role,
        selectedContact.id
      );
      await sendMessage({
        conversationId: convId,
        senderId: researcherPersona.id,
        senderRole: 'researcher',
        senderName: researcherPersona.name,
        recipientId: selectedContact.id,
        recipientRole: selectedContact.role,
        text: draftText.trim(),
      });
      setDraftText('');
      const updated = await getMessages(convId, 'researcher');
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
        'researcher',
        researcherPersona.id,
        selectedContact.role,
        selectedContact.id
      );
      await sendMessage({
        conversationId: convId,
        senderId: researcherPersona.id,
        senderRole: 'researcher',
        senderName: researcherPersona.name,
        recipientId: selectedContact.id,
        recipientRole: selectedContact.role,
        audioBlob,
      });
      setMessages(await getMessages(convId, 'researcher'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-900/10 bg-[#D8F3DC]/45 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#1B4332]">
          <ShieldCheck className="h-4 w-4 text-[#2D6A4F]" />
          <span>
            مركز التواصل البحثي المباشر: يمكنك بدء المحادثات مع المهندسين الزراعيين أو المزارعين لطلب عينات متابعة ميدانية.
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: 'all', label: `الكل (${contacts.length})` },
            { id: 'engineer', label: 'المهندسون الزراعيون' },
            { id: 'farmer', label: 'المزارعون' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                roleFilter === tab.id
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-white text-[#2D6A4F] hover:bg-[#EDF1CE]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Messaging Split View */}
      <div className="grid min-h-[560px] grid-cols-1 overflow-hidden rounded-2xl border border-emerald-950/10 bg-white shadow-xs lg:grid-cols-12">
        {/* Contacts */}
        <aside className="border-b border-slate-100 bg-[#F8F9FA] lg:col-span-4 lg:border-b-0 lg:border-l">
          <div className="border-b border-slate-200/70 px-4 py-3 text-xs font-extrabold text-[#1B4332]">
            جهات الاتصال المتاحة للباحث
          </div>
          <div className="divide-y divide-slate-100">
            {filteredContacts.map((person) => {
              const active = selectedContact?.id === person.id;
              const isEngineer = person.role === 'engineer';
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => setSelectedContact(person)}
                  className={`flex w-full items-start gap-3 p-3.5 text-right transition ${
                    active ? 'bg-[#D8F3DC]/60' : 'hover:bg-white'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${
                      isEngineer ? 'bg-[#1B4332]' : 'bg-[#40916C]'
                    }`}
                  >
                    {isEngineer ? <UserCheck className="h-4 w-4" /> : <Tractor className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-extrabold text-[#1B4332]">
                        {person.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isEngineer
                            ? 'bg-teal-100 text-teal-900'
                            : 'bg-[#EDF1CE] text-[#1B4332]'
                        }`}
                      >
                        {isEngineer ? 'مهندس زراعي' : 'مزارع'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-600">{person.title}</p>
                    <p className="mt-1 text-[10px] font-bold text-[#2D6A4F]">{person.region}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Thread */}
        <div className="flex flex-col lg:col-span-8">
          {selectedContact ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <div>
                  <h4 className="text-sm font-extrabold text-[#1B4332]">{selectedContact.name}</h4>
                  <p className="text-[11px] text-slate-500">
                    {selectedContact.region} • {selectedContact.specialty}
                  </p>
                </div>
                <span className="rounded-full bg-[#D8F3DC] px-3 py-1 text-[11px] font-extrabold text-[#1B4332]">
                  تواصل بحثي مباشر
                </span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8F9FA]/60 p-4 sm:p-5">
                {messages.length === 0 ? (
                  <div className="flex h-56 flex-col items-center justify-center text-center text-slate-400">
                    <MessageSquareText className="mb-2 h-10 w-10 text-emerald-900/20" />
                    <p className="text-xs font-bold text-slate-600">
                      ابدأ التواصل مع {selectedContact.name}
                    </p>
                    <p className="mt-1 text-[11px]">
                      يمكنك استخدام أحد القوالب السريعة بالأسفل لطلب عينات متابعة من نفس المنطقة.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderRole === 'researcher';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl p-3.5 text-xs shadow-2xs sm:max-w-[75%] ${
                            isMine
                              ? 'rounded-tr-xs bg-[#1B4332] text-white'
                              : 'rounded-tl-xs border border-emerald-900/10 bg-white text-[#1B4332]'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-3 text-[10px] opacity-75">
                            <span className="font-bold">{msg.senderName}</span>
                            <span>{formatArabicDateTime(msg.timestamp)}</span>
                          </div>
                          {msg.text && <p className="leading-relaxed sm:text-sm">{msg.text}</p>}
                          <VoiceMessagePlayer src={msg.audioUrl} />

                          {msg.scanAttachment && (
                            <div className="mt-3 rounded-xl border border-emerald-900/15 bg-[#F8F9FA] p-3 text-[#1B4332]">
                              <div className="flex items-start gap-3">
                                {msg.scanAttachment.imagePreviewUrl && (
                                  <img
                                    src={msg.scanAttachment.imagePreviewUrl}
                                    alt="حالة مصعّدة"
                                    className="h-16 w-16 shrink-0 rounded-lg object-cover"
                                  />
                                )}
                                <div className="space-y-1 text-xs">
                                  <div className="flex items-center gap-1.5 font-extrabold">
                                    <Sparkles className="h-3.5 w-3.5 text-[#2D6A4F]" />
                                    <span>{msg.scanAttachment.class_name_ar}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-600">
                                    {msg.scanAttachment.crop_name_ar} • الثقة:{' '}
                                    {msg.scanAttachment.confidence}%
                                  </div>
                                  <div className="flex items-center gap-1 text-[11px] text-[#2D6A4F]">
                                    <MapPin className="h-3 w-3" />
                                    <span>
                                      {inferArabicRegion(
                                        msg.scanAttachment.latitude,
                                        msg.scanAttachment.longitude
                                      )}
                                    </span>
                                  </div>
                                  {msg.scanAttachment.anonymized && (
                                    <span className="inline-block rounded bg-[#D8F3DC] px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                                      حالة مصعّدة مجهولة المصدر
                                    </span>
                                  )}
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

              {/* Quick Outreach Templates */}
              <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-[#F8F9FA] px-4 py-2">
                {OUTREACH_TEMPLATES.map((tpl, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setDraftText(tpl)}
                    className="rounded-lg border border-emerald-900/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2D6A4F] hover:bg-[#D8F3DC]/40"
                  >
                    + {tpl.slice(0, 46)}...
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-slate-100 bg-white p-3 sm:p-4"
              >
                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={`أرسل رسالة إلى ${selectedContact.name}...`}
                  className="flex-1 rounded-xl border border-slate-200 bg-[#F8F9FA] px-4 py-2.5 text-xs text-[#1B4332] focus:border-[#2D6A4F] focus:bg-white focus:outline-none sm:text-sm"
                />
                <VoiceMessageRecorder
                  key={selectedContact.id}
                  onSend={handleVoiceSend}
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={sending || !draftText.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 text-xs font-extrabold text-white hover:bg-[#2D6A4F] disabled:bg-slate-300"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">إرسال</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-400">
              اختر جهة اتصال للبدء
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
