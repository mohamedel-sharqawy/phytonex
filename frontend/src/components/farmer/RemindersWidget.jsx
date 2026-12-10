import React, { useState, useEffect } from 'react';
import {
  CalendarCheck2,
  Plus,
  Droplets,
  FlaskConical,
  ScanSearch,
  CheckCircle2,
  Circle,
  Trash2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import {
  CROPS,
  CROP_LABEL_MAP,
  getReminders,
  createReminder,
  updateReminder,
  deleteReminder,
} from '../../services/api';
import { formatArabicDateTime } from '../../utils/imageValidation';

const CATEGORY_META = {
  irrigation: { label: 'جدول الري', icon: Droplets, badge: 'bg-sky-50 text-sky-800 border-sky-200' },
  treatment: {
    label: 'تسميد ومكافحة',
    icon: FlaskConical,
    badge: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  scan: {
    label: 'فحص متابعة',
    icon: ScanSearch,
    badge: 'bg-emerald-50 text-[#1B4332] border-emerald-200',
  },
};

const PRIORITY_META = {
  high: { label: 'أولوية عالية', className: 'bg-rose-100 text-rose-800' },
  medium: { label: 'أولوية متوسطة', className: 'bg-amber-100 text-amber-800' },
  low: { label: 'أولوية عادية', className: 'bg-slate-100 text-slate-700' },
};

export default function RemindersWidget() {
  const [reminders, setReminders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all'); // all | active | completed
  const [showForm, setShowForm] = useState(false);

  // New Reminder Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('irrigation');
  const [cropType, setCropType] = useState('corn');
  const [priority, setPriority] = useState('medium');
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 16);
  });
  const [notes, setNotes] = useState('');

  const loadReminders = async () => {
    const data = await getReminders();
    setReminders(data);
  };

  useEffect(() => {
    loadReminders();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createReminder({
      title: title.trim(),
      category,
      crop_type: cropType,
      priority,
      due_at: new Date(dueAt).toISOString(),
      notes: notes.trim(),
    });
    setTitle('');
    setNotes('');
    setShowForm(false);
    await loadReminders();
  };

  const handleToggle = async (rem) => {
    await updateReminder(rem.id, { completed: !rem.completed });
    await loadReminders();
  };

  const handleDelete = async (id) => {
    await deleteReminder(id);
    await loadReminders();
  };

  const pendingApprovals = reminders.filter((r) => r.approved === false);
  const approvedReminders = reminders.filter((r) => r.approved !== false);

  const filtered = approvedReminders.filter((r) => {
    if (statusFilter === 'active') return !r.completed;
    if (statusFilter === 'completed') return r.completed;
    return true;
  });

  const activeCount = approvedReminders.filter((r) => !r.completed).length;
  const completedCount = approvedReminders.filter((r) => r.completed).length;
  const highPriorityCount = approvedReminders.filter((r) => !r.completed && r.priority === 'high').length;

  return (
    <div className="space-y-5">
      {/* Pending Engineer-Proposed Reminders */}
      {pendingApprovals.length > 0 && (
        <div className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-amber-950">
              تذكيرات مقترحة من المهندس الزراعي بانتظار موافقتك ({pendingApprovals.length})
            </h3>
          </div>
          <div className="space-y-2">
            {pendingApprovals.map((rem) => (
              <div
                key={rem.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#1B4332]">{rem.title}</span>
                    {rem.proposed_by && (
                      <span className="rounded-full bg-[#D8F3DC] px-2.5 py-0.5 text-[10px] font-bold text-[#1B4332]">
                        مقترح من: {rem.proposed_by}
                      </span>
                    )}
                    <span className="rounded-full bg-[#EDF1CE] px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                      {CROP_LABEL_MAP[rem.crop_type] || rem.crop_type}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-[#40916C]" />
                    <span>{formatArabicDateTime(rem.due_at)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await updateReminder(rem.id, { approved: true });
                      await loadReminders();
                    }}
                    className="rounded-xl bg-[#1B4332] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#2D6A4F]"
                  >
                    موافقة وإضافة للائحة
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rem.id)}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500">المهام القادمة</div>
          <div className="mt-1 text-2xl font-extrabold text-[#1B4332]">{activeCount}</div>
        </div>
        <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500">مهام عالية الأولوية</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-700">{highPriorityCount}</div>
        </div>
        <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500">مهام مكتملة</div>
          <div className="mt-1 text-2xl font-extrabold text-[#40916C]">{completedCount}</div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: `الكل (${reminders.length})` },
            { id: 'active', label: `قيد التنفيذ (${activeCount})` },
            { id: 'completed', label: `مكتملة (${completedCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                statusFilter === tab.id
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-[#F8F9FA] text-[#2D6A4F] hover:bg-[#D8F3DC]/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#1B4332]"
        >
          <Plus className="h-4 w-4" />
          <span>{showForm ? 'إلغاء الإضافة' : 'إضافة تذكير زراعي جديد'}</span>
        </button>
      </div>

      {/* Add Form */}
      {showForm && (
        <form
          onSubmit={handleAdd}
          className="space-y-4 rounded-2xl border border-[#40916C]/30 bg-white p-5 shadow-xs"
        >
          <h3 className="text-sm font-extrabold text-[#1B4332]">جدولة مهمة أو تذكير حقلي جديد</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs font-bold text-[#1B4332] sm:col-span-2">
              عنوان المهمة
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: رش مبيد فطري لحقل الذرة..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 py-2.5 text-xs focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block text-xs font-bold text-[#1B4332]">
              التصنيف
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3 py-2.5 text-xs focus:border-[#2D6A4F] focus:outline-none"
              >
                <option value="irrigation">جدول الري</option>
                <option value="treatment">تسميد ومكافحة</option>
                <option value="scan">فحص متابعة</option>
              </select>
            </label>

            <label className="block text-xs font-bold text-[#1B4332]">
              المحصول
              <select
                value={cropType}
                onChange={(e) => setCropType(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3 py-2.5 text-xs focus:border-[#2D6A4F] focus:outline-none"
              >
                {CROPS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_ar}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-bold text-[#1B4332] sm:col-span-2">
              الموعد والتاريخ
              <input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 py-2.5 text-xs focus:border-[#2D6A4F] focus:outline-none"
                dir="ltr"
              />
            </label>

            <label className="block text-xs font-bold text-[#1B4332]">
              مستوى الأولوية
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3 py-2.5 text-xs focus:border-[#2D6A4F] focus:outline-none"
              >
                <option value="high">عالية</option>
                <option value="medium">متوسطة</option>
                <option value="low">عادية</option>
              </select>
            </label>

            <label className="block text-xs font-bold text-[#1B4332]">
              ملاحظات إضافية
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظة اختيارية..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 py-2.5 text-xs focus:border-[#2D6A4F] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#1B4332] px-6 py-2.5 text-xs font-extrabold text-white hover:bg-[#2D6A4F]"
            >
              حفظ التذكير
            </button>
          </div>
        </form>
      )}

      {/* Reminders List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-900/20 bg-white p-10 text-center">
            <CalendarCheck2 className="mx-auto mb-2 h-10 w-10 text-[#40916C]/50" />
            <p className="text-sm font-extrabold text-[#1B4332]">لا توجد تذكيرات في هذا التصنيف</p>
            <p className="mt-1 text-xs text-slate-500">
              أضف جدول ري أو موعد فحص متابعة لمتابعة صحة محاصيلك بانتظام.
            </p>
          </div>
        ) : (
          filtered.map((rem) => {
            const cat = CATEGORY_META[rem.category] || CATEGORY_META.irrigation;
            const CatIcon = cat.icon;
            const prio = PRIORITY_META[rem.priority] || PRIORITY_META.medium;

            return (
              <div
                key={rem.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-xs transition sm:flex-row sm:items-center ${
                  rem.completed ? 'border-slate-200 opacity-75' : 'border-emerald-950/10'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggle(rem)}
                    className="mt-0.5 shrink-0 text-[#2D6A4F] transition hover:scale-110"
                    aria-label={rem.completed ? 'تحديد كغير مكتمل' : 'تحديد كمكتمل'}
                  >
                    {rem.completed ? (
                      <CheckCircle2 className="h-6 w-6 fill-[#D8F3DC] text-[#1B4332]" />
                    ) : (
                      <Circle className="h-6 w-6 text-slate-300 hover:text-[#2D6A4F]" />
                    )}
                  </button>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4
                        className={`text-sm font-extrabold ${
                          rem.completed ? 'text-slate-500 line-through' : 'text-[#1B4332]'
                        }`}
                      >
                        {rem.title}
                      </h4>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${cat.badge}`}
                      >
                        <CatIcon className="h-3 w-3" />
                        {cat.label}
                      </span>
                      <span className="rounded-full bg-[#EDF1CE] px-2.5 py-0.5 text-[10px] font-bold text-[#1B4332]">
                        {CROP_LABEL_MAP[rem.crop_type] || rem.crop_type}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${prio.className}`}>
                        {prio.label}
                      </span>
                    </div>

                    {rem.notes && (
                      <p className="mt-1 text-xs text-slate-600">{rem.notes}</p>
                    )}

                    <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-[#40916C]" />
                      <span>{formatArabicDateTime(rem.due_at)}</span>
                      {!rem.completed && new Date(rem.due_at) < new Date() && (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          <AlertCircle className="h-3 w-3" />
                          متأخر
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleDelete(rem.id)}
                    className="rounded-xl p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    title="حذف التذكير"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
