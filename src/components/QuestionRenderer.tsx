import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, HelpCircle, RotateCcw, Send, X } from 'lucide-react';
import { KAHOOT_OPTION_COLORS } from '../data/themes';
import { FontSizeLevel, Question, TextDirection } from '../types';

export interface QuestionSubmissionResult {
  payload: unknown;
  isCorrect: boolean;
  partialRatio: number;
  needsManualReview?: boolean;
  correctSummaryText: string;
}

interface QuestionRendererProps {
  question: Question;
  parentPassageText?: string;
  direction: TextDirection;
  fontSize: FontSizeLevel;
  mode: 'play' | 'review';
  disabled?: boolean;
  hiddenOptionIds?: string[];
  showHint?: boolean;
  onSubmit: (result: QuestionSubmissionResult) => void;
}

const FONT_CLASS_MAP: Record<FontSizeLevel, { q: string; opt: string }> = {
  sm: { q: 'text-lg sm:text-xl', opt: 'text-base sm:text-lg' },
  md: { q: 'text-xl sm:text-2xl', opt: 'text-lg sm:text-xl' },
  lg: { q: 'text-2xl sm:text-3xl', opt: 'text-lg sm:text-2xl' },
  xl: { q: 'text-3xl sm:text-4xl', opt: 'text-xl sm:text-2xl' },
};

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const QuestionRenderer: React.FC<QuestionRendererProps> = ({
  question,
  parentPassageText,
  direction,
  fontSize,
  mode,
  disabled = false,
  hiddenOptionIds = [],
  showHint = false,
  onSubmit,
}) => {
  const sizes = FONT_CLASS_MAP[fontSize] || FONT_CLASS_MAP.lg;
  const isLocked = disabled || mode === 'review';

  // State לכל סוגי השאלות
  const [selectedMcIds, setSelectedMcIds] = useState<string[]>([]);
  const [textInput, setTextInput] = useState('');

  // Match
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});

  // Reorder
  const [reorderList, setReorderList] = useState<string[]>([]);

  // Drag & Drop (מחסן מילים)
  const [ddFilled, setDdFilled] = useState<Record<number, string>>({});
  const [ddSelectedWordIdx, setDdSelectedWordIdx] = useState<number | null>(null);

  // Categorize
  const [catAssigned, setCatAssigned] = useState<Record<string, string>>({}); // itemKey -> catId
  const [catSelectedItemKey, setCatSelectedItemKey] = useState<string | null>(null);

  const shuffledRightMatch = useMemo(
    () => shuffleArr((question.matchPairs || []).map((p) => p.right)),
    [question.id]
  );

  const ddTokens = useMemo(() => (question.dragDropText || '').split(/\s+/).filter(Boolean), [question.id, question.dragDropText]);
  const ddBlankSet = useMemo(() => new Set(question.dragDropWordIndices || []), [question.id, question.dragDropWordIndices]);
  const ddWordBank = useMemo(() => {
    const words = (question.dragDropWordIndices || [])
      .filter((idx) => ddTokens[idx] !== undefined)
      .map((idx, k) => ({ key: `${idx}_${k}`, word: ddTokens[idx] }));
    return shuffleArr(words);
  }, [question.id, ddTokens]);

  const catAllItems = useMemo(() => {
    const list: { key: string; text: string; correctCatId: string }[] = [];
    (question.categories || []).forEach((c) => {
      c.items.forEach((txt, idx) => {
        list.push({ key: `${c.id}_${idx}_${txt}`, text: txt, correctCatId: c.id });
      });
    });
    return shuffleArr(list);
  }, [question.id]);

  useEffect(() => {
    setSelectedMcIds([]);
    setTextInput('');
    setActiveLeftId(null);
    setMatchedPairs({});
    setDdFilled({});
    setDdSelectedWordIdx(null);
    setCatAssigned({});
    setCatSelectedItemKey(null);
    if (question.type === 'reorder') {
      const items = question.reorderItems || [];
      let shuf = shuffleArr(items);
      if (items.length > 1 && shuf.every((v, i) => v === items[i])) {
        shuf = [...items.slice(1), items[0]];
      }
      setReorderList(shuf);
    }
  }, [question.id]);

  const renderQuestionPrompt = () => {
    if (question.type === 'fill_blank' && question.questionText.includes('___')) {
      const parts = question.questionText.split('___');
      return (
        <div className={`font-bold tashkeel-safe ${sizes.q}`}>
          {parts.map((part, idx) => (
            <React.Fragment key={idx}>
              <span>{part}</span>
              {idx < parts.length - 1 && (
                <span className="inline-block min-w-[90px] mx-1.5 px-3 py-0.5 rounded-xl border-2 border-dashed border-indigo-500 bg-indigo-50 text-indigo-800 text-center">
                  {textInput || '_____'}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }
    return <h2 className={`font-extrabold tashkeel-safe leading-relaxed ${sizes.q}`}>{question.questionText}</h2>;
  };

  // חישוב תשובות לכל סוג
  const handleMcClick = (optId: string) => {
    if (isLocked) return;
    const opts = question.options || [];
    if (!question.multiSelect) {
      setSelectedMcIds([optId]);
      const chosen = opts.find((o) => o.id === optId);
      const correctTexts = opts.filter((o) => o.isCorrect).map((o) => o.text).join(' | ');
      onSubmit({
        payload: { selectedIds: [optId] },
        isCorrect: !!chosen?.isCorrect,
        partialRatio: chosen?.isCorrect ? 1 : 0,
        correctSummaryText: correctTexts,
      });
    } else {
      setSelectedMcIds((prev) =>
        prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId]
      );
    }
  };

  const submitMultiMc = () => {
    const opts = question.options || [];
    const correctIds = new Set(opts.filter((o) => o.isCorrect).map((o) => o.id));
    let hits = 0;
    let wrong = 0;
    selectedMcIds.forEach((id) => {
      if (correctIds.has(id)) hits++;
      else wrong++;
    });
    const ratio = Math.max(0, (hits - wrong) / Math.max(1, correctIds.size));
    const isCorrect = hits === correctIds.size && wrong === 0;
    onSubmit({
      payload: { selectedIds: selectedMcIds },
      isCorrect,
      partialRatio: ratio,
      correctSummaryText: opts.filter((o) => o.isCorrect).map((o) => o.text).join(' , '),
    });
  };

  const submitTextAnswer = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isLocked || !textInput.trim()) return;
    const normalized = textInput.trim().toLowerCase();

    if (question.type === 'fill_blank') {
      const accepted = (question.blankAnswers || []).map((a) => a.trim().toLowerCase());
      const ok = accepted.includes(normalized);
      onSubmit({
        payload: { text: textInput.trim() },
        isCorrect: ok,
        partialRatio: ok ? 1 : 0,
        correctSummaryText: (question.blankAnswers || []).join(' / '),
      });
    } else if (question.type === 'open_ended') {
      const accepted = (question.openAcceptedAnswers || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
      const matched = accepted.length > 0 && accepted.some((a) => normalized === a || normalized.includes(a));
      onSubmit({
        payload: { text: textInput.trim() },
        isCorrect: matched,
        partialRatio: matched ? 1 : 0,
        needsManualReview: !matched,
        correctSummaryText: (question.openAcceptedAnswers || []).join(' / ') || 'בבדיקת מורה',
      });
    }
  };

  const handleTrueFalse = (val: boolean) => {
    if (isLocked) return;
    const expected = !!question.trueFalseAnswer;
    const ok = val === expected;
    onSubmit({
      payload: { value: val },
      isCorrect: ok,
      partialRatio: ok ? 1 : 0,
      correctSummaryText: expected ? 'נכון / אמת' : 'לא נכון / שקר',
    });
  };

  const submitMatch = () => {
    const pairs = question.matchPairs || [];
    if (!pairs.length) return;
    let hits = 0;
    pairs.forEach((p) => {
      if (matchedPairs[p.id] === p.right) hits++;
    });
    const ratio = hits / pairs.length;
    onSubmit({
      payload: { matchedPairs },
      isCorrect: hits === pairs.length,
      partialRatio: ratio,
      correctSummaryText: pairs.map((p) => `${p.left} ↔ ${p.right}`).join(' | '),
    });
  };

  const moveReorder = (idx: number, dir: -1 | 1) => {
    if (isLocked) return;
    const target = idx + dir;
    if (target < 0 || target >= reorderList.length) return;
    const next = [...reorderList];
    [next[idx], next[target]] = [next[target], next[idx]];
    setReorderList(next);
  };

  const submitReorder = () => {
    const expected = question.reorderItems || [];
    if (!expected.length) return;
    let hits = 0;
    expected.forEach((item, i) => {
      if (reorderList[i] === item) hits++;
    });
    const ratio = hits / expected.length;
    onSubmit({
      payload: { order: reorderList },
      isCorrect: hits === expected.length,
      partialRatio: ratio,
      correctSummaryText: expected.join(' → '),
    });
  };

  const submitDragDrop = () => {
    const indices = question.dragDropWordIndices || [];
    if (!indices.length) return;
    let hits = 0;
    indices.forEach((tokIdx) => {
      if ((ddFilled[tokIdx] || '').trim() === (ddTokens[tokIdx] || '').trim()) hits++;
    });
    const ratio = hits / indices.length;
    onSubmit({
      payload: { ddFilled },
      isCorrect: hits === indices.length,
      partialRatio: ratio,
      correctSummaryText: indices.map((i) => ddTokens[i]).join(' , '),
    });
  };

  const submitCategorize = () => {
    if (!catAllItems.length) return;
    let hits = 0;
    catAllItems.forEach((item) => {
      if (catAssigned[item.key] === item.correctCatId) hits++;
    });
    const ratio = hits / catAllItems.length;
    onSubmit({
      payload: { catAssigned },
      isCorrect: hits === catAllItems.length,
      partialRatio: ratio,
      correctSummaryText: (question.categories || []).map((c) => `${c.name}: ${c.items.join(', ')}`).join(' | '),
    });
  };

  return (
    <div dir={direction} className="w-full flex flex-col gap-3">
      {/* קטע קריאה (לשאלות Passage) - גלילה עדינה רק בתוך הקטע במובייל */}
      {parentPassageText && (
        <div className="bg-amber-50/95 text-slate-900 border-2 border-amber-300 rounded-2xl p-3 sm:p-4 max-h-[24dvh] sm:max-h-[30vh] overflow-y-auto shadow-inner">
          <div className="text-xs font-bold text-amber-800 mb-1">קטע קריאה:</div>
          <p className="tashkeel-safe text-base sm:text-lg whitespace-pre-line">{parentPassageText}</p>
        </div>
      )}

      {/* כותרת השאלה + תמונה אופציונלית */}
      <div className="flex flex-col sm:flex-row items-center gap-3 justify-between">
        <div className="flex-1 w-full">{renderQuestionPrompt()}</div>
        {question.imageUrl && (
          <img
            src={question.imageUrl}
            alt="תמונת שאלה"
            className="max-h-32 sm:max-h-44 max-w-full rounded-2xl object-contain border border-slate-200 bg-white p-1 shadow"
          />
        )}
      </div>

      {/* רמז אם הופעל */}
      {showHint && question.hint && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 text-sm font-semibold tashkeel-safe">
          <HelpCircle className="w-4 h-4 shrink-0 text-amber-700" />
          <span>רמז: {question.hint}</span>
        </div>
      )}

      {/* 01. שאלת רב ברירה */}
      {question.type === 'mc' && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(question.options || []).map((opt, idx) => {
              if (hiddenOptionIds.includes(opt.id)) {
                return (
                  <div
                    key={opt.id}
                    className="rounded-2xl border-2 border-dashed border-slate-300/60 bg-slate-200/30 p-3 opacity-35 flex items-center justify-center text-sm font-bold"
                  >
                    הוסר ע״י 50/50
                  </div>
                );
              }
              const palette = KAHOOT_OPTION_COLORS[idx % KAHOOT_OPTION_COLORS.length];
              const isSelected = selectedMcIds.includes(opt.id);
              const reviewClass =
                mode === 'review'
                  ? opt.isCorrect
                    ? 'ring-4 ring-emerald-300 brightness-110'
                    : 'opacity-65'
                  : isSelected
                  ? 'ring-4 ring-white scale-[1.01]'
                  : '';

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleMcClick(opt.id)}
                  className={`flex items-center justify-between gap-3 px-4 py-3 sm:py-4 rounded-2xl border-b-4 font-bold shadow-md transition-all active:translate-y-0.5 ${palette.bg} ${palette.text} ${reviewClass}`}
                >
                  <div className="flex items-center gap-3 text-start">
                    <span className="w-8 h-8 rounded-lg bg-black/20 flex items-center justify-center text-sm shrink-0">
                      {palette.shape}
                    </span>
                    <span className={`tashkeel-safe ${sizes.opt}`}>{opt.text}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {opt.imageUrl && (
                      <img src={opt.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover bg-white" />
                    )}
                    {question.multiSelect && isSelected && <Check className="w-6 h-6" />}
                  </div>
                </button>
              );
            })}
          </div>
          {question.multiSelect && !isLocked && (
            <button
              type="button"
              onClick={submitMultiMc}
              disabled={selectedMcIds.length === 0}
              className="self-center px-8 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-extrabold shadow-lg flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>שלח בחירה ({selectedMcIds.length})</span>
            </button>
          )}
        </div>
      )}

      {/* 02 & 04. השלמת חסר ושאלה פתוחה */}
      {(question.type === 'fill_blank' || question.type === 'open_ended') && (
        <form onSubmit={submitTextAnswer} className="flex flex-col gap-2.5">
          {question.type === 'open_ended' ? (
            <textarea
              rows={3}
              disabled={isLocked}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="הקלד את תשובתך כאן..."
              className={`w-full rounded-2xl border-2 border-slate-300 bg-white text-slate-900 p-3 focus:border-indigo-500 focus:outline-none tashkeel-safe ${sizes.opt}`}
            />
          ) : (
            <input
              type="text"
              disabled={isLocked}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="השלם את המילה / הביטוי..."
              className={`w-full rounded-2xl border-2 border-slate-300 bg-white text-slate-900 px-4 py-3 focus:border-indigo-500 focus:outline-none tashkeel-safe ${sizes.opt}`}
            />
          )}
          {!isLocked && (
            <button
              type="submit"
              disabled={!textInput.trim()}
              className="self-center px-8 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow-lg flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>שלח תשובה</span>
            </button>
          )}
        </form>
      )}

      {/* 03. אמת / שקר */}
      {question.type === 'true_false' && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isLocked}
            onClick={() => handleTrueFalse(true)}
            className={`py-5 px-4 rounded-2xl border-b-4 bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white font-extrabold flex items-center justify-center gap-2 shadow-lg ${sizes.opt} ${
              mode === 'review' && question.trueFalseAnswer === true ? 'ring-4 ring-yellow-300' : ''
            }`}
          >
            <Check className="w-6 h-6" />
            <span>נכון (אמת)</span>
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() => handleTrueFalse(false)}
            className={`py-5 px-4 rounded-2xl border-b-4 bg-rose-600 hover:bg-rose-500 border-rose-800 text-white font-extrabold flex items-center justify-center gap-2 shadow-lg ${sizes.opt} ${
              mode === 'review' && question.trueFalseAnswer === false ? 'ring-4 ring-yellow-300' : ''
            }`}
          >
            <X className="w-6 h-6" />
            <span>לא נכון (שקר)</span>
          </button>
        </div>
      )}

      {/* 06. התאמה (Match) */}
      {question.type === 'match' && (
        <div className="flex flex-col gap-3">
          <div className="text-xs sm:text-sm font-semibold opacity-80">
            לחץ על מושג מימין ואז על ההתאמה שלו משמאל:
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              {(question.matchPairs || []).map((pair, idx) => {
                const chosenRight = matchedPairs[pair.id];
                const isSelected = activeLeftId === pair.id;
                return (
                  <button
                    key={pair.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setActiveLeftId(pair.id)}
                    className={`p-2.5 sm:p-3 rounded-xl border-2 text-start font-bold transition-all tashkeel-safe ${
                      isSelected
                        ? 'border-amber-500 bg-amber-100 text-slate-900 scale-[1.02]'
                        : chosenRight
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-950'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  >
                    <div className="text-xs opacity-60">#{idx + 1}</div>
                    <div>{pair.left}</div>
                    {chosenRight && (
                      <div className="mt-1 text-xs px-2 py-0.5 rounded bg-indigo-600 text-white inline-block">
                        ↔ {chosenRight}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-2">
              {shuffledRightMatch.map((rightText, idx) => {
                const usedBy = Object.entries(matchedPairs).find(([, v]) => v === rightText)?.[0];
                return (
                  <button
                    key={`${rightText}_${idx}`}
                    type="button"
                    disabled={isLocked || !activeLeftId}
                    onClick={() => {
                      if (!activeLeftId) return;
                      setMatchedPairs((prev) => ({ ...prev, [activeLeftId]: rightText }));
                      setActiveLeftId(null);
                    }}
                    className={`p-2.5 sm:p-3 rounded-xl border-2 text-start font-bold transition-all tashkeel-safe ${
                      usedBy
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                        : activeLeftId
                        ? 'border-blue-400 bg-blue-50 text-slate-900 hover:bg-blue-100'
                        : 'border-slate-300 bg-white text-slate-800 opacity-85'
                    }`}
                  >
                    {rightText}
                  </button>
                );
              })}
            </div>
          </div>
          {!isLocked && (
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setMatchedPairs({})}
                className="px-4 py-2.5 rounded-xl bg-slate-200 text-slate-800 font-bold flex items-center gap-1"
              >
                <RotateCcw className="w-4 h-4" /> נקה
              </button>
              <button
                type="button"
                onClick={submitMatch}
                disabled={Object.keys(matchedPairs).length === 0}
                className="px-8 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow"
              >
                שלח התאמות ({Object.keys(matchedPairs).length}/{(question.matchPairs || []).length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* 07. סידור מחדש (Reorder) */}
      {question.type === 'reorder' && (
        <div className="flex flex-col gap-2">
          {reorderList.map((item, idx) => (
            <div
              key={`${item}_${idx}`}
              className="flex items-center justify-between gap-2 bg-white text-slate-900 border-2 border-slate-300 rounded-xl px-3 py-2 shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-800 font-extrabold flex items-center justify-center text-sm">
                  {idx + 1}
                </span>
                <span className={`font-bold tashkeel-safe ${sizes.opt}`}>{item}</span>
              </div>
              {!isLocked && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveReorder(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveReorder(idx, 1)}
                    disabled={idx === reorderList.length - 1}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
          {!isLocked && (
            <button
              type="button"
              onClick={submitReorder}
              className="self-center mt-1 px-8 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold shadow"
            >
              שלח סדר
            </button>
          )}
        </div>
      )}

      {/* 08. גרירה והשלמה ממחסן מילים (Drag & Drop) */}
      {question.type === 'drag_drop' && (
        <div className="flex flex-col gap-3">
          <div className="p-3 sm:p-4 rounded-2xl bg-white text-slate-900 border-2 border-slate-300 leading-loose flex flex-wrap items-center gap-1.5 tashkeel-safe">
            {ddTokens.map((tok, idx) => {
              if (!ddBlankSet.has(idx)) {
                return (
                  <span key={idx} className={`font-semibold ${sizes.opt}`}>
                    {tok}
                  </span>
                );
              }
              const filledWord = ddFilled[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isLocked}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const w = e.dataTransfer.getData('text/plain');
                    if (w && !isLocked) setDdFilled((p) => ({ ...p, [idx]: w }));
                  }}
                  onClick={() => {
                    if (filledWord) {
                      setDdFilled((p) => {
                        const next = { ...p };
                        delete next[idx];
                        return next;
                      });
                    } else if (ddSelectedWordIdx !== null) {
                      const chosen = ddWordBank[ddSelectedWordIdx]?.word;
                      if (chosen) {
                        setDdFilled((p) => ({ ...p, [idx]: chosen }));
                        setDdSelectedWordIdx(null);
                      }
                    }
                  }}
                  className={`min-w-[84px] px-3 py-1 rounded-xl border-2 font-bold transition-all ${
                    filledWord
                      ? 'bg-indigo-600 text-white border-indigo-700'
                      : 'bg-amber-50 text-amber-800 border-dashed border-amber-500'
                  }`}
                >
                  {filledWord || '___'}
                </button>
              );
            })}
          </div>

          {!isLocked && (
            <>
              <div className="p-2.5 rounded-2xl bg-slate-100/90 border border-slate-300 flex flex-wrap gap-2 justify-center">
                <span className="text-xs font-bold text-slate-600 w-full text-center">
                  מחסן מילים (גרור או לחץ על מילה ואז על מקום ריק):
                </span>
                {ddWordBank.map((item, bIdx) => {
                  const usedCount = Object.values(ddFilled).filter((w) => w === item.word).length;
                  const totalOccurrences = ddWordBank.filter((x) => x.word === item.word).length;
                  const isUsedUp = usedCount >= totalOccurrences;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      draggable={!isUsedUp}
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', item.word)}
                      onClick={() => {
                        if (isUsedUp) return;
                        // שיבוץ מהיר אוטומטי במקום הריק הראשון או בחירה
                        const firstEmpty = (question.dragDropWordIndices || []).find((i) => !ddFilled[i]);
                        if (firstEmpty !== undefined && ddSelectedWordIdx === null) {
                          setDdFilled((p) => ({ ...p, [firstEmpty]: item.word }));
                        } else {
                          setDdSelectedWordIdx(bIdx);
                        }
                      }}
                      disabled={isUsedUp}
                      className={`px-3 py-1.5 rounded-xl font-bold border-2 tashkeel-safe transition-all ${
                        isUsedUp
                          ? 'opacity-30 bg-slate-200 text-slate-500 border-slate-300'
                          : ddSelectedWordIdx === bIdx
                          ? 'bg-amber-400 text-slate-950 border-amber-600 scale-105'
                          : 'bg-white text-slate-900 border-indigo-300 hover:border-indigo-500 shadow-sm'
                      }`}
                    >
                      {item.word}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={submitDragDrop}
                disabled={Object.keys(ddFilled).length === 0}
                className="self-center px-8 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow"
              >
                שלח השלמה
              </button>
            </>
          )}
        </div>
      )}

      {/* 09. מיון פריטים (Categorize) */}
      {question.type === 'categorize' && (
        <div className="flex flex-col gap-3">
          {!isLocked && (
            <div className="p-2.5 rounded-2xl bg-slate-100/95 border border-slate-300 flex flex-wrap gap-2 justify-center">
              <span className="text-xs font-bold text-slate-600 w-full text-center">
                בחר פריט ממחסן המילים ואז לחץ על העמודה המתאימה:
              </span>
              {catAllItems
                .filter((it) => !catAssigned[it.key])
                .map((it) => (
                  <button
                    key={it.key}
                    type="button"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', it.key)}
                    onClick={() => setCatSelectedItemKey(it.key)}
                    className={`px-3 py-1.5 rounded-xl font-bold border-2 tashkeel-safe ${
                      catSelectedItemKey === it.key
                        ? 'bg-amber-400 text-slate-950 border-amber-600 scale-105'
                        : 'bg-white text-slate-900 border-indigo-300 shadow-sm'
                    }`}
                  >
                    {it.text}
                  </button>
                ))}
            </div>
          )}

          <div
            className="grid gap-2.5"
            style={{ gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, (question.categories || []).length))}, minmax(0, 1fr))` }}
          >
            {(question.categories || []).map((cat) => {
              const itemsHere = catAllItems.filter((it) => catAssigned[it.key] === cat.id);
              return (
                <div
                  key={cat.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const key = e.dataTransfer.getData('text/plain');
                    if (key && !isLocked) setCatAssigned((p) => ({ ...p, [key]: cat.id }));
                  }}
                  onClick={() => {
                    if (catSelectedItemKey && !isLocked) {
                      setCatAssigned((p) => ({ ...p, [catSelectedItemKey]: cat.id }));
                      setCatSelectedItemKey(null);
                    }
                  }}
                  className={`rounded-2xl border-2 p-2.5 min-h-[110px] flex flex-col gap-1.5 transition-all cursor-pointer ${
                    catSelectedItemKey ? 'border-amber-500 bg-amber-50/90' : 'border-slate-300 bg-white/95'
                  } text-slate-900`}
                >
                  <div className="font-extrabold text-center pb-1 border-b border-slate-200 tashkeel-safe text-sm sm:text-base">
                    {cat.name}
                  </div>
                  <div className="flex flex-wrap gap-1.5 justify-center">
                    {itemsHere.map((it) => (
                      <button
                        key={it.key}
                        type="button"
                        disabled={isLocked}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isLocked) return;
                          setCatAssigned((p) => {
                            const next = { ...p };
                            delete next[it.key];
                            return next;
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-sm font-bold tashkeel-safe"
                        title="לחץ להחזרה למחסן"
                      >
                        {it.text}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {!isLocked && (
            <button
              type="button"
              onClick={submitCategorize}
              disabled={Object.keys(catAssigned).length === 0}
              className="self-center px-8 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow"
            >
              שלח מיון ({Object.keys(catAssigned).length}/{catAllItems.length})
            </button>
          )}
        </div>
      )}
    </div>
  );
};
