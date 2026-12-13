import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCircle2, HelpCircle, RotateCcw, Send, X } from 'lucide-react';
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
  sm: { q: 'text-base sm:text-xl', opt: 'text-sm sm:text-base' },
  md: { q: 'text-lg sm:text-2xl', opt: 'text-base sm:text-lg' },
  lg: { q: 'text-xl sm:text-3xl', opt: 'text-base sm:text-xl' },
  xl: { q: 'text-2xl sm:text-4xl', opt: 'text-lg sm:text-2xl' },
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
  const baseSizes = FONT_CLASS_MAP[fontSize] || FONT_CLASS_MAP.lg;
  const isLocked = disabled || mode === 'review';

  // התאמה אוטומטית של גודל פונט כשהטקסט או התשובות ארוכים כדי למנוע גלילה בסלולר
  const maxOptLen = useMemo(() => {
    const opts = question.options || [];
    return opts.reduce((m, o) => Math.max(m, o.text.length), 0);
  }, [question.id, question.options]);

  const isLongQuestion = question.questionText.length > 90 || !!parentPassageText;
  const isLongOptions = maxOptLen > 32 || (question.options?.length || 0) >= 5;

  const qFontClass = isLongQuestion ? 'text-base sm:text-2xl' : baseSizes.q;
  const optFontClass = isLongOptions ? 'text-sm sm:text-lg' : baseSizes.opt;

  const [selectedMcIds, setSelectedMcIds] = useState<string[]>([]);
  const [textInput, setTextInput] = useState('');
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [reorderList, setReorderList] = useState<string[]>([]);
  const [ddFilled, setDdFilled] = useState<Record<number, string>>({});
  const [ddSelectedWordIdx, setDdSelectedWordIdx] = useState<number | null>(null);
  const [catAssigned, setCatAssigned] = useState<Record<string, string>>({});
  const [catSelectedItemKey, setCatSelectedItemKey] = useState<string | null>(null);

  const shuffledRightMatch = useMemo(
    () => shuffleArr((question.matchPairs || []).map((p) => p.right)),
    [question.id]
  );

  const ddTokens = useMemo(
    () => (question.dragDropText || '').split(/\s+/).filter(Boolean),
    [question.id, question.dragDropText]
  );
  const ddBlankSet = useMemo(
    () => new Set(question.dragDropWordIndices || []),
    [question.id, question.dragDropWordIndices]
  );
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

  const correctAnswerSummary = useMemo(() => {
    switch (question.type) {
      case 'mc':
        return (question.options || []).filter((o) => o.isCorrect).map((o) => o.text).join(' | ');
      case 'fill_blank':
        return (question.blankAnswers || []).filter(Boolean).join(' / ');
      case 'true_false':
        return question.trueFalseAnswer ? 'נכון (אמת)' : 'לא נכון (שקר)';
      case 'open_ended':
        return (question.openAcceptedAnswers || []).filter(Boolean).join(' / ') || 'נבדק ע״י המורה';
      case 'match':
        return (question.matchPairs || []).map((p) => `${p.left} ↔ ${p.right}`).join(' | ');
      case 'reorder':
        return (question.reorderItems || []).join(' → ');
      case 'drag_drop':
        return (question.dragDropWordIndices || []).map((i) => ddTokens[i]).filter(Boolean).join(' , ');
      case 'categorize':
        return (question.categories || []).map((c) => `${c.name}: ${c.items.join(', ')}`).join(' | ');
      default:
        return '';
    }
  }, [question, ddTokens]);

  const renderQuestionPrompt = () => {
    if (question.type === 'fill_blank' && question.questionText.includes('___')) {
      const parts = question.questionText.split('___');
      const previewFill =
        mode === 'review' ? (question.blankAnswers || [])[0] || '_____' : textInput || '_____';
      return (
        <div className={`font-bold tashkeel-safe ${qFontClass}`}>
          {parts.map((part, idx) => (
            <React.Fragment key={idx}>
              <span>{part}</span>
              {idx < parts.length - 1 && (
                <span
                  className={`inline-block min-w-[75px] mx-1 px-2.5 py-0.5 rounded-xl border-2 text-center ${
                    mode === 'review'
                      ? 'border-emerald-500 bg-emerald-100 text-emerald-900'
                      : 'border-dashed border-indigo-500 bg-indigo-50 text-indigo-800'
                  }`}
                >
                  {previewFill}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }
    return <h2 className={`font-extrabold tashkeel-safe leading-snug ${qFontClass}`}>{question.questionText}</h2>;
  };

  const handleMcClick = (optId: string) => {
    if (isLocked) return;
    const opts = question.options || [];
    if (!question.multiSelect) {
      setSelectedMcIds([optId]);
      const chosen = opts.find((o) => o.id === optId);
      onSubmit({
        payload: { selectedIds: [optId] },
        isCorrect: !!chosen?.isCorrect,
        partialRatio: chosen?.isCorrect ? 1 : 0,
        correctSummaryText: correctAnswerSummary,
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
      correctSummaryText: correctAnswerSummary,
    });
  };

  const submitTextAnswer = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isLocked || !textInput.trim()) return;
    const normalized = textInput.trim().toLowerCase();

    if (question.type === 'fill_blank') {
      const accepted = (question.blankAnswers || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
      const ok = accepted.includes(normalized);
      onSubmit({
        payload: { text: textInput.trim() },
        isCorrect: ok,
        partialRatio: ok ? 1 : 0,
        correctSummaryText: correctAnswerSummary,
      });
    } else if (question.type === 'open_ended') {
      const accepted = (question.openAcceptedAnswers || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
      const matched = accepted.length > 0 && accepted.some((a) => normalized === a || normalized.includes(a));
      onSubmit({
        payload: { text: textInput.trim() },
        isCorrect: matched,
        partialRatio: matched ? 1 : 0,
        needsManualReview: !matched,
        correctSummaryText: correctAnswerSummary,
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
      correctSummaryText: correctAnswerSummary,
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
      correctSummaryText: correctAnswerSummary,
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
      correctSummaryText: correctAnswerSummary,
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
      correctSummaryText: correctAnswerSummary,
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
      correctSummaryText: correctAnswerSummary,
    });
  };

  return (
    <div dir={direction} className="w-full min-w-0 flex flex-col gap-2 sm:gap-3">
      {/* קטע קריאה - גלילה עדינה רק בתוך הקטע עצמו במובייל */}
      {parentPassageText && (
        <div className="bg-amber-50/95 text-slate-900 border-2 border-amber-300 rounded-2xl p-2.5 sm:p-4 max-h-[20dvh] sm:max-h-[28vh] overflow-y-auto shadow-inner">
          <div className="text-[11px] font-bold text-amber-800 mb-0.5">קטע קריאה:</div>
          <p className="tashkeel-safe text-sm sm:text-lg whitespace-pre-line">{parentPassageText}</p>
        </div>
      )}

      {/* השאלה + תמונה */}
      <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 justify-between min-w-0">
        <div className="flex-1 w-full min-w-0">{renderQuestionPrompt()}</div>
        {question.imageUrl && (
          <img
            src={question.imageUrl}
            alt=""
            className="max-h-24 sm:max-h-40 max-w-full rounded-2xl object-contain border border-slate-200 bg-white p-1 shadow shrink-0"
          />
        )}
      </div>

      {/* רמז */}
      {showHint && question.hint && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 text-xs sm:text-sm font-semibold tashkeel-safe">
          <HelpCircle className="w-4 h-4 shrink-0 text-amber-700" />
          <span>רמז: {question.hint}</span>
        </div>
      )}

      {/* 01. רב ברירה */}
      {question.type === 'mc' && (
        <div className="flex flex-col gap-2 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(question.options || []).map((opt, idx) => {
              if (hiddenOptionIds.includes(opt.id)) {
                return (
                  <div
                    key={opt.id}
                    className="rounded-xl border-2 border-dashed border-slate-300/60 bg-slate-200/30 p-2.5 opacity-35 flex items-center justify-center text-xs font-bold"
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
                    : 'opacity-45'
                  : isSelected
                  ? 'ring-4 ring-white scale-[1.01]'
                  : '';

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleMcClick(opt.id)}
                  className={`min-w-0 flex items-center justify-between gap-2 px-3 py-2 sm:py-3.5 rounded-xl sm:rounded-2xl border-b-4 font-bold shadow-md transition-all active:translate-y-0.5 ${palette.bg} ${palette.text} ${reviewClass}`}
                >
                  <div className="flex items-center gap-2 text-start min-w-0 flex-1">
                    <span className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center text-xs shrink-0">
                      {palette.shape}
                    </span>
                    <span className={`tashkeel-safe min-w-0 ${optFontClass}`}>{opt.text}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {opt.imageUrl && (
                      <img src={opt.imageUrl} alt="" className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg object-cover bg-white" />
                    )}
                    {mode === 'review' && opt.isCorrect && <CheckCircle2 className="w-5 h-5" />}
                    {mode === 'play' && question.multiSelect && isSelected && <Check className="w-5 h-5" />}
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
              className="self-center px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-extrabold shadow-lg flex items-center gap-2 text-sm sm:text-base"
            >
              <Send className="w-4 h-4" />
              <span>שליחת בחירה ({selectedMcIds.length})</span>
            </button>
          )}
        </div>
      )}

      {/* 02 & 04. השלמת חסר ושאלה פתוחה */}
      {(question.type === 'fill_blank' || question.type === 'open_ended') && (
        <form onSubmit={submitTextAnswer} className="flex flex-col gap-2">
          {!isLocked && (
            <>
              {question.type === 'open_ended' ? (
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="יש להקליד את התשובה כאן..."
                  className={`w-full rounded-xl border-2 border-slate-300 bg-white text-slate-900 p-2.5 focus:border-indigo-500 focus:outline-none tashkeel-safe ${optFontClass}`}
                />
              ) : (
                <input
                  type="text"
                  disabled={isLocked}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="השלמת המילה / הביטוי..."
                  className={`w-full rounded-xl border-2 border-slate-300 bg-white text-slate-900 px-3.5 py-2.5 focus:border-indigo-500 focus:outline-none tashkeel-safe ${optFontClass}`}
                />
              )}
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="self-center px-7 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow-lg flex items-center gap-2 text-sm sm:text-base"
              >
                <Send className="w-4 h-4" />
                <span>שליחת תשובה</span>
              </button>
            </>
          )}
        </form>
      )}

      {/* 03. אמת / שקר */}
      {question.type === 'true_false' && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isLocked}
            onClick={() => handleTrueFalse(true)}
            className={`py-4 px-3 rounded-2xl border-b-4 bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white font-extrabold flex items-center justify-center gap-2 shadow-lg ${optFontClass} ${
              mode === 'review' ? (question.trueFalseAnswer ? 'ring-4 ring-yellow-300' : 'opacity-45') : ''
            }`}
          >
            <Check className="w-5 h-5" />
            <span>נכון (אמת)</span>
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() => handleTrueFalse(false)}
            className={`py-4 px-3 rounded-2xl border-b-4 bg-rose-600 hover:bg-rose-500 border-rose-800 text-white font-extrabold flex items-center justify-center gap-2 shadow-lg ${optFontClass} ${
              mode === 'review' ? (!question.trueFalseAnswer ? 'ring-4 ring-yellow-300' : 'opacity-45') : ''
            }`}
          >
            <X className="w-5 h-5" />
            <span>לא נכון (שקר)</span>
          </button>
        </div>
      )}

      {/* 06. התאמה */}
      {question.type === 'match' && (
        <div className="flex flex-col gap-2">
          <div className="text-xs font-semibold opacity-80">
            יש לבחור מושג מימין ואז את ההתאמה שלו משמאל:
          </div>
          <div className="grid grid-cols-2 gap-2 max-h-[38dvh] overflow-y-auto pr-0.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              {(question.matchPairs || []).map((pair, idx) => {
                const chosenRight = matchedPairs[pair.id];
                const isSelected = activeLeftId === pair.id;
                return (
                  <button
                    key={pair.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setActiveLeftId(pair.id)}
                    className={`p-2 rounded-xl border-2 text-start font-bold transition-all tashkeel-safe text-xs sm:text-sm ${
                      isSelected
                        ? 'border-amber-500 bg-amber-100 text-slate-900'
                        : chosenRight
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-950'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  >
                    <span className="opacity-55 mr-1">#{idx + 1}</span>
                    <span>{pair.left}</span>
                    {chosenRight && (
                      <div className="mt-0.5 text-[11px] px-1.5 py-0.5 rounded bg-indigo-600 text-white inline-block">
                        ↔ {chosenRight}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-1.5 min-w-0">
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
                    className={`p-2 rounded-xl border-2 text-start font-bold transition-all tashkeel-safe text-xs sm:text-sm ${
                      usedBy
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                        : activeLeftId
                        ? 'border-blue-400 bg-blue-50 text-slate-900'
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
                className="px-3 py-2 rounded-xl bg-slate-200 text-slate-800 font-bold flex items-center gap-1 text-xs sm:text-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" /> ניקוי
              </button>
              <button
                type="button"
                onClick={submitMatch}
                disabled={Object.keys(matchedPairs).length === 0}
                className="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow text-xs sm:text-sm"
              >
                שליחת התאמות ({Object.keys(matchedPairs).length}/{(question.matchPairs || []).length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* 07. סידור מחדש */}
      {question.type === 'reorder' && (
        <div className="flex flex-col gap-1.5">
          {reorderList.map((item, idx) => (
            <div
              key={`${item}_${idx}`}
              className="flex items-center justify-between gap-2 bg-white text-slate-900 border-2 border-slate-300 rounded-xl px-3 py-1.5 shadow-sm"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-800 font-extrabold flex items-center justify-center text-xs shrink-0">
                  {idx + 1}
                </span>
                <span className={`font-bold tashkeel-safe ${optFontClass}`}>{item}</span>
              </div>
              {!isLocked && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveReorder(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-indigo-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveReorder(idx, 1)}
                    disabled={idx === reorderList.length - 1}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-indigo-100 disabled:opacity-30"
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
              className="self-center mt-1 px-7 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold shadow text-sm sm:text-base"
            >
              שליחת סדר
            </button>
          )}
        </div>
      )}

      {/* 08. גרירה והשלמה ממחסן מילים */}
      {question.type === 'drag_drop' && (
        <div className="flex flex-col gap-2">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-white text-slate-900 border-2 border-slate-300 leading-relaxed flex flex-wrap items-center gap-1.5 tashkeel-safe">
            {ddTokens.map((tok, idx) => {
              if (!ddBlankSet.has(idx)) {
                return (
                  <span key={idx} className={`font-semibold ${optFontClass}`}>
                    {tok}
                  </span>
                );
              }
              const filledWord = mode === 'review' ? tok : ddFilled[idx];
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
                    if (ddFilled[idx]) {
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
                  className={`min-w-[70px] px-2.5 py-0.5 rounded-lg border-2 font-bold transition-all text-sm sm:text-base ${
                    mode === 'review'
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : filledWord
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
              <div className="p-2 rounded-xl bg-slate-100/90 border border-slate-300 flex flex-wrap gap-1.5 justify-center">
                <span className="text-[11px] font-bold text-slate-600 w-full text-center">
                  מחסן מילים (לחיצה או גרירה למקום הריק):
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
                        const firstEmpty = (question.dragDropWordIndices || []).find((i) => !ddFilled[i]);
                        if (firstEmpty !== undefined && ddSelectedWordIdx === null) {
                          setDdFilled((p) => ({ ...p, [firstEmpty]: item.word }));
                        } else {
                          setDdSelectedWordIdx(bIdx);
                        }
                      }}
                      disabled={isUsedUp}
                      className={`px-2.5 py-1 rounded-lg font-bold border-2 text-sm tashkeel-safe transition-all ${
                        isUsedUp
                          ? 'opacity-30 bg-slate-200 text-slate-500 border-slate-300'
                          : ddSelectedWordIdx === bIdx
                          ? 'bg-amber-400 text-slate-950 border-amber-600 scale-105'
                          : 'bg-white text-slate-900 border-indigo-300'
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
                className="self-center px-7 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow text-sm"
              >
                שליחת השלמה
              </button>
            </>
          )}
        </div>
      )}

      {/* 09. מיון פריטים */}
      {question.type === 'categorize' && (
        <div className="flex flex-col gap-2">
          {!isLocked && (
            <div className="p-2 rounded-xl bg-slate-100/95 border border-slate-300 flex flex-wrap gap-1.5 justify-center">
              <span className="text-[11px] font-bold text-slate-600 w-full text-center">
                בחירת פריט ממחסן המילים ולחיצה על העמודה המתאימה:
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
                    className={`px-2.5 py-1 rounded-lg font-bold border-2 text-sm tashkeel-safe ${
                      catSelectedItemKey === it.key
                        ? 'bg-amber-400 text-slate-950 border-amber-600 scale-105'
                        : 'bg-white text-slate-900 border-indigo-300'
                    }`}
                  >
                    {it.text}
                  </button>
                ))}
            </div>
          )}

          <div
            className="grid gap-2"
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
                  className={`rounded-xl border-2 p-2 min-h-[84px] flex flex-col gap-1 transition-all cursor-pointer ${
                    catSelectedItemKey ? 'border-amber-500 bg-amber-50/90' : 'border-slate-300 bg-white/95'
                  } text-slate-900`}
                >
                  <div className="font-extrabold text-center pb-1 border-b border-slate-200 tashkeel-safe text-xs sm:text-sm">
                    {cat.name}
                  </div>
                  <div className="flex flex-wrap gap-1 justify-center">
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
                        className="px-2 py-0.5 rounded-lg bg-indigo-600 text-white text-xs font-bold tashkeel-safe"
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
              className="self-center px-7 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow text-sm"
            >
              שליחת מיון ({Object.keys(catAssigned).length}/{catAllItems.length})
            </button>
          )}
        </div>
      )}

      {/* חיווי תשובה נכונה מפורש בתום הזמן (במיוחד ל-fill_blank, התאמה, סידור וכו') */}
      {mode === 'review' && correctAnswerSummary && (
        <div className="mt-1 px-3.5 py-2.5 rounded-2xl bg-emerald-100 border-2 border-emerald-400 text-emerald-950 font-bold text-sm sm:text-base flex items-center gap-2 tashkeel-safe">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
          <span>התשובה הנכונה: {correctAnswerSummary}</span>
        </div>
      )}
    </div>
  );
};
