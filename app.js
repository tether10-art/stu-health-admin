const STORAGE_KEYS = { schedule: 'stu-health-admin-schedule-v1', lectures: 'stu-health-admin-lectures-v1' };
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const readList = key => { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } };
const saveList = (key, value) => localStorage.setItem(key, JSON.stringify(value));
let schedule = readList(STORAGE_KEYS.schedule);
let lectures = readList(STORAGE_KEYS.lectures);
let toastTimer;

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}
function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function formatDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat('ar-IQ', { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

function renderSchedule() {
  const body = document.getElementById('schedule-list');
  const empty = document.getElementById('schedule-empty');
  const ordered = [...schedule].sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.time.localeCompare(b.time));
  body.innerHTML = ordered.map(item => `<tr><td><span class="day-tag">${escapeHTML(item.day)}</span></td><td>${escapeHTML(item.time)}</td><td><strong>${escapeHTML(item.subject)}</strong></td><td>${escapeHTML(item.room || '—')}</td><td><button class="delete-button" type="button" data-delete-schedule="${escapeHTML(item.id)}" aria-label="حذف ${escapeHTML(item.subject)}">حذف</button></td></tr>`).join('');
  empty.hidden = schedule.length > 0;
}

function renderLectures() {
  const list = document.getElementById('lecture-list');
  const empty = document.getElementById('lecture-empty');
  document.getElementById('lecture-count').textContent = String(lectures.length);
  const ordered = [...lectures].sort((a, b) => b.date.localeCompare(a.date));
  list.innerHTML = ordered.map(item => `<article class="lecture-card">
    <h4>${escapeHTML(item.title)}</h4>
    <div class="lecture-meta"><span>${escapeHTML(item.course)}</span><span>${escapeHTML(formatDate(item.date))}</span></div>
    ${item.notes ? `<p class="lecture-notes">${escapeHTML(item.notes)}</p>` : ''}
    <div class="lecture-actions">
      ${item.pdfName ? `<a class="pdf-link" href="#" data-open-pdf="${escapeHTML(item.id)}">▣ ${escapeHTML(item.pdfName)}</a>` : ''}
      <button class="delete-button" type="button" data-delete-lecture="${escapeHTML(item.id)}" aria-label="حذف ${escapeHTML(item.title)}">حذف</button>
    </div>
  </article>`).join('');
  empty.hidden = lectures.length > 0;
}

function openPdf(id) {
  const request = indexedDB.open('stu-health-admin-files', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('pdfs');
  request.onsuccess = () => {
    const db = request.result;
    const transaction = db.transaction('pdfs', 'readonly');
    const get = transaction.objectStore('pdfs').get(id);
    get.onsuccess = () => {
      if (!get.result) { showToast('لم يُعثر على الملف في هذا المتصفح.'); db.close(); return; }
      const url = URL.createObjectURL(get.result);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      db.close();
    };
    get.onerror = () => { showToast('تعذر فتح الملف.'); db.close(); };
  };
  request.onerror = () => showToast('تعذر الوصول إلى ملفات PDF في هذا المتصفح.');
}

 document.getElementById('schedule-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  schedule.push({ id: crypto.randomUUID(), subject: data.get('subject').trim(), day: data.get('day'), time: data.get('time'), room: data.get('room').trim() });
  saveList(STORAGE_KEYS.schedule, schedule);
  event.currentTarget.reset();
  renderSchedule();
  showToast('تمت إضافة المادة إلى جدولك.');
});

document.getElementById('lecture-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const file = data.get('pdf');
  if (file && file.size && file.type !== 'application/pdf') { showToast('يرجى اختيار ملف PDF فقط.'); return; }
  if (file && file.size > 25 * 1024 * 1024) { showToast('حجم الملف أكبر من 25 ميغابايت.'); return; }
  const lecture = { id: crypto.randomUUID(), title: data.get('title').trim(), course: data.get('course').trim(), date: data.get('date'), notes: data.get('notes').trim(), pdfName: file && file.size ? file.name : '' };
  if (file && file.size) {
    try {
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('stu-health-admin-files', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('pdfs');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('pdfs', 'readwrite');
          transaction.objectStore('pdfs').put(file, lecture.id);
          transaction.oncomplete = () => { db.close(); resolve(); };
          transaction.onerror = () => { db.close(); reject(transaction.error); };
        };
      });
    } catch { showToast('تعذر حفظ ملف PDF. جرّب ملفًا أصغر.'); return; }
  }
  lectures.push(lecture);
  saveList(STORAGE_KEYS.lectures, lectures);
  form.reset();
  renderLectures();
  showToast('تم حفظ المحاضرة وملاحظاتها.');
});

document.getElementById('schedule-list').addEventListener('click', event => {
  const button = event.target.closest('[data-delete-schedule]');
  if (!button) return;
  schedule = schedule.filter(item => item.id !== button.dataset.deleteSchedule);
  saveList(STORAGE_KEYS.schedule, schedule);
  renderSchedule();
  showToast('تم حذف المادة من الجدول.');
});

document.getElementById('lecture-list').addEventListener('click', event => {
  const deleteButton = event.target.closest('[data-delete-lecture]');
  if (deleteButton) {
    const id = deleteButton.dataset.deleteLecture;
    lectures = lectures.filter(item => item.id !== id);
    saveList(STORAGE_KEYS.lectures, lectures);
    const request = indexedDB.open('stu-health-admin-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('pdfs');
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('pdfs', 'readwrite');
      transaction.objectStore('pdfs').delete(id);
      transaction.oncomplete = () => db.close();
    };
    renderLectures();
    showToast('تم حذف المحاضرة.');
    return;
  }
  const pdfLink = event.target.closest('[data-open-pdf]');
  if (pdfLink) { event.preventDefault(); openPdf(pdfLink.dataset.openPdf); }
});

renderSchedule();
renderLectures();
