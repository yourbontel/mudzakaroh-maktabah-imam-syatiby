import {
  curBookData,
  curUnit,
  FLAG_REASONS,
  fKey,
  getNextUnitId,
  getUnitQuizStats,
  state,
  uKey
} from '../state/store';
import { ARABIC_LETTERS, escapeHtml, safeInt, toArabicDigits } from '../utils/formatters';

export function renderQuiz(): string {
  const u = curUnit();
  const bd = curBookData();
  if (!u || !bd) {
    return `<div class="p-6 text-center text-xs text-inkMuted">Latihan tidak tersedia.</div>`;
  }

  const ans = state.quizAnswers[uKey(state.currentBookId, u.unit_id)] || {};
  const stats = getUnitQuizStats(state.currentBookId, u.unit_id);
  const nextUid = getNextUnitId(u.unit_id);
  const curBookEsc = escapeHtml(state.currentBookId);
  const unitIdEsc = escapeHtml(u.unit_id);

  const unitOptions = Object.keys(bd.units)
    .sort()
    .map((uid) => {
      const item = bd.units[uid];
      return `<option value="${escapeHtml(uid)}" ${uid === u.unit_id ? 'selected' : ''}>Unit ${safeInt(item.unit_number)} (${safeInt(item.exercises.length)} soal): ${escapeHtml(item.title_id)}</option>`;
    })
    .join('');

  const questionsHtml = u.exercises
    .map((ex, exIdx) => {
      const k = `${state.currentBookId}::${u.unit_id}_${exIdx}`;
      const showTrans = state.translateAllQuiz
        ? state.translatedQuestions[k] !== false
        : Boolean(state.translatedQuestions[k]);
      const chosen = ans[exIdx];
      const isAnswered = typeof chosen === 'number';
      const isCorrect = isAnswered && chosen === ex.correct_index;
      const exIdEsc = escapeHtml(ex.id);

      const optionsHtml = ex.options_ar
        .map((optAr, optIdx) => {
          let cls = 'bg-ivory/60 border-hairline text-ink hover:border-emeraldDeep';
          let badgeCls = 'bg-paper border-hairline text-inkMuted';
          if (isAnswered) {
            if (optIdx === ex.correct_index) {
              cls = 'bg-[#ECFDF5] border-[#15803D] text-[#14532D]';
              badgeCls = 'bg-[#15803D] border-[#15803D] text-white';
            } else if (optIdx === chosen) {
              cls = 'bg-[#FEF2F2] border-[#B91C1C] text-[#7F1D1D]';
              badgeCls = 'bg-[#B91C1C] border-[#B91C1C] text-white';
            } else {
              cls = 'bg-paper border-hairline text-inkLight opacity-65';
            }
          }
          return `
            <button data-action="answer-quiz" data-unit-id="${unitIdEsc}" data-ex-idx="${exIdx}" data-opt-idx="${optIdx}" ${isAnswered ? 'disabled' : ''} class="w-full min-h-[48px] text-right p-3.5 rounded-xl border transition-colors ${cls}">
              <div class="flex items-start gap-3" dir="rtl">
                <span class="w-7 h-7 rounded-full border text-xs font-bold font-arabic flex items-center justify-center shrink-0 mt-0.5 ${badgeCls}">${escapeHtml(ARABIC_LETTERS[optIdx] || optIdx + 1)}</span>
                <div class="flex-1 min-w-0">
                  <p class="font-arabic text-[15px] sm:text-base font-medium leading-relaxed">${escapeHtml(optAr)}</p>
                  ${
                    showTrans
                      ? `<p class="text-xs text-inkMuted mt-1.5 pt-1.5 border-t border-hairline/70 text-left" dir="ltr">${escapeHtml(ex.options_id[optIdx])}</p>`
                      : ''
                  }
                </div>
              </div>
            </button>
          `;
        })
        .join('');

      const fk = fKey(state.currentBookId, u.unit_id, ex.id);
      const fkEsc = escapeHtml(fk);
      const flagObj = state.flaggedQuestions[fk];
      const isEditingFlag = state.openFlagKey === fk;

      return `
        <div class="bg-paper border ${flagObj ? 'border-[#B91C1C]/45' : 'border-hairline'} rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-xs font-semibold text-emeraldDeep font-arabic shrink-0" dir="rtl">السؤال ${escapeHtml(toArabicDigits(exIdx + 1))} من ${escapeHtml(toArabicDigits(u.exercises.length))}</span>
            <div class="flex items-center gap-2">
              <button data-action="toggle-flag-editor" data-book-id="${curBookEsc}" data-unit-id="${unitIdEsc}" data-ex-id="${exIdEsc}" title="Tandai masalah soal" class="min-h-[36px] px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                flagObj
                  ? 'bg-[#FEF2F2] border-[#B91C1C]/40 text-[#B91C1C]'
                  : 'bg-ivory border-hairline text-inkMuted hover:text-ink'
              }">
                <i data-lucide="flag" class="w-3.5 h-3.5"></i>
                <span>${flagObj ? 'Ditandai' : 'Tandai'}</span>
              </button>
              <button data-action="toggle-question-translation" data-unit-id="${unitIdEsc}" data-ex-idx="${exIdx}" class="min-h-[36px] px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                showTrans
                  ? 'bg-goldSoft border-goldMuted text-ink'
                  : 'bg-ivory border-hairline text-inkMuted hover:text-ink'
              }">
                <i data-lucide="languages" class="w-3.5 h-3.5 text-goldMuted"></i>
                <span>${showTrans ? 'Tutup Terjemah' : 'ترجمة • Terjemah'}</span>
              </button>
            </div>
          </div>
          ${
            flagObj && !isEditingFlag
              ? `
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#B91C1C]/25 text-xs text-[#B91C1C]">
              <span class="truncate"><strong>Ditandai:</strong> ${escapeHtml(flagObj.reason)}${
                flagObj.note ? ' — ' + escapeHtml(flagObj.note) : ''
              }</span>
              <button data-action="toggle-flag-editor" data-book-id="${curBookEsc}" data-unit-id="${unitIdEsc}" data-ex-id="${exIdEsc}" class="shrink-0 min-h-[32px] px-2 underline font-semibold">Ubah</button>
            </div>
          `
              : ''
          }
          ${
            isEditingFlag
              ? `
            <div class="rounded-xl p-3.5 bg-ivory/70 border border-hairline space-y-3">
              <p class="text-xs font-semibold text-ink">Tandai Masalah / Kesalahan Soal</p>
              <div class="flex flex-wrap gap-2">
                ${FLAG_REASONS.map(
                  (r) => `
                  <button data-action="set-draft-flag-reason" data-reason="${escapeHtml(r)}" class="min-h-[34px] px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    state.draftFlagReason === r
                      ? 'bg-emeraldDeep text-white border-emeraldDeep'
                      : 'bg-paper text-inkMuted border-hairline hover:text-ink'
                  }">${escapeHtml(r)}</button>
                `
                ).join('')}
              </div>
              <input type="text" value="${escapeHtml(state.draftFlagNote)}" data-input-action="draft-flag-note" placeholder="Catatan perbaikan (opsional)..." class="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-hairline text-sm focus:outline-none focus:border-emeraldDeep" />
              <div class="flex items-center gap-2">
                <button data-action="save-question-flag" data-book-id="${curBookEsc}" data-unit-id="${unitIdEsc}" data-ex-id="${exIdEsc}" data-ex-idx="${exIdx}" class="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Simpan Tanda</button>
                ${
                  flagObj
                    ? `<button data-action="remove-question-flag" data-key="${fkEsc}" class="min-h-[42px] py-2 px-3.5 rounded-xl border border-[#B91C1C]/40 text-[#B91C1C] text-xs font-semibold">Hapus</button>`
                    : ''
                }
                <button data-action="close-flag-editor" class="min-h-[42px] py-2 px-3.5 rounded-xl border border-hairline text-inkMuted text-xs font-medium hover:text-ink">Batal</button>
              </div>
            </div>
          `
              : ''
          }
          <p class="font-arabic text-[18px] font-semibold text-ink leading-[1.9] text-right" dir="rtl">${escapeHtml(ex.question_ar)}</p>
          ${
            showTrans
              ? `<div class="bg-goldSoft/60 border border-goldMuted/30 rounded-xl px-3.5 py-2.5 text-xs sm:text-[13px] text-ink leading-relaxed"><span class="font-semibold text-goldMuted">Terjemah:</span> ${escapeHtml(ex.question_id)}</div>`
              : ''
          }
          <div class="space-y-2.5 pt-1">${optionsHtml}</div>
          ${
            isAnswered
              ? `
            <div class="rounded-xl p-3.5 border ${
              isCorrect ? 'bg-[#ECFDF5] border-[#15803D]/30' : 'bg-[#FEF2F2] border-[#B91C1C]/30'
            }">
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <span class="text-xs font-bold ${isCorrect ? 'text-[#15803D]' : 'text-[#B91C1C]'}">${
                  isCorrect ? 'إجابة صحيحة • Jawaban Benar' : 'إجابة خاطئة • Kurang Tepat'
                }</span>
                ${
                  !showTrans
                    ? `<button data-action="toggle-question-translation" data-unit-id="${unitIdEsc}" data-ex-idx="${exIdx}" class="min-h-[32px] px-2 text-xs font-medium underline text-inkMuted">Terjemahkan</button>`
                    : ''
                }
              </div>
              <p class="font-arabic text-[15px] text-ink leading-relaxed text-right" dir="rtl">${escapeHtml(ex.explanation_ar)}</p>
              ${
                showTrans
                  ? `<p class="text-xs text-inkMuted mt-2 pt-2 border-t border-hairline leading-relaxed">${escapeHtml(ex.explanation_id)}</p>`
                  : ''
              }
            </div>
          `
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `
    <div class="max-w-3xl mx-auto w-full p-4 md:p-6 space-y-3.5">
      <div class="bg-paper border border-hairline rounded-2xl p-4 space-y-3">
        <div>
          <label class="block text-[11px] uppercase tracking-wider font-semibold text-inkLight mb-1.5">Pilih Unit Latihan</label>
          <select data-change-action="open-unit-quiz" class="w-full min-h-[44px] px-3.5 py-2.5 bg-ivory border border-hairline rounded-xl text-sm font-medium text-ink focus:outline-none focus:border-emeraldDeep">${unitOptions}</select>
        </div>
        <div class="flex items-center justify-between gap-3 pt-2.5 border-t border-hairline">
          <div class="text-xs">
            <span class="font-medium text-ink">Terjemahkan Semua Soal</span>
            <p class="text-[11px] text-inkLight">Tampilkan Bahasa Indonesia di bawah teks Arab</p>
          </div>
          <button data-action="toggle-translate-all" aria-label="Terjemahkan semua soal" class="w-12 h-7 rounded-full transition-colors p-1 shrink-0 ${
            state.translateAllQuiz ? 'bg-emeraldDeep' : 'bg-hairline'
          }">
            <span class="block w-5 h-5 rounded-full bg-white transition-transform ${
              state.translateAllQuiz ? 'translate-x-5' : 'translate-x-0'
            }"></span>
          </button>
        </div>
      </div>

      ${questionsHtml}

      ${
        stats.answered === stats.total && stats.total > 0
          ? `
        <div class="bg-paper border border-emeraldDeep/30 rounded-2xl p-5 text-center space-y-3">
          <p class="text-xs font-semibold uppercase tracking-wider text-goldMuted">Evaluasi Unit ${safeInt(u.unit_number)}</p>
          <p class="text-3xl font-bold text-emeraldDeep">Nilai ${Math.round((stats.correct / stats.total) * 100)}</p>
          <p class="text-xs sm:text-sm font-medium text-inkMuted">${safeInt(stats.correct)} / ${safeInt(stats.total)} Jawaban Benar</p>
          <div class="flex gap-2.5 pt-1">
            <button data-action="reset-unit-quiz" data-unit-id="${unitIdEsc}" class="flex-1 min-h-[44px] py-2.5 px-3.5 rounded-xl border border-hairline bg-ivory text-xs font-semibold text-ink hover:border-emeraldDeep">Ulangi Latihan</button>
            ${
              nextUid
                ? `<button data-action="open-unit-reader" data-unit-id="${escapeHtml(nextUid)}" data-page-idx="0" class="flex-1 min-h-[44px] py-2.5 px-3.5 rounded-xl bg-emeraldDeep text-white text-xs font-semibold hover:bg-emeraldHover">Lanjut Unit ${safeInt(u.unit_number) + 1}</button>`
                : ''
            }
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;
}
