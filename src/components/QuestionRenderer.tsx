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
  sm: { q: 'text-base sm:text-xl lg:text-2xl', opt: 'text-sm sm:text-base lg:text-lg' },
  md: { q: 'text-lg sm:text-2xl lg:text-3xl', opt: 'text-base sm:text-lg lg:text-xl' },
  lg: { q: 'text-xl sm:text-3xl lg:text-4xl', opt: 'text-base sm:text-xl lg:text-2xl' },
  xl: { q: 'text-2xl sm:text-4xl lg:text-5xl', opt: 'text-lg sm:text-2xl lg:text-3xl' },
};

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function parseVideoEmbed(rawUrl?: string): { kind: 'iframe' | 'video'; src: string } | null {
  const url = (rawUrl || '').trim();
  if (!url) return null;

  // YouTube (רגיל, מקוצר youtu.be, Shorts, Live, Embed)
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch && ytMatch[1]) {
    return {
      kind: 'iframe',
      src: 'https://www.youtube.com/embed/' + ytMatch[1] + '?rel=0&modestbranding=1&playsinline=1&controls=1',
    };
  }

  // Google Drive (file/d/ID/view או open?id=ID או uc?id=ID)
  const gdFileMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
  if (gdFileMatch && gdFileMatch[1]) {
    return {
      kind: 'iframe',
      src: 'https://drive.google.com/file/d/' + gdFileMatch[1] + '/preview',
    };
  }
  const gdIdMatch = url.match(/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([A-Za-z0-9_-]+)/);
  if (gdIdMatch && gdIdMatch[1]) {
    return {
      kind: 'iframe',
      src: 'https://drive.google.com/file/d/' + gdIdMatch[1] + '/preview',
    };
  }

  // קישור ישיר לקובץ וידאו (MP4 / WebM וכו')
  return { kind: 'video', src: url };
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

  const density = useMemo(() => {
    const optsLen = (question.options || []).reduce((acc, o) => acc + o.text.length, 0);
    const matchLen = (question.matchPairs || []).reduce((acc, p) => acc + p.left.length + p.right.length, 0);
    const reorderLen = (question.reorderItems || []).reduce((acc, s) => acc + s.length, 0);
    const catLen = (question.categories || []).reduce((acc, c) => acc + c.name.length + c.items.join('').length, 0);
    const totalChars = question.questionText.length + optsLen + matchLen + reorderLen + catLen;
    const matchCount = question.matchPairs?.length || 0;
    const optCount = question.options?.length || 0;
    const reorderCount = question.reorderItems?.length || 0;

    if (
      matchCount >= 5 ||
      reorderCount >= 5 ||
      totalChars > 240 ||
      question.questionText.length > 130 ||
      (optCount >= 4 && optsLen > 140) ||
      (question.type === 'video' && optCount >= 4)
    ) {
      return 'ultra' as const;
    }
    if (
      matchCount >= 3 ||
      reorderCount >= 4 ||
      totalChars > 110 ||
      question.questionText.length > 65 ||
      optCount >= 4 ||
      !!parentPassageText ||
      question.type === 'video'
    ) {
      return 'compact' as const;
    }
    return 'normal' as const;
  }, [question, parentPassageText]);

  const qFontClass =
    density === 'ultra'
      ? 'text-xs sm:text-lg leading-snug'
      : density === 'compact'
      ? 'text-sm sm:text-xl leading-snug'
      : baseSizes.q;

  const optFontClass =
    density === 'ultra'
      ? 'text-[11px] sm:text-base leading-tight'
      : density === 'compact'
      ? 'text-xs sm:text-lg leading-snug'
      : baseSizes.opt;

  const unifiedTextClass =
    density === 'ultra'
      ? 'tashkeel-safe !leading-snug !py-0.5'
      : 'tashkeel-safe';

  const videoEmbed = useMemo(
    () => (question.type === 'video' ? parseVideoEmbed(question.videoUrl) : null),
    [question.type, question.videoUrl]
  );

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
      .map((idx, k) => ({ key: idx + '_' + k, word: ddTokens[idx] }));
    return shuffleArr(words);
  }, [question.id, ddTokens]);

  const catAllItems = useMemo(() => {
    const list: { key: string; text: string; correctCatId: string }[] = [];
    (question.categories || []).forEach((c) => {
      c.items.forEach((txt, idx) => {
        list.push({ key: c.id + '_' + idx + '_' + txt, text: txt, correctCatId: c.id });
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
      case 'video':
        return (question.options || []).filter((o) => o.isCorrect).map((o) => o.text).join(' | ');
      case 'fill_blank':
        return (question.blankAnswers || []).filter(Boolean).join(' / ');
      case 'true_false':
        return question.trueFalseAnswer ? 'נכון (אמת)' : 'לא נכון (שקר)';
      case 'open_ended':
        return (question.openAcceptedAnswers || []).filter(Boolean).join(' / ') || 'נבדק ע״י המורה';
      case 'match':
        return (question.matchPairs || []).map((p) => p.left + ' ↔ ' + p.right).join(' | ');
      case 'reorder':
        return (question.reorderItems || []).join(' → ');
      case 'drag_drop':
        return (question.dragDropWordIndices || []).map((i) => ddTokens[i]).filter(Boolean).join(' , ');
      case 'categorize':
        return (question.categories || []).map((c) => c.name + ': ' + c.items.join(', ')).join(' | ');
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
        <div className={'font-bold ' + unifiedTextClass + ' ' + qFontClass}>
          {parts.map((part, idx) => (
            <React.Fragment key={idx}>
              <span>{part}</span>
              {idx < parts.length - 1 && (
                <span
                  className={
                    'inline-block min-w-[68px] mx-1 px-2 py-0.5 rounded-xl border-2 text-center ' +
                    (mode === 'review'
                      ? 'border-emerald-500 bg-emerald-100 text-emerald-900'
                      : 'border-dashed border-indigo-500 bg-indigo-50 text-indigo-800')
                  }
                >
                  {previewFill}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }
    return <h2 className={'font-extrabold ' + unifiedTextClass + ' ' + qFontClass}>{question.questionText}</h2>;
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
    <div dir={direction} className="w-full min-w-0 flex flex-col gap-1.5 sm:gap-2.5">
      {/* נגן וידאו מובנה בדף (YouTube / Google Drive / MP4) */}
      {question.type === 'video' && (
        <div className="w-full max-w-xl mx-auto">
          {videoEmbed ? (
            <div className="w-full aspect-video max-h-[24dvh] sm:max-h-[34vh] rounded-xl overflow-hidden bg-black border border-slate-300 shadow-md">
              {videoEmbed.kind === 'iframe' ? (
                <iframe
                  src={videoEmbed.src}
                  title="סרטון שאלה"
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={videoEmbed.src}
                  controls
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-100 text-slate-500 text-xs text-center font-bold">
              לא הוזן קישור לסרטון בשאלה זו
            </div>
          )}
        </div>
      )}

      {parentPassageText && (
        <div className="bg-amber-50/95 text-slate-900 border-2 border-amber-300 rounded-xl p-2 sm:p-3 max-h-[16dvh] sm:max-h-[24vh] overflow-y-auto shadow-inner">
          <div className="text-[10px] font-bold text-amber-800">קטע קריאה:</div>
          <p className="tashkeel-safe text-xs sm:text-base whitespace-pre-line">{parentPassageText}</p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 justify-between min-w-0">
        <div className="flex-1 w-full min-w-0">{renderQuestionPrompt()}</div>
        {question.imageUrl && (
          <img
            src={question.imageUrl}
            alt=""
            className={
              (density === 'ultra' ? 'max-h-14 sm:max-h-28' : density === 'compact' ? 'max-h-16 sm:max-h-32' : 'max-h-24 sm:max-h-40') +
              ' max-w-full rounded-xl object-contain border border-slate-200 bg-white p-0.5 shadow shrink-0'
            }
          />
        )}
      </div>

      {showHint && question.hint && (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 text-xs font-semibold tashkeel-safe">
          <HelpCircle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          <span>רמז: {question.hint}</span>
        </div>
      )}

      {/* 01 & 10. רב ברירה ושאלת וידאו */}
      {(question.type === 'mc' || question.type === 'video') && (
        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
            {(question.options || []).map((opt, idx) => {
              if (hiddenOptionIds.includes(opt.id)) {
                return (
                  <div
                    key={opt.id}
                    className="rounded-xl border-2 border-dashed border-slate-300/60 bg-slate-200/30 p-2 opacity-35 flex items-center justify-center text-xs font-bold"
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
                    ? 'ring-4 ring-orange-400 !border-4 !border-orange-200 shadow-[0_0_26px_rgba(249,115,22,0.95)] scale-[1.02] brightness-110 z-10'
                    : 'opacity-35 grayscale-[35%]'
                  : isSelected
                  ? 'ring-4 ring-white scale-[1.01]'
                  : '';

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleMcClick(opt.id)}
                  className={
                    'min-w-0 flex items-center justify-between gap-2 px-2.5 ' +
                    (density === 'ultra' ? 'py-1.5 sm:py-2.5' : 'py-2 sm:py-3') +
                    ' rounded-xl border-b-4 font-bold shadow-md transition-all active:translate-y-0.5 ' +
                    palette.bg + ' ' + palette.text + ' ' + reviewClass
                  }
                >
                  <div className="flex items-center gap-2 text-start min-w-0 flex-1">
                    <span className="w-6 h-6 rounded-lg bg-black/20 flex items-center justify-center text-[11px] shrink-0">
                      {palette.shape}
                    </span>
                    <span className={unifiedTextClass + ' min-w-0 ' + optFontClass}>{opt.text}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {opt.imageUrl && (
                      <img src={opt.imageUrl} alt="" className="w-8 h-8 sm:w-11 sm:h-11 rounded-lg object-cover bg-white" />
                    )}
                    {mode === 'review' && opt.isCorrect && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-orange-700 border border-orange-300 text-[10px] sm:text-xs font-black shadow">
                        <CheckCircle2 className="w-3.5 h-3.5" /> נכונה
                      </span>
                    )}
                    {mode === 'play' && question.multiSelect && isSelected && <Check className="w-4 h-4" />}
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
              className="self-center px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-extrabold shadow-lg flex items-center gap-2 text-xs sm:text-sm"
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
                  className={'w-full rounded-xl border-2 border-slate-300 bg-white text-slate-900 p-2.5 focus:border-indigo-500 focus:outline-none tashkeel-safe ' + optFontClass}
                />
              ) : (
                <input
                  type="text"
                  disabled={isLocked}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="השלמת המילה / הביטוי..."
                  className={'w-full rounded-xl border-2 border-slate-300 bg-white text-slate-900 px-3.5 py-2 focus:border-indigo-500 focus:outline-none tashkeel-safe ' + optFontClass}
                />
              )}
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="self-center px-7 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow-lg flex items-center gap-2 text-sm"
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
            className={
              'py-3.5 px-3 rounded-2xl border-b-4 bg-emerald-600 hover:bg-emerald-500 border-emerald-800 text-white font-extrabold flex items-center justify-center gap-2 shadow-lg ' +
              optFontClass + ' ' +
              (mode === 'review' ? (question.trueFalseAnswer ? 'ring-4 ring-yellow-300 !border-4 !border-white scale-[1.02]' : 'opacity-35') : '')
            }
          >
            <Check className="w-5 h-5" />
            <span>נכון (אמת)</span>
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() => handleTrueFalse(false)}
            className={
              'py-3.5 px-3 rounded-2xl border-b-4 bg-rose-600 hover:bg-rose-500 border-rose-800 text-white font-extrabold flex items-center justify-center gap-2 shadow-lg ' +
              optFontClass + ' ' +
              (mode === 'review' ? (!question.trueFalseAnswer ? 'ring-4 ring-yellow-300 !border-4 !border-white scale-[1.02]' : 'opacity-35') : '')
            }
          >
            <X className="w-5 h-5" />
            <span>לא נכון (שקר)</span>
          </button>
        </div>
      )}

      {/* 06. התאמת צמדים */}
      {question.type === 'match' && (
        <div className="flex flex-col gap-1.5">
          <div className="text-[10px] sm:text-xs font-semibold opacity-80 leading-none">
            בחירה מימין ואז התאמה משמאל:
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            <div className="flex flex-col gap-1 min-w-0">
              {(question.matchPairs || []).map((pair, idx) => {
                const chosenRight = matchedPairs[pair.id];
                const isSelected = activeLeftId === pair.id;
                return (
                  <button
                    key={pair.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setActiveLeftId(pair.id)}
                    className={
                      'px-2 py-1 sm:p-2 rounded-lg border text-start font-bold transition-all leading-tight break-words text-[11px] sm:text-sm tashkeel-safe !leading-snug ' +
                      (isSelected
                        ? 'border-amber-500 bg-amber-100 text-slate-900'
                        : chosenRight
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-950'
                        : 'border-slate-300 bg-white text-slate-900')
                    }
                  >
                    <span className="opacity-55 ml-1">#{idx + 1}</span>
                    <span>{pair.left}</span>
                    {chosenRight && (
                      <span className="ms-1 text-[10px] px-1 py-0.2 rounded bg-indigo-600 text-white inline-block">
                        ↔ {chosenRight}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              {shuffledRightMatch.map((rightText, idx) => {
                const usedBy = Object.entries(matchedPairs).find(([, v]) => v === rightText)?.[0];
                return (
                  <button
                    key={rightText + '_' + idx}
                    type="button"
                    disabled={isLocked || !activeLeftId}
                    onClick={() => {
                      if (!activeLeftId) return;
                      setMatchedPairs((prev) => ({ ...prev, [activeLeftId]: rightText }));
                      setActiveLeftId(null);
                    }}
                    className={
                      'px-2 py-1 sm:p-2 rounded-lg border text-start font-bold transition-all leading-tight break-words text-[11px] sm:text-sm tashkeel-safe !leading-snug ' +
                      (usedBy
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                        : activeLeftId
                        ? 'border-blue-400 bg-blue-50 text-slate-900'
                        : 'border-slate-300 bg-white text-slate-800 opacity-85')
                    }
                  >
                    {rightText}
                  </button>
                );
              })}
            </div>
          </div>
          {!isLocked && (
            <div className="flex justify-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setMatchedPairs({})}
                className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-800 font-bold flex items-center gap-1 text-xs"
              >
                <RotateCcw className="w-3 h-3" /> ניקוי
              </button>
              <button
                type="button"
                onClick={submitMatch}
                disabled={Object.keys(matchedPairs).length === 0}
                className="px-5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow text-xs sm:text-sm"
              >
                שליחת התאמות ({Object.keys(matchedPairs).length}/{(question.matchPairs || []).length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* 07. סידור מחדש */}
      {question.type === 'reorder' && (
        <div className="flex flex-col gap-1">
          {reorderList.map((item, idx) => (
            <div
              key={item + '_' + idx}
              className="flex items-center justify-between gap-2 bg-white text-slate-900 border border-slate-300 rounded-xl px-2.5 py-1 shadow-sm"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-800 font-extrabold flex items-center justify-center text-[11px] shrink-0">
                  {idx + 1}
                </span>
                <span className={'font-bold ' + unifiedTextClass + ' ' + optFontClass}>{item}</span>
              </div>
              {!isLocked && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveReorder(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-indigo-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveReorder(idx, 1)}
                    disabled={idx === reorderList.length - 1}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-indigo-100 disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
          {!isLocked && (
            <button
              type="button"
              onClick={submitReorder}
              className="self-center mt-1 px-6 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold shadow text-xs sm:text-sm"
            >
              שליחת סדר
            </button>
          )}
        </div>
      )}

      {/* 08. גרירה והשלמה ממחסן מילים */}
      {question.type === 'drag_drop' && (
        <div className="flex flex-col gap-1.5">
          <div className="p-2 sm:p-3 rounded-xl bg-white text-slate-900 border border-slate-300 leading-relaxed flex flex-wrap items-center gap-1 tashkeel-safe">
            {ddTokens.map((tok, idx) => {
              if (!ddBlankSet.has(idx)) {
                return (
                  <span key={idx} className={'font-semibold ' + optFontClass}>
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
                  className={
                    'min-w-[60px] px-2 py-0.5 rounded-lg border font-bold transition-all text-xs sm:text-sm ' +
                    (mode === 'review'
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : filledWord
                      ? 'bg-indigo-600 text-white border-indigo-700'
                      : 'bg-amber-50 text-amber-800 border-dashed border-amber-500')
                  }
                >
                  {filledWord || '___'}
                </button>
              );
            })}
          </div>

          {!isLocked && (
            <>
              <div className="p-1.5 rounded-xl bg-slate-100/90 border border-slate-300 flex flex-wrap gap-1 justify-center">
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
                      className={
                        'px-2 py-0.5 rounded-lg font-bold border text-xs sm:text-sm tashkeel-safe ' +
                        (isUsedUp
                          ? 'opacity-30 bg-slate-200 text-slate-500 border-slate-300'
                          : ddSelectedWordIdx === bIdx
                          ? 'bg-amber-400 text-slate-950 border-amber-600 scale-105'
                          : 'bg-white text-slate-900 border-indigo-300')
                      }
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
                className="self-center px-6 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow text-xs sm:text-sm"
              >
                שליחת השלמה
              </button>
            </>
          )}
        </div>
      )}

      {/* 09. מיון פריטים */}
      {question.type === 'categorize' && (
        <div className="flex flex-col gap-1.5">
          {!isLocked && (
            <div className="p-1.5 rounded-xl bg-slate-100/95 border border-slate-300 flex flex-wrap gap-1 justify-center">
              {catAllItems
                .filter((it) => !catAssigned[it.key])
                .map((it) => (
                  <button
                    key={it.key}
                    type="button"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', it.key)}
                    onClick={() => setCatSelectedItemKey(it.key)}
                    className={
                      'px-2 py-0.5 rounded-lg font-bold border text-xs sm:text-sm tashkeel-safe ' +
                      (catSelectedItemKey === it.key
                        ? 'bg-amber-400 text-slate-950 border-amber-600 scale-105'
                        : 'bg-white text-slate-900 border-indigo-300')
                    }
                  >
                    {it.text}
                  </button>
                ))}
            </div>
          )}

          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: 'repeat(' + Math.min(4, Math.max(1, (question.categories || []).length)) + ', minmax(0, 1fr))' }}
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
                  className={
                    'rounded-xl border p-1.5 min-h-[68px] flex flex-col gap-1 transition-all cursor-pointer ' +
                    (catSelectedItemKey ? 'border-amber-500 bg-amber-50/90' : 'border-slate-300 bg-white/95') +
                    ' text-slate-900'
                  }
                >
                  <div className="font-extrabold text-center pb-0.5 border-b border-slate-200 text-xs tashkeel-safe">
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
                        className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-bold tashkeel-safe"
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
              className="self-center px-6 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold shadow text-xs sm:text-sm"
            >
              שליחת מיון ({Object.keys(catAssigned).length}/{catAllItems.length})
            </button>
          )}
        </div>
      )}

      {mode === 'review' && correctAnswerSummary && (
        <div className={'mt-1 px-2.5 py-1.5 rounded-xl bg-emerald-100 border-2 border-emerald-400 text-emerald-950 font-bold flex items-center gap-2 ' + (correctAnswerSummary.length > 60 ? 'text-[11px] sm:text-xs leading-snug' : 'text-xs sm:text-sm tashkeel-safe')}>
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>התשובה הנכונה: {correctAnswerSummary}</span>
        </div>
      )}
    </div>
  );
};
