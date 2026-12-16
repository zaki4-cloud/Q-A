import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  Music,
  Play,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { ThemeBackground } from './ThemeBackground';
import { TeacherLiveControl } from './TeacherLiveControl';
import { THEMES } from '../data/themes';
import { downloadCsvTemplate, importQuestionsFromCsv } from '../lib/csvHelper';
import {
  loadGlobalThemeAudioUrls,
  removeGlobalThemeAudioUrl,
  saveGlobalThemeAudioUrl,
  supabase,
  uploadImageAsset,
} from '../lib/supabase';
import {
  AudioUrls,
  FontSizeLevel,
  GameRecord,
  GameSession,
  Question,
  QuestionType,
  Stage,
  SubQuestion,
  TeacherPassword,
  TextDirection,
  ThemeId,
} from '../types';

interface TeacherDashboardProps {
  onBackHome: () => void;
}

const uid = () => Math.random().toString(36).slice(2, 10);
const genPin = () => String(Math.floor(100000 + Math.random() * 900000));

const QUESTION_TYPE_LABELS: { id: QuestionType; label: string }[] = [
  { id: 'mc', label: '01 רב ברירה' },
  { id: 'fill_blank', label: '02 השלמת חסר' },
  { id: 'true_false', label: '03 אמת / שקר' },
  { id: 'open_ended', label: '04 שאלה פתוחה' },
  { id: 'passage', label: '05 קטע קריאה + שאלות' },
  { id: 'match', label: '06 התאמת זוגות' },
  { id: 'reorder', label: '07 סידור מחדש' },
  { id: 'drag_drop', label: '08 גרירה למחסן מילים' },
  { id: 'categorize', label: '09 מיון לקטגוריות' },
  { id: 'video', label: '10 שאלת וידאו' },
];

function createEmptyQuestion(stageId: string, type: QuestionType = 'mc'): Question {
  return {
    id: uid(),
    stageId,
    type,
    questionText: '',
    videoUrl: '',
    points: 100,
    timeLimit: 20,
    feedback: '',
    hint: '',
    options: [
      { id: uid(), text: '', isCorrect: true },
      { id: uid(), text: '', isCorrect: false },
    ],
    multiSelect: false,
    blankAnswers: [''],
    trueFalseAnswer: true,
    openAcceptedAnswers: [''],
    passageText: '',
    subQuestions: [],
    matchPairs: [
      { id: uid(), left: '', right: '' },
      { id: uid(), left: '', right: '' },
    ],
    reorderItems: ['', ''],
    dragDropText: '',
    dragDropWordIndices: [],
    categories: [
      { id: uid(), name: 'קבוצה א', items: [''] },
      { id: uid(), name: 'קבוצה ב', items: [''] },
    ],
  };
}

function createNewGameDraft(ownerCode: string): GameRecord {
  const s1: Stage = { id: 'st_' + uid(), number: 1, name: 'שלב 1' };
  return {
    id: '',
    pin_code: genPin(),
    title: 'משחק חדש',
    owner_code: ownerCode,
    theme: 'classic',
    direction: 'rtl',
    font_size: 'lg',
    audio_urls: { showTotalQuestions: true },
    stages: [s1],
    questions: [createEmptyQuestion(s1.id, 'mc')],
  };
}

function cloneQuestionWithFreshIds(q: Question, targetStageId: string): Question {
  const copy = JSON.parse(JSON.stringify(q)) as Question;
  copy.id = uid();
  copy.stageId = targetStageId;
  if (copy.options) copy.options = copy.options.map((o) => ({ ...o, id: uid() }));
  if (copy.matchPairs) copy.matchPairs = copy.matchPairs.map((p) => ({ ...p, id: uid() }));
  if (copy.categories) copy.categories = copy.categories.map((c) => ({ ...c, id: uid() }));
  if (copy.subQuestions) {
    copy.subQuestions = copy.subQuestions.map((s) => ({
      ...s,
      id: uid(),
      options: (s.options || []).map((o) => ({ ...o, id: uid() })),
    }));
  }
  return copy;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ onBackHome }) => {
  const [authCode, setAuthCode] = useState<string>('');
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [loginInput, setLoginInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [passwords, setPasswords] = useState<TeacherPassword[]>([]);
  const [newPwdCode, setNewPwdCode] = useState('');
  const [newPwdLabel, setNewPwdLabel] = useState('');
  const [showPwdPanel, setShowPwdPanel] = useState(false);

  const [games, setGames] = useState<GameRecord[]>([]);
  const [draft, setDraft] = useState<GameRecord>(() => createNewGameDraft('Z0404'));
  const [stageReassignedOrder, setStageReassignedOrder] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const [showAudioModal, setShowAudioModal] = useState(false);
  const [globalAudioUrls, setGlobalAudioUrls] = useState<AudioUrls>({});
  const [audioUploadingTheme, setAudioUploadingTheme] = useState<ThemeId | null>(null);

  // חלונית "יצא שאלות"
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportSelectedIds, setExportSelectedIds] = useState<string[]>([]);
  const [exportTargetGameId, setExportTargetGameId] = useState<string>('');
  const [exporting, setExporting] = useState(false);

  const [liveContext, setLiveContext] = useState<{ game: GameRecord; session: GameSession } | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const trimmed = loginInput.trim();
    if (!trimmed) return;

    const { data, error } = await supabase
      .from('teacher_passwords')
      .select('*')
      .eq('code', trimmed)
      .maybeSingle();

    if (error || !data) {
      setLoginError('סיסמה שגויה או לא קיימת במערכת.');
      return;
    }

    const rec = data as TeacherPassword;
    setAuthCode(rec.code);
    setIsAdmin(rec.is_admin);
    setDraft(createNewGameDraft(rec.code));
    setStageReassignedOrder([]);
  };

  const loadWorkspace = async () => {
    if (!authCode) return;
    if (isAdmin) {
      const [{ data: pwdData }, { data: gData }] = await Promise.all([
        supabase.from('teacher_passwords').select('*').order('created_at', { ascending: true }),
        supabase.from('games').select('*').order('updated_at', { ascending: false }),
      ]);
      if (pwdData) setPasswords(pwdData as TeacherPassword[]);
      if (gData) setGames(gData as GameRecord[]);
    } else {
      const { data: gData } = await supabase
        .from('games')
        .select('*')
        .in('owner_code', [authCode, 'Z0404'])
        .order('updated_at', { ascending: false });
      if (gData) setGames(gData as GameRecord[]);
    }
  };

  useEffect(() => {
    loadWorkspace();
    loadGlobalThemeAudioUrls().then(setGlobalAudioUrls);
  }, [authCode, isAdmin]);

  const addExtraPassword = async () => {
    const extraCount = passwords.filter((p) => !p.is_admin).length;
    if (extraCount >= 5) return alert('ניתן להוסיף עד 5 סיסמאות מורים בנוסף לסיסמת האדמין.');
    if (!newPwdCode.trim()) return alert('יש להזין סיסמה.');

    const { error } = await supabase.from('teacher_passwords').insert({
      code: newPwdCode.trim(),
      label: newPwdLabel.trim() || 'מורה',
      is_admin: false,
    });
    if (error) return alert('שגיאה בהוספת סיסמה: ' + error.message);
    setNewPwdCode('');
    setNewPwdLabel('');
    loadWorkspace();
  };

  const deletePassword = async (p: TeacherPassword) => {
    if (p.is_admin) return;
    if (!confirm('למחוק את הסיסמה ' + p.code + '? המשחקים שנוצרו תחתיה יימחקו.')) return;
    await supabase.from('teacher_passwords').delete().eq('id', p.id);
    loadWorkspace();
  };

  const handleImageUpload = async (
    file: File | undefined,
    folder: 'questions' | 'options' | 'stages',
    key: string,
    onDone: (url: string) => void
  ) => {
    if (!file) return;
    try {
      setUploadingKey(key);
      const url = await uploadImageAsset(file, folder);
      onDone(url);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setUploadingKey(null);
    }
  };

  const validateGameBeforeSave = (): boolean => {
    if (!draft.title.trim()) {
      alert('יש להגדיר שם למשחק.');
      return false;
    }
    for (let i = 0; i < draft.questions.length; i++) {
      const q = draft.questions[i];
      if (q.type === 'video' && !q.videoUrl?.trim()) {
        alert('שאלה מספר ' + (i + 1) + ': יש להזין קישור לסרטון!');
        return false;
      }
      if (q.type === 'mc' || q.type === 'video') {
        const hasCorrect = (q.options || []).some((o) => o.isCorrect && o.text.trim());
        if (!hasCorrect) {
          alert('שאלה מספר ' + (i + 1) + ': שכחת לסמן ב-V תשובה נכונה אחת לפחות!');
          return false;
        }
      }
      if (q.type === 'passage') {
        const subs = q.subQuestions || [];
        for (let sIdx = 0; sIdx < subs.length; sIdx++) {
          if (subs[sIdx].type === 'mc' && !subs[sIdx].options.some((o) => o.isCorrect)) {
            alert('שאלה מספר ' + (i + 1) + ' (תת-שאלה ' + (sIdx + 1) + '): יש לסמן תשובה נכונה!');
            return false;
          }
        }
      }
    }
    return true;
  };

  const saveGameToCloud = async (): Promise<GameRecord | null> => {
    if (!validateGameBeforeSave()) return null;
    setSaving(true);
    try {
      // סידור אוטומטי בעת שמירה: שאלה ששונה לה שלב עוברת מיד אחרי השאלה האחרונה באותו שלב
      const sortedStages = [...draft.stages].sort((a, b) => a.number - b.number);
      const reassignedSet = new Set(stageReassignedOrder);
      const reorderedQuestions: Question[] = [];

      for (const st of sortedStages) {
        const unchangedInStage = draft.questions.filter(
          (q) => q.stageId === st.id && !reassignedSet.has(q.id)
        );
        const reassignedToStage = stageReassignedOrder
          .map((id) => draft.questions.find((q) => q.id === id && q.stageId === st.id))
          .filter((q): q is Question => !!q);
        reorderedQuestions.push(...unchangedInStage, ...reassignedToStage);
      }
      const seenIds = new Set(reorderedQuestions.map((q) => q.id));
      const leftovers = draft.questions.filter((q) => !seenIds.has(q.id));
      const finalQuestions = [...reorderedQuestions, ...leftovers];

      const isExistingMine = draft.id && draft.owner_code === authCode;
      const payload = {
        pin_code: draft.pin_code || genPin(),
        title: draft.title.trim(),
        owner_code: authCode,
        theme: draft.theme,
        direction: draft.direction,
        font_size: draft.font_size,
        audio_urls: { showTotalQuestions: draft.audio_urls?.showTotalQuestions !== false },
        stages: sortedStages,
        questions: finalQuestions,
        updated_at: new Date().toISOString(),
      };

      const res = isExistingMine
        ? await supabase.from('games').update(payload).eq('id', draft.id).select().single()
        : await supabase
            .from('games')
            .insert({ ...payload, pin_code: draft.id ? genPin() : payload.pin_code })
            .select()
            .single();

      if (res.error) throw res.error;
      const saved = res.data as GameRecord;
      setStageReassignedOrder([]);
      setDraft(saved);
      await loadWorkspace();
      return saved;
    } catch (err) {
      alert('שגיאה בשמירה: ' + (err as Error).message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const launchSession = async (mode: 'live' | 'self') => {
    const saved = await saveGameToCloud();
    if (!saved) return;

    const { data, error } = await supabase
      .from('game_sessions')
      .insert({
        game_id: saved.id,
        pin_code: saved.pin_code,
        mode,
        status: 'lobby',
        current_question_index: 0,
        selected_theme: saved.theme,
      })
      .select()
      .single();

    if (error || !data) {
      alert('שגיאה בהפעלת סשן: ' + (error?.message || ''));
      return;
    }
    setLiveContext({ game: saved, session: data as GameSession });
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importQuestionsFromCsv(text);
      setStageReassignedOrder([]);
      setDraft((prev) => ({
        ...prev,
        stages: imported.stages.length > 0 ? imported.stages : prev.stages,
        questions: imported.questions,
      }));
      alert(
        'נטענו ' +
          imported.questions.length +
          ' שאלות ב-' +
          imported.stages.length +
          ' שלבים בהצלחה! ניתן להוסיף כעת תמונות ולשמור.'
      );
    } catch (err) {
      alert((err as Error).message);
    }
    e.target.value = '';
  };

  const cloneAdminGame = (g: GameRecord) => {
    setStageReassignedOrder([]);
    setDraft({
      ...g,
      id: '',
      pin_code: genPin(),
      owner_code: authCode,
      title: g.title + ' (העתק)',
    });
  };

  // פתיחת חלונית "יצא שאלות"
  const myTargetGames = games.filter((g) => g.owner_code === authCode && g.id !== draft.id);

  const openExportModal = () => {
    setExportSelectedIds([]);
    setExportTargetGameId(myTargetGames[0]?.id || '');
    setShowExportModal(true);
  };

  const handleExportQuestions = async () => {
    if (exportSelectedIds.length === 0) return alert('יש לסמן לפחות שאלה אחת לייצוא.');
    const targetGame = myTargetGames.find((g) => g.id === exportTargetGameId);
    if (!targetGame) return alert('יש לבחור משחק יעד.');

    setExporting(true);
    try {
      const nextStages: Stage[] = [...(targetGame.stages || [])];
      let nextQuestions: Question[] = [...(targetGame.questions || [])];
      const selectedQs = draft.questions.filter((q) => exportSelectedIds.includes(q.id));

      for (const srcQ of selectedQs) {
        const srcStage = draft.stages.find((s) => s.id === srcQ.stageId) || {
          id: 's1',
          number: 1,
          name: 'שלב 1',
        };
        let targetStage = nextStages.find((s) => s.number === srcStage.number);
        if (!targetStage) {
          targetStage = {
            id: 'st_' + uid(),
            number: srcStage.number,
            name: srcStage.name,
            imageUrl: srcStage.imageUrl,
          };
          nextStages.push(targetStage);
          nextStages.sort((a, b) => a.number - b.number);
        }

        const clonedQ = cloneQuestionWithFreshIds(srcQ, targetStage.id);
        // הכנסת השאלה אחרי השאלה האחרונה מאותו שלב במשחק היעד
        let insertAt = -1;
        for (let idx = 0; idx < nextQuestions.length; idx++) {
          if (nextQuestions[idx].stageId === targetStage.id) insertAt = idx + 1;
        }
        if (insertAt >= 0) {
          nextQuestions.splice(insertAt, 0, clonedQ);
        } else {
          nextQuestions.push(clonedQ);
        }
      }

      // סידור נקי של שאלות היעד לפי סדר השלבים
      const sortedTargetStages = [...nextStages].sort((a, b) => a.number - b.number);
      const orderedByStage: Question[] = [];
      for (const st of sortedTargetStages) {
        orderedByStage.push(...nextQuestions.filter((q) => q.stageId === st.id));
      }
      const seen = new Set(orderedByStage.map((q) => q.id));
      nextQuestions = [...orderedByStage, ...nextQuestions.filter((q) => !seen.has(q.id))];

      const { error } = await supabase
        .from('games')
        .update({
          stages: sortedTargetStages,
          questions: nextQuestions,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetGame.id);

      if (error) throw error;

      await loadWorkspace();
      setShowExportModal(false);
      alert('יוצאו ' + selectedQs.length + ' שאלות בהצלחה למשחק "' + targetGame.title + '"!');
    } catch (err) {
      alert('שגיאה בייצוא השאלות: ' + (err as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const updateQuestion = (qId: string, patch: Partial<Question>) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q)),
    }));
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.questions.length) return;
    const next = [...draft.questions];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft((p) => ({ ...p, questions: next }));
  };

  const insertQuestionAfter = (idx: number) => {
    const stageId = draft.questions[idx]?.stageId || draft.stages[0]?.id || 's1';
    const next = [...draft.questions];
    next.splice(idx + 1, 0, createEmptyQuestion(stageId, 'mc'));
    setDraft((p) => ({ ...p, questions: next }));
  };

  if (liveContext) {
    return (
      <TeacherLiveControl
        game={liveContext.game}
        initialSession={liveContext.session}
        onExit={() => setLiveContext(null)}
      />
    );
  }

  if (!authCode) {
    return (
      <ThemeBackground themeId="classic" className="flex flex-col items-center p-4">
        <form
          onSubmit={handleLogin}
          className="my-auto w-full max-w-md bg-white/95 rounded-3xl shadow-2xl p-6 sm:p-8 flex flex-col gap-4 text-slate-900"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-extrabold flex items-center gap-2">
              <Lock className="w-6 h-6 text-indigo-600" />
              <span>כניסת מורים וניהול</span>
            </h2>
            <button type="button" onClick={onBackHome} className="text-sm font-bold text-slate-500 hover:text-slate-800">
              חזרה
            </button>
          </div>
          <p className="text-sm text-slate-600">
            יש להזין סיסמת ניהול (אדמין ראשי או סיסמת מורה אישית).
          </p>
          <input
            type="password"
            value={loginInput}
            onChange={(e) => setLoginInput(e.target.value)}
            placeholder="סיסמת כניסה..."
            className="w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg focus:border-indigo-500 focus:outline-none"
          />
          {loginError && <div className="text-sm font-bold text-rose-600">{loginError}</div>}
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-lg shadow-lg"
          >
            כניסה למערכת
          </button>
        </form>
      </ThemeBackground>
    );
  }

  const showTotalQuestions = draft.audio_urls?.showTotalQuestions !== false;

  return (
    <ThemeBackground themeId={draft.theme} className="w-full max-w-full p-2 sm:p-5">
      <div className="max-w-6xl xl:max-w-7xl mx-auto w-full min-w-0 flex flex-col gap-4 pb-12">
        <header className="w-full min-w-0 bg-slate-950/80 text-white backdrop-blur-md rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 border border-white/15">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="font-extrabold text-base sm:text-xl">עורך המשחקים</span>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/30 border border-indigo-400/40 text-xs font-bold">
              {isAdmin ? 'אדמין (' + authCode + ')' : 'מורה (' + authCode + ')'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowPwdPanel((s) => !s)}
                className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1"
              >
                <KeyRound className="w-4 h-4" /> ניהול סיסמאות ({passwords.filter((p) => !p.is_admin).length}/5)
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setStageReassignedOrder([]);
                setDraft(createNewGameDraft(authCode));
              }}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-bold flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> משחק חדש
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthCode('');
                onBackHome();
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-xs sm:text-sm font-bold flex items-center gap-1"
            >
              <LogOut className="w-4 h-4" /> יציאה
            </button>
          </div>
        </header>

        {isAdmin && showPwdPanel && (
          <div className="w-full min-w-0 bg-white/95 rounded-2xl p-4 text-slate-900 shadow-xl border border-amber-300 flex flex-col gap-3">
            <h3 className="font-extrabold text-lg">ניהול סיסמאות מורים (עד 5 סיסמאות בנוסף ל-Z0404)</h3>
            <div className="flex flex-wrap gap-2">
              <input
                value={newPwdCode}
                onChange={(e) => setNewPwdCode(e.target.value)}
                placeholder="סיסמה חדשה..."
                className="flex-1 min-w-[140px] rounded-xl border px-3 py-2 text-sm"
              />
              <input
                value={newPwdLabel}
                onChange={(e) => setNewPwdLabel(e.target.value)}
                placeholder="שם המורה / תיאור..."
                className="flex-1 min-w-[140px] rounded-xl border px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={addExtraPassword}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-sm"
              >
                + הוסף סיסמה
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {passwords.map((p) => (
                <div key={p.id} className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border text-sm">
                  <span className="font-bold">{p.label}:</span>
                  <span className="font-mono bg-white px-2 py-0.5 rounded border">{p.code}</span>
                  {!p.is_admin && (
                    <button onClick={() => deletePassword(p)} className="text-rose-600 hover:text-rose-800">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <section className="w-full min-w-0 bg-white/95 rounded-2xl p-3 sm:p-4 text-slate-900 shadow-lg flex flex-col gap-2">
          <div className="font-extrabold text-sm sm:text-base">
            המשחקים השמורים בענן (כולל תבניות אדמין לירושה):
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 max-w-full">
            {games.map((g) => {
              const isMine = g.owner_code === authCode;
              const isSelected = draft.id === g.id;
              return (
                <div
                  key={g.id}
                  className={
                    'shrink-0 rounded-xl border-2 p-2.5 flex items-center gap-2 ' +
                    (isSelected ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 bg-white')
                  }
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStageReassignedOrder([]);
                      setDraft(g);
                    }}
                    className="text-start"
                  >
                    <div className="font-extrabold text-sm max-w-[160px] truncate">{g.title}</div>
                    <div className="text-[11px] text-slate-500">
                      קוד: {g.pin_code} • {isMine ? 'שלי' : 'תבנית אדמין'}
                    </div>
                  </button>
                  {!isMine && (
                    <button
                      type="button"
                      onClick={() => cloneAdminGame(g)}
                      title="שכפול לסביבה האישית"
                      className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700 hover:bg-indigo-200"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
            {games.length === 0 && <span className="text-xs text-slate-500">אין עדיין משחקים שמורים.</span>}
          </div>
        </section>

        <section className="w-full min-w-0 bg-white/95 rounded-2xl p-3 sm:p-5 text-slate-900 shadow-xl flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-600">שם המשחק</label>
              <input
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                className="w-full min-w-0 rounded-xl border-2 border-slate-200 px-3 py-2 font-bold mt-0.5"
              />
            </div>

            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-600">אווירה (ערכת נושא לכיתתי)</label>
              <select
                value={draft.theme}
                onChange={(e) => setDraft((p) => ({ ...p, theme: e.target.value as ThemeId }))}
                className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 font-bold mt-0.5 bg-white"
              >
                {Object.values(THEMES).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0 flex gap-2 items-end">
              <div className="flex-1 min-w-0">
                <label className="text-xs font-bold text-slate-600">כיוון טקסט</label>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({ ...p, direction: p.direction === 'rtl' ? 'ltr' : 'rtl' }))
                  }
                  className="w-full mt-0.5 rounded-xl border-2 border-indigo-200 bg-indigo-50 px-3 py-2 font-extrabold text-indigo-800 text-sm"
                >
                  {draft.direction.toUpperCase()} ({draft.direction === 'rtl' ? 'ימין←שמאל' : 'שמאל→ימין'})
                </button>
              </div>
              <div className="flex-1 min-w-0">
                <label className="text-xs font-bold text-slate-600">גודל גופן</label>
                <select
                  value={draft.font_size}
                  onChange={(e) => setDraft((p) => ({ ...p, font_size: e.target.value as FontSizeLevel }))}
                  className="w-full mt-0.5 rounded-xl border-2 border-slate-200 px-2 py-2 font-bold bg-white text-sm"
                >
                  <option value="sm">רגיל</option>
                  <option value="md">גדול</option>
                  <option value="lg">גדול מאוד</option>
                  <option value="xl">ענק (ניקוד ערבי)</option>
                </select>
              </div>
            </div>

            <div className="min-w-0 flex flex-col justify-end">
              <label className="text-xs font-bold text-slate-600">תצוגת כמות שאלות למשתתפים</label>
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    audio_urls: { ...(p.audio_urls || {}), showTotalQuestions: !showTotalQuestions },
                  }))
                }
                className={
                  'mt-0.5 w-full rounded-xl border-2 px-3 py-2 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 ' +
                  (showTotalQuestions
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-slate-100 text-slate-700')
                }
              >
                {showTotalQuestions ? <Eye className="w-4 h-4 shrink-0" /> : <EyeOff className="w-4 h-4 shrink-0" />}
                <span>{showTotalQuestions ? 'מציג סך שאלות: פעיל' : 'סך שאלות: מוסתר'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={saveGameToCloud}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm flex items-center gap-1.5 shadow"
            >
              <Save className="w-4 h-4" /> {saving ? 'שומר...' : 'שמירה בענן'}
            </button>
            <button
              type="button"
              onClick={() => launchSession('live')}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center gap-1.5 shadow"
            >
              <Play className="w-4 h-4" /> הפעל כיתתי חי
            </button>
            <button
              type="button"
              onClick={() => launchSession('self')}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-extrabold text-sm flex items-center gap-1.5 shadow"
            >
              <Sparkles className="w-4 h-4" /> הפעל תרגול אישי
            </button>

            <button
              type="button"
              onClick={openExportModal}
              className="px-3.5 py-2 rounded-xl bg-sky-100 hover:bg-sky-200 text-sky-950 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 border border-sky-300"
            >
              <Send className="w-4 h-4" /> יצא שאלות
            </button>

            <button
              type="button"
              onClick={downloadCsvTemplate}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs sm:text-sm flex items-center gap-1"
            >
              <Download className="w-4 h-4" /> הורד פורמט CSV
            </button>
            <label className="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-xs sm:text-sm flex items-center gap-1 cursor-pointer">
              <Upload className="w-4 h-4" /> טען קובץ CSV
              <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setShowAudioModal((s) => !s)}
              className="px-3 py-2 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold text-xs sm:text-sm flex items-center gap-1"
            >
              <Music className="w-4 h-4" /> העלאת מוזיקה לאווירות
            </button>

            <span className="text-xs font-mono bg-slate-100 px-2.5 py-1.5 rounded-lg text-slate-700">
              קוד משחק: <b>{draft.pin_code}</b>
            </span>
          </div>

          {showAudioModal && (
            <div className="p-3 sm:p-4 rounded-2xl bg-purple-50 border-2 border-purple-200 flex flex-col gap-2.5 text-xs sm:text-sm">
              <div className="font-extrabold text-purple-950">
                העלאת קובץ מוזיקת רקע לפי אווירה (נשמר בענן אוטומטית לכל המשחקים באותה אווירה):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(['middle_east', 'cyber', 'detective', 'classic'] as ThemeId[]).map((tId) => {
                  const currentUrl = globalAudioUrls[tId];
                  const isUp = audioUploadingTheme === tId;
                  return (
                    <div key={tId} className="bg-white p-2.5 rounded-xl border border-purple-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900">{THEMES[tId].name}</div>
                        <div className="text-[11px] text-slate-500">
                          {currentUrl ? '✓ הועלה קובץ מוזיקה פעיל' : 'ללא מוזיקת רקע (שקט)'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer">
                          {isUp ? 'מעלה...' : currentUrl ? 'החלף קובץ' : 'העלה MP3'}
                          <input
                            type="file"
                            accept="audio/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                setAudioUploadingTheme(tId);
                                const updated = await saveGlobalThemeAudioUrl(tId, file);
                                setGlobalAudioUrls(updated);
                              } catch (err) {
                                alert((err as Error).message);
                              } finally {
                                setAudioUploadingTheme(null);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                        {currentUrl && (
                          <button
                            type="button"
                            onClick={async () => {
                              const updated = await removeGlobalThemeAudioUrl(tId);
                              setGlobalAudioUrls(updated);
                            }}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                            title="הסר קובץ מוזיקה"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="w-full min-w-0 bg-white/95 rounded-2xl p-3 sm:p-5 text-slate-900 shadow-lg flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-extrabold text-lg">שלבי המשחק ({draft.stages.length})</h3>
            <button
              type="button"
              onClick={() =>
                setDraft((p) => ({
                  ...p,
                  stages: [
                    ...p.stages,
                    { id: 'st_' + uid(), number: p.stages.length + 1, name: 'שלב ' + (p.stages.length + 1) },
                  ],
                }))
              }
              className="px-3 py-1.5 rounded-xl bg-indigo-100 text-indigo-900 font-bold text-xs sm:text-sm flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> הוסף שלב
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {draft.stages.map((st) => (
              <div key={st.id} className="min-w-0 flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-extrabold flex items-center justify-center text-xs shrink-0">
                  {st.number}
                </span>
                <input
                  value={st.name}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      stages: p.stages.map((s) => (s.id === st.id ? { ...s, name: e.target.value } : s)),
                    }))
                  }
                  className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-sm font-bold bg-white"
                />
                <label className="p-1.5 rounded-lg bg-white border cursor-pointer hover:bg-indigo-50 shrink-0" title="תמונת שלב">
                  <ImagePlus className="w-4 h-4 text-indigo-600" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleImageUpload(e.target.files?.[0], 'stages', st.id, (url) =>
                        setDraft((p) => ({
                          ...p,
                          stages: p.stages.map((s) => (s.id === st.id ? { ...s, imageUrl: url } : s)),
                        }))
                      )
                    }
                  />
                </label>
                {st.imageUrl && <img src={st.imageUrl} alt="" className="w-7 h-7 rounded object-cover shrink-0" />}
                {draft.stages.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        stages: p.stages
                          .filter((s) => s.id !== st.id)
                          .map((s, i) => ({ ...s, number: i + 1 })),
                      }))
                    }
                    className="text-rose-500 p-1 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="w-full min-w-0 flex flex-col gap-3">
          {draft.questions.map((q, qIdx) => (
            <React.Fragment key={q.id}>
              <div className="w-full min-w-0 bg-white/95 rounded-2xl p-3 sm:p-5 text-slate-900 shadow-lg border border-slate-200 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-extrabold text-xs sm:text-sm">
                      שאלה {qIdx + 1}
                    </span>
                    <select
                      value={q.stageId}
                      onChange={(e) => {
                        const newStageId = e.target.value;
                        updateQuestion(q.id, { stageId: newStageId });
                        setStageReassignedOrder((prev) => [...prev.filter((id) => id !== q.id), q.id]);
                      }}
                      className="rounded-lg border px-2 py-1 text-xs sm:text-sm font-bold bg-slate-50 max-w-[150px]"
                    >
                      {draft.stages.map((s) => (
                        <option key={s.id} value={s.id}>
                          שלב {s.number}: {s.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={q.type}
                      onChange={(e) => updateQuestion(q.id, { type: e.target.value as QuestionType })}
                      className="rounded-lg border px-2 py-1 text-xs sm:text-sm font-bold bg-amber-50 max-w-[180px]"
                    >
                      {QUESTION_TYPE_LABELS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <label className="text-[11px] font-bold flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-lg">
                      ניקוד:
                      <input
                        type="number"
                        value={q.points}
                        onChange={(e) => updateQuestion(q.id, { points: parseInt(e.target.value || '100', 10) })}
                        className="w-12 bg-white rounded border px-1 text-center"
                      />
                    </label>
                    <label className="text-[11px] font-bold flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-lg">
                      שניות:
                      <input
                        type="number"
                        value={q.timeLimit}
                        onChange={(e) => updateQuestion(q.id, { timeLimit: parseInt(e.target.value || '20', 10) })}
                        className="w-11 bg-white rounded border px-1 text-center"
                      />
                    </label>
                    <button type="button" onClick={() => moveQuestion(qIdx, -1)} className="p-1.5 rounded-lg bg-slate-100">
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => moveQuestion(qIdx, 1)} className="p-1.5 rounded-lg bg-slate-100">
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    {draft.questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, questions: p.questions.filter((x) => x.id !== q.id) }))}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 10 שאלת וידאו: שדה קישור לסרטון */}
                {q.type === 'video' && (
                  <div className="flex flex-col gap-1 bg-sky-50 p-3 rounded-xl border border-sky-200 min-w-0">
                    <label className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-sky-600" />
                      <span>קישור לסרטון (YouTube / Google Drive / קישור MP4 ישיר):</span>
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={q.videoUrl || ''}
                      onChange={(e) => updateQuestion(q.id, { videoUrl: e.target.value })}
                      placeholder="https://www.youtube.com/watch?v=... או https://drive.google.com/file/d/..."
                      className="w-full min-w-0 rounded-xl border border-sky-300 bg-white px-3 py-2 text-sm font-mono"
                    />
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-start min-w-0">
                  <textarea
                    rows={2}
                    dir={draft.direction}
                    value={q.questionText}
                    onChange={(e) => updateQuestion(q.id, { questionText: e.target.value })}
                    placeholder="ניסוח השאלה (תומך עברית, אנגלית וערבית עם תשכיל)..."
                    className="flex-1 w-full min-w-0 rounded-xl border-2 border-slate-200 px-3 py-2 font-bold tashkeel-safe text-base"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold flex items-center gap-1 cursor-pointer">
                      <ImagePlus className="w-4 h-4" />
                      <span>{uploadingKey === q.id ? 'מעלה...' : 'תמונת שאלה'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleImageUpload(e.target.files?.[0], 'questions', q.id, (url) =>
                            updateQuestion(q.id, { imageUrl: url })
                          )
                        }
                      />
                    </label>
                    {q.imageUrl && (
                      <img src={q.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover border" />
                    )}
                  </div>
                </div>

                {/* 01 & 10 רב ברירה ושאלת וידאו */}
                {(q.type === 'mc' || q.type === 'video') && (
                  <div className="flex flex-col gap-2 min-w-0">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold text-slate-600">תשובות (עד 5) — סמן ב-V את הנכונה:</span>
                      <button
                        type="button"
                        onClick={() => updateQuestion(q.id, { multiSelect: !q.multiSelect })}
                        className={
                          'px-3 py-1 rounded-lg text-xs font-extrabold border ' +
                          (q.multiSelect
                            ? 'bg-indigo-600 text-white border-indigo-700'
                            : 'bg-slate-100 text-slate-700 border-slate-300')
                        }
                      >
                        {q.multiSelect ? 'מצב Multi-Select פעיל ✓' : 'הפעל ריבוי תשובות נכונות'}
                      </button>
                    </div>
                    {(q.options || []).map((opt, oIdx) => (
                      <div key={opt.id} className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={opt.isCorrect}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            const nextOpts = (q.options || []).map((o) =>
                              o.id === opt.id
                                ? { ...o, isCorrect: checked }
                                : q.multiSelect
                                ? o
                                : { ...o, isCorrect: false }
                            );
                            updateQuestion(q.id, { options: nextOpts });
                          }}
                          className="w-5 h-5 accent-emerald-600 shrink-0"
                        />
                        <input
                          dir={draft.direction}
                          value={opt.text}
                          onChange={(e) =>
                            updateQuestion(q.id, {
                              options: (q.options || []).map((o) =>
                                o.id === opt.id ? { ...o, text: e.target.value } : o
                              ),
                            })
                          }
                          placeholder={'אפשרות ' + (oIdx + 1)}
                          className="flex-1 min-w-0 rounded-xl border px-3 py-1.5 text-sm font-semibold tashkeel-safe"
                        />
                        <label className="p-1.5 rounded-lg bg-slate-100 cursor-pointer shrink-0" title="תמונה לתשובה">
                          <ImagePlus className="w-4 h-4 text-slate-600" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleImageUpload(e.target.files?.[0], 'options', opt.id, (url) =>
                                updateQuestion(q.id, {
                                  options: (q.options || []).map((o) =>
                                    o.id === opt.id ? { ...o, imageUrl: url } : o
                                  ),
                                })
                              )
                            }
                          />
                        </label>
                        {opt.imageUrl && <img src={opt.imageUrl} alt="" className="w-8 h-8 rounded object-cover shrink-0" />}
                        {(q.options || []).length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(q.id, {
                                options: (q.options || []).filter((o) => o.id !== opt.id),
                              })
                            }
                            className="text-rose-500 p-1 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    {(q.options || []).length < 5 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion(q.id, {
                            options: [...(q.options || []), { id: uid(), text: '', isCorrect: false }],
                          })
                        }
                        className="self-start px-3 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-extrabold"
                      >
                        + הוסף אפשרות
                      </button>
                    )}
                  </div>
                )}

                {q.type === 'fill_blank' && (
                  <div className="flex flex-col gap-2 min-w-0 bg-slate-50 p-3 rounded-xl border">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        תשובות נכונות אפשריות (למיקום במשפט כתוב ___):
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion(q.id, {
                            questionText:
                              q.questionText +
                              (q.questionText.endsWith(' ') || !q.questionText ? '' : ' ') +
                              '___',
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold"
                      >
                        + מקם ___ במשפט
                      </button>
                    </div>
                    {(q.blankAnswers && q.blankAnswers.length > 0 ? q.blankAnswers : ['']).map((ans, aIdx) => (
                      <div key={aIdx} className="flex items-center gap-2 min-w-0">
                        <input
                          dir={draft.direction}
                          value={ans}
                          onChange={(e) => {
                            const base = q.blankAnswers && q.blankAnswers.length > 0 ? [...q.blankAnswers] : [''];
                            base[aIdx] = e.target.value;
                            updateQuestion(q.id, { blankAnswers: base });
                          }}
                          placeholder={'תשובה אפשרית ' + (aIdx + 1)}
                          className="flex-1 min-w-0 rounded-xl border px-3 py-1.5 text-sm font-bold tashkeel-safe bg-white"
                        />
                        {(q.blankAnswers || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(q.id, {
                                blankAnswers: (q.blankAnswers || []).filter((_, i) => i !== aIdx),
                              })
                            }
                            className="text-rose-500 p-1 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(q.id, {
                          blankAnswers: [...(q.blankAnswers && q.blankAnswers.length ? q.blankAnswers : ['']), ''],
                        })
                      }
                      className="self-start px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-extrabold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> הוסף תשובה אפשרית
                    </button>
                  </div>
                )}

                {q.type === 'true_false' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateQuestion(q.id, { trueFalseAnswer: true })}
                      className={
                        'flex-1 py-2 rounded-xl font-bold border-2 ' +
                        (q.trueFalseAnswer ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-slate-700')
                      }
                    >
                      נכון (אמת)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQuestion(q.id, { trueFalseAnswer: false })}
                      className={
                        'flex-1 py-2 rounded-xl font-bold border-2 ' +
                        (!q.trueFalseAnswer ? 'bg-rose-600 text-white border-rose-700' : 'bg-white text-slate-700')
                      }
                    >
                      לא נכון (שקר)
                    </button>
                  </div>
                )}

                {q.type === 'open_ended' && (
                  <input
                    dir={draft.direction}
                    value={(q.openAcceptedAnswers || []).join('|')}
                    onChange={(e) =>
                      updateQuestion(q.id, {
                        openAcceptedAnswers: e.target.value.split('|'),
                      })
                    }
                    placeholder="מילות מפתח לאישור אוטומטי (מופרד ב- |) או השאר ריק לאישור ידני של המורה"
                    className="w-full min-w-0 rounded-xl border px-3 py-2 text-sm tashkeel-safe"
                  />
                )}

                {q.type === 'passage' && (
                  <div className="flex flex-col gap-2 bg-amber-50 p-3 rounded-xl border border-amber-200 min-w-0">
                    <textarea
                      rows={3}
                      dir={draft.direction}
                      value={q.passageText || ''}
                      onChange={(e) => updateQuestion(q.id, { passageText: e.target.value })}
                      placeholder="הדבק כאן את קטע הקריאה המלא..."
                      className="w-full min-w-0 rounded-xl border p-2.5 text-sm tashkeel-safe bg-white"
                    />
                    {(q.subQuestions || []).map((sub, sIdx) => (
                      <div key={sub.id} className="bg-white p-2.5 rounded-xl border flex flex-col gap-2 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-amber-800">תת-שאלה {sIdx + 1}</span>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={sub.type}
                              onChange={(e) =>
                                updateQuestion(q.id, {
                                  subQuestions: (q.subQuestions || []).map((s) =>
                                    s.id === sub.id ? { ...s, type: e.target.value as SubQuestion['type'] } : s
                                  ),
                                })
                              }
                              className="rounded border px-2 py-0.5 text-xs font-bold"
                            >
                              <option value="mc">רב ברירה</option>
                              <option value="fill_blank">השלמת חסר</option>
                              <option value="true_false">אמת/שקר</option>
                              <option value="open_ended">פתוחה</option>
                            </select>
                            <input
                              type="number"
                              value={sub.timeLimit}
                              onChange={(e) =>
                                updateQuestion(q.id, {
                                  subQuestions: (q.subQuestions || []).map((s) =>
                                    s.id === sub.id ? { ...s, timeLimit: parseInt(e.target.value || '20', 10) } : s
                                  ),
                                })
                              }
                              className="w-12 rounded border px-1 text-xs text-center"
                              title="שניות לתת-שאלה"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  subQuestions: (q.subQuestions || []).filter((s) => s.id !== sub.id),
                                })
                              }
                              className="text-rose-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <input
                          dir={draft.direction}
                          value={sub.questionText}
                          onChange={(e) =>
                            updateQuestion(q.id, {
                              subQuestions: (q.subQuestions || []).map((s) =>
                                s.id === sub.id ? { ...s, questionText: e.target.value } : s
                              ),
                            })
                          }
                          placeholder="ניסוח תת-השאלה..."
                          className="w-full min-w-0 rounded-lg border px-2.5 py-1.5 text-sm font-bold tashkeel-safe"
                        />
                        {sub.type === 'mc' && (
                          <div className="flex flex-col gap-1">
                            {sub.options.map((opt, oi) => (
                              <div key={opt.id} className="flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={opt.isCorrect}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      subQuestions: (q.subQuestions || []).map((s) =>
                                        s.id === sub.id
                                          ? {
                                              ...s,
                                              options: s.options.map((o) =>
                                                o.id === opt.id ? { ...o, isCorrect: e.target.checked } : o
                                              ),
                                            }
                                          : s
                                      ),
                                    })
                                  }
                                />
                                <input
                                  dir={draft.direction}
                                  value={opt.text}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      subQuestions: (q.subQuestions || []).map((s) =>
                                        s.id === sub.id
                                          ? {
                                              ...s,
                                              options: s.options.map((o) =>
                                                o.id === opt.id ? { ...o, text: e.target.value } : o
                                              ),
                                            }
                                          : s
                                      ),
                                    })
                                  }
                                  placeholder={'תשובה ' + (oi + 1)}
                                  className="flex-1 min-w-0 rounded border px-2 py-1 text-xs tashkeel-safe"
                                />
                              </div>
                            ))}
                            {sub.options.length < 5 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(q.id, {
                                    subQuestions: (q.subQuestions || []).map((s) =>
                                      s.id === sub.id
                                        ? { ...s, options: [...s.options, { id: uid(), text: '', isCorrect: false }] }
                                        : s
                                    ),
                                  })
                                }
                                className="self-start text-xs font-bold text-indigo-700"
                              >
                                + אפשרות
                              </button>
                            )}
                          </div>
                        )}
                        {sub.type === 'fill_blank' && (
                          <input
                            dir={draft.direction}
                            value={(sub.blankAnswers || []).join('|')}
                            onChange={(e) =>
                              updateQuestion(q.id, {
                                subQuestions: (q.subQuestions || []).map((s) =>
                                  s.id === sub.id ? { ...s, blankAnswers: e.target.value.split('|') } : s
                                ),
                              })
                            }
                            placeholder="תשובות אפשריות מופרדות ב- |"
                            className="w-full min-w-0 rounded border px-2.5 py-1 text-xs tashkeel-safe"
                          />
                        )}
                        {sub.type === 'true_false' && (
                          <div className="flex gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  subQuestions: (q.subQuestions || []).map((s) =>
                                    s.id === sub.id ? { ...s, trueFalseAnswer: true } : s
                                  ),
                                })
                              }
                              className={'px-3 py-1 rounded font-bold ' + (sub.trueFalseAnswer ? 'bg-emerald-600 text-white' : 'bg-slate-100')}
                            >
                              אמת
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  subQuestions: (q.subQuestions || []).map((s) =>
                                    s.id === sub.id ? { ...s, trueFalseAnswer: false } : s
                                  ),
                                })
                              }
                              className={'px-3 py-1 rounded font-bold ' + (!sub.trueFalseAnswer ? 'bg-rose-600 text-white' : 'bg-slate-100')}
                            >
                              שקר
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(q.id, {
                          subQuestions: [
                            ...(q.subQuestions || []),
                            {
                              id: uid(),
                              type: 'mc',
                              questionText: '',
                              options: [
                                { id: uid(), text: '', isCorrect: true },
                                { id: uid(), text: '', isCorrect: false },
                              ],
                              trueFalseAnswer: true,
                              points: 100,
                              timeLimit: 20,
                            },
                          ],
                        })
                      }
                      className="self-start px-3 py-1.5 rounded-lg bg-amber-200 text-amber-950 font-extrabold text-xs"
                    >
                      + הוסף תת-שאלה לקטע
                    </button>
                  </div>
                )}

                {q.type === 'match' && (
                  <div className="flex flex-col gap-2 min-w-0">
                    {(q.matchPairs || []).map((pair, pIdx) => (
                      <div key={pair.id} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center min-w-0">
                        <input
                          dir={draft.direction}
                          value={pair.left}
                          onChange={(e) =>
                            updateQuestion(q.id, {
                              matchPairs: (q.matchPairs || []).map((p) =>
                                p.id === pair.id ? { ...p, left: e.target.value } : p
                              ),
                            })
                          }
                          placeholder={'מושג ימין ' + (pIdx + 1)}
                          className="w-full min-w-0 rounded-lg border px-2.5 py-1.5 text-sm tashkeel-safe"
                        />
                        <div className="flex items-center gap-1.5 min-w-0">
                          <input
                            dir={draft.direction}
                            value={pair.right}
                            onChange={(e) =>
                              updateQuestion(q.id, {
                                matchPairs: (q.matchPairs || []).map((p) =>
                                  p.id === pair.id ? { ...p, right: e.target.value } : p
                                ),
                              })
                            }
                            placeholder={'התאמה ' + (pIdx + 1)}
                            className="flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-sm tashkeel-safe"
                          />
                          {(q.matchPairs || []).length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  matchPairs: (q.matchPairs || []).filter((p) => p.id !== pair.id),
                                })
                              }
                              className="text-rose-500 p-1 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(q.id, {
                          matchPairs: [...(q.matchPairs || []), { id: uid(), left: '', right: '' }],
                        })
                      }
                      className="self-start px-3 py-1 rounded-lg bg-indigo-50 text-indigo-800 text-xs font-extrabold"
                    >
                      + הוסף זוג
                    </button>
                  </div>
                )}

                {q.type === 'reorder' && (
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-slate-600">הרשימה בסדר הנכון (מלמעלה למטה):</span>
                    {(q.reorderItems || []).map((item, iIdx) => (
                      <div key={iIdx} className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold w-5">{iIdx + 1}.</span>
                        <input
                          dir={draft.direction}
                          value={item}
                          onChange={(e) => {
                            const next = [...(q.reorderItems || [])];
                            next[iIdx] = e.target.value;
                            updateQuestion(q.id, { reorderItems: next });
                          }}
                          className="flex-1 min-w-0 rounded-lg border px-2.5 py-1 text-sm tashkeel-safe"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => updateQuestion(q.id, { reorderItems: [...(q.reorderItems || []), ''] })}
                      className="self-start px-3 py-1 rounded-lg bg-indigo-50 text-indigo-800 text-xs font-extrabold"
                    >
                      + הוסף ערך לסידור
                    </button>
                  </div>
                )}

                {q.type === 'drag_drop' && (
                  <div className="flex flex-col gap-2 min-w-0 bg-slate-50 p-3 rounded-xl border">
                    <textarea
                      rows={2}
                      dir={draft.direction}
                      value={q.dragDropText || ''}
                      onChange={(e) => updateQuestion(q.id, { dragDropText: e.target.value })}
                      placeholder="הקלד משפט מלא ואז לחץ למטה על המילים שיוסתרו ויעברו למחסן המילים..."
                      className="w-full min-w-0 rounded-xl border p-2 text-sm tashkeel-safe bg-white"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {(q.dragDropText || '')
                        .split(/\s+/)
                        .filter(Boolean)
                        .map((word, wIdx) => {
                          const active = (q.dragDropWordIndices || []).includes(wIdx);
                          return (
                            <button
                              key={word + '_' + wIdx}
                              type="button"
                              onClick={() => {
                                const cur = q.dragDropWordIndices || [];
                                const next = active ? cur.filter((i) => i !== wIdx) : [...cur, wIdx].sort((a, b) => a - b);
                                updateQuestion(q.id, { dragDropWordIndices: next });
                              }}
                              className={
                                'px-2.5 py-1 rounded-lg text-xs font-bold border ' +
                                (active ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white text-slate-800')
                              }
                            >
                              {word}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                {q.type === 'categorize' && (
                  <div className="flex flex-col gap-2 min-w-0">
                    {(q.categories || []).map((cat) => (
                      <div key={cat.id} className="p-2.5 rounded-xl border bg-slate-50 flex flex-col gap-1.5 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            dir={draft.direction}
                            value={cat.name}
                            onChange={(e) =>
                              updateQuestion(q.id, {
                                categories: (q.categories || []).map((c) =>
                                  c.id === cat.id ? { ...c, name: e.target.value } : c
                                ),
                              })
                            }
                            placeholder="שם קטגוריה"
                            className="flex-1 min-w-0 rounded-lg border px-2.5 py-1 text-sm font-extrabold bg-white tashkeel-safe"
                          />
                          {(q.categories || []).length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  categories: (q.categories || []).filter((c) => c.id !== cat.id),
                                })
                              }
                              className="text-rose-500 p-1 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {cat.items.map((it, itIdx) => (
                            <input
                              key={itIdx}
                              dir={draft.direction}
                              value={it}
                              onChange={(e) =>
                                updateQuestion(q.id, {
                                  categories: (q.categories || []).map((c) =>
                                    c.id === cat.id
                                      ? { ...c, items: c.items.map((v, vi) => (vi === itIdx ? e.target.value : v)) }
                                      : c
                                  ),
                                })
                              }
                              placeholder="ערך..."
                              className="w-28 rounded-lg border px-2 py-1 text-xs bg-white tashkeel-safe"
                            />
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(q.id, {
                                categories: (q.categories || []).map((c) =>
                                  c.id === cat.id ? { ...c, items: [...c.items, ''] } : c
                                ),
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold"
                          >
                            + ערך
                          </button>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(q.id, {
                          categories: [...(q.categories || []), { id: uid(), name: 'קטגוריה חדשה', items: [''] }],
                        })
                      }
                      className="self-start px-3 py-1 rounded-lg bg-indigo-50 text-indigo-800 text-xs font-extrabold"
                    >
                      + הוסף קטגוריה
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 min-w-0">
                  <input
                    dir={draft.direction}
                    value={q.feedback || ''}
                    onChange={(e) => updateQuestion(q.id, { feedback: e.target.value })}
                    placeholder="פידבק להצגה לאחר מענה (אופציונלי)..."
                    className="w-full min-w-0 rounded-xl border px-3 py-1.5 text-xs sm:text-sm tashkeel-safe"
                  />
                  <input
                    dir={draft.direction}
                    value={q.hint || ''}
                    onChange={(e) => updateQuestion(q.id, { hint: e.target.value })}
                    placeholder="רמז אופציונלי (Hint)..."
                    className="w-full min-w-0 rounded-xl border px-3 py-1.5 text-xs sm:text-sm tashkeel-safe"
                  />
                </div>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => insertQuestionAfter(qIdx)}
                  className="px-3 py-1 rounded-full bg-white/85 hover:bg-white text-indigo-700 font-extrabold text-xs shadow flex items-center gap-1 border border-indigo-200"
                >
                  <Plus className="w-3.5 h-3.5" /> הוסף שאלה כאן
                </button>
              </div>
            </React.Fragment>
          ))}
        </section>

        <div className="flex justify-center pt-4 pb-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="px-6 py-3 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-2xl border-2 border-slate-900 flex items-center gap-2"
          >
            <ArrowUp className="w-4 h-4" /> חזרה לראש הדף
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="fixed bottom-4 left-4 z-50 px-4 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm shadow-2xl border-2 border-slate-900 flex items-center gap-1.5"
      >
        <ArrowUp className="w-4 h-4" /> לראש הדף
      </button>

      {/* חלונית ייצוא שאלות למשחק אחר של אותו מורה */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white text-slate-900 rounded-3xl max-w-xl w-full max-h-[88dvh] flex flex-col p-4 sm:p-6 shadow-2xl gap-3">
            <div className="flex items-center justify-between border-b pb-2.5 shrink-0">
              <h3 className="text-xl font-black flex items-center gap-2">
                <Send className="w-5 h-5 text-sky-600" />
                <span>ייצוא שאלות למשחק אחר</span>
              </h3>
              <button type="button" onClick={() => setShowExportModal(false)} className="p-1">
                <X className="w-6 h-6" />
              </button>
            </div>

            {myTargetGames.length === 0 ? (
              <div className="py-8 text-center text-slate-600 font-bold text-sm">
                אין עדיין משחק נוסף ששמור תחת המשתמש שלך ({authCode}).
                <br />
                יש ליצור ולשמור משחק נוסף לפני שניתן לייצא אליו שאלות.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>1. סמן את השאלות לייצוא ({exportSelectedIds.length} נבחרו):</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setExportSelectedIds(draft.questions.map((q) => q.id))}
                      className="text-indigo-700 hover:underline"
                    >
                      בחר הכל
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportSelectedIds([])}
                      className="text-slate-500 hover:underline"
                    >
                      נקה בחירה
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto border rounded-2xl p-2 flex flex-col gap-1.5 bg-slate-50 min-h-[160px]">
                  {draft.questions.map((q, idx) => {
                    const checked = exportSelectedIds.includes(q.id);
                    const st = draft.stages.find((s) => s.id === q.stageId);
                    const typeLbl = QUESTION_TYPE_LABELS.find((t) => t.id === q.type)?.label || q.type;
                    return (
                      <label
                        key={q.id}
                        className={
                          'flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ' +
                          (checked ? 'bg-sky-50 border-sky-400' : 'bg-white border-slate-200')
                        }
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setExportSelectedIds((p) => [...p, q.id]);
                            else setExportSelectedIds((p) => p.filter((id) => id !== q.id));
                          }}
                          className="w-4 h-4 mt-1 accent-sky-600 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-slate-500">
                            שאלה {idx + 1} • {st ? 'שלב ' + st.number : ''} • {typeLbl}
                          </div>
                          <div className="font-bold text-sm tashkeel-safe break-words">
                            {q.questionText || '(שאלה ללא טקסט)'}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-1.5 shrink-0 pt-1">
                  <label className="text-xs font-bold">2. בחר את משחק היעד (מתוך המשחקים שלך):</label>
                  <select
                    value={exportTargetGameId}
                    onChange={(e) => setExportTargetGameId(e.target.value)}
                    className="w-full rounded-xl border-2 border-slate-300 px-3 py-2 font-bold bg-white"
                  >
                    {myTargetGames.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title} (קוד: {g.pin_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowExportModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-200 text-slate-800 font-bold text-sm"
                  >
                    ביטול
                  </button>
                  <button
                    type="button"
                    disabled={exporting || exportSelectedIds.length === 0 || !exportTargetGameId}
                    onClick={handleExportQuestions}
                    className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-extrabold text-sm shadow"
                  >
                    {exporting ? 'מייצא...' : 'ייצא ' + exportSelectedIds.length + ' שאלות למשחק'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </ThemeBackground>
  );
};
