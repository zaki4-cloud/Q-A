import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Download,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  Music,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { ThemeBackground } from './ThemeBackground';
import { TeacherLiveControl } from './TeacherLiveControl';
import { THEMES } from '../data/themes';
import { downloadCsvTemplate, importQuestionsFromCsv } from '../lib/csvHelper';
import { supabase, uploadImageAsset } from '../lib/supabase';
import {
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
const generatePin = () => String(Math.floor(100000 + Math.random() * 900000));

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mc: '01. רב ברירה (Multiple Choice)',
  fill_blank: '02. השלמת חסר (Fill the Blank)',
  true_false: '03. אמת / שקר (True/False)',
  open_ended: '04. שאלה פתוחה (Open Ended)',
  passage: '05. קטע קריאה + שאלות (Passage)',
  match: '06. התאמת זוגות (Match)',
  reorder: '07. סידור פריטים (Reorder)',
  drag_drop: '08. מחסן מילים בגרירה (Drag & Drop)',
  categorize: '09. מיון פריטים לעמודות (Categorize)',
};

function createEmptyQuestion(stageId: string, type: QuestionType = 'mc'): Question {
  return {
    id: uid(),
    stageId,
    type,
    questionText: '',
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
    openAcceptedAnswers: [],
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

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ onBackHome }) => {
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [currentUser, setCurrentUser] = useState<TeacherPassword | null>(null);

  // ניהול סיסמאות (לאדמין Z0404 בלבד)
  const [passwords, setPasswords] = useState<TeacherPassword[]>([]);
  const [newPassCode, setNewPassCode] = useState('');
  const [newPassLabel, setNewPassLabel] = useState('');
  const [showPassManager, setShowPassManager] = useState(false);

  // רשימת משחקים בענן
  const [games, setGames] = useState<GameRecord[]>([]);
  const [activeGame, setActiveGame] = useState<GameRecord | null>(null);
  const [liveSession, setLiveSession] = useState<GameSession | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [showAudioSettings, setShowAudioSettings] = useState(false);

  // התחברות מורה מול Supabase
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const code = passwordInput.trim();
    if (!code) return;

    const { data, error } = await supabase
      .from('teacher_passwords')
      .select('*')
      .eq('code', code)
      .maybeSingle();

    if (error || !data) {
      setAuthError('סיסמה שגויה. נסה שנית.');
      return;
    }
    setCurrentUser(data as TeacherPassword);
  };

  const loadWorkspace = async (user: TeacherPassword) => {
    // מורים רואים את המשחקים האישיים שלהם + יורשים את משחקי העל של האדמין Z0404
    const { data: gData } = await supabase
      .from('games')
      .select('*')
      .or(`owner_code.eq.${user.code},owner_code.eq.Z0404`)
      .order('updated_at', { ascending: false });

    if (gData) setGames(gData as GameRecord[]);

    if (user.is_admin) {
      const { data: pData } = await supabase
        .from('teacher_passwords')
        .select('*')
        .order('created_at', { ascending: true });
      if (pData) setPasswords(pData as TeacherPassword[]);
    }
  };

  useEffect(() => {
    if (currentUser) loadWorkspace(currentUser);
  }, [currentUser?.code]);

  // הוספת סיסמת מורה (עד 5 סיסמאות נוספות מלבד Z0404)
  const addTeacherPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser?.is_admin) return;
    const extraCount = passwords.filter((p) => !p.is_admin).length;
    if (extraCount >= 5) {
      alert('ניתן להוסיף עד 5 סיסמאות מורים בנוסף לסיסמת האדמין.');
      return;
    }
    const clean = newPassCode.trim();
    if (!clean) return;
    const { error } = await supabase.from('teacher_passwords').insert({
      code: clean,
      label: newPassLabel.trim() || `מורה ${extraCount + 1}`,
      is_admin: false,
    });
    if (error) {
      alert(`לא ניתן להוסיף סיסמה: ${error.message}`);
      return;
    }
    setNewPassCode('');
    setNewPassLabel('');
    loadWorkspace(currentUser);
  };

  const deleteTeacherPassword = async (pw: TeacherPassword) => {
    if (pw.is_admin || !currentUser?.is_admin) return;
    if (!confirm(`למחוק את הסיסמה "${pw.code}"?`)) return;
    await supabase.from('teacher_passwords').delete().eq('id', pw.id);
    loadWorkspace(currentUser);
  };

  const createNewGame = () => {
    if (!currentUser) return;
    const firstStage: Stage = { id: `stage_${uid()}`, number: 1, name: 'שלב 1' };
    setActiveGame({
      id: '',
      pin_code: generatePin(),
      title: 'משחק חדש',
      owner_code: currentUser.code,
      theme: 'classic',
      direction: 'rtl',
      font_size: 'lg',
      audio_urls: {},
      stages: [firstStage],
      questions: [createEmptyQuestion(firstStage.id, 'mc')],
    });
  };

  // ולידציה לפני שמירה (בדיקה שבכל שאלת רב-ברירה סומנה תשובה נכונה)
  const validateGameBeforeSave = (game: GameRecord): string | null => {
    if (!game.title.trim()) return 'יש להזין שם למשחק.';
    if (game.questions.length === 0) return 'יש להוסיף לפחות שאלה אחת למשחק.';

    for (let i = 0; i < game.questions.length; i++) {
      const q = game.questions[i];
      if (q.type === 'mc') {
        const hasCorrect = (q.options || []).some((o) => o.isCorrect);
        if (!hasCorrect) {
          return `בשאלה מספר ${i + 1} חובה לסמן לפחות תשובה נכונה אחת (V) לפני השמירה!`;
        }
      }
      if (q.type === 'passage') {
        for (let j = 0; j < (q.subQuestions || []).length; j++) {
          const sq = q.subQuestions![j];
          if (sq.type === 'mc' && !(sq.options || []).some((o) => o.isCorrect)) {
            return `בשאלה מספר ${i + 1} (תת-שאלה ${j + 1}) חובה לסמן תשובה נכונה!`;
          }
        }
      }
    }
    return null;
  };

  const saveGame = async (): Promise<GameRecord | null> => {
    if (!activeGame || !currentUser) return null;
    const errMsg = validateGameBeforeSave(activeGame);
    if (errMsg) {
      alert(errMsg);
      return null;
    }

    setSaving(true);
    try {
      // אם מורה רגיל עורך משחק שירש מהאדמין, נשמר עותק אישי בסביבה של המורה
      const isInheritedTemplate =
        !currentUser.is_admin && activeGame.id && activeGame.owner_code === 'Z0404';

      const payload = {
        pin_code: isInheritedTemplate ? generatePin() : activeGame.pin_code || generatePin(),
        title: isInheritedTemplate ? `${activeGame.title} (עותק אישי)` : activeGame.title.trim(),
        owner_code: currentUser.code,
        theme: activeGame.theme,
        direction: activeGame.direction,
        font_size: activeGame.font_size,
        audio_urls: activeGame.audio_urls || {},
        stages: activeGame.stages,
        questions: activeGame.questions,
        updated_at: new Date().toISOString(),
      };

      let saved: GameRecord;
      if (!activeGame.id || isInheritedTemplate) {
        const { data, error } = await supabase.from('games').insert(payload).select().single();
        if (error) throw error;
        saved = data as GameRecord;
      } else {
        const { data, error } = await supabase
          .from('games')
          .update(payload)
          .eq('id', activeGame.id)
          .select()
          .single();
        if (error) throw error;
        saved = data as GameRecord;
      }

      setActiveGame(saved);
      await loadWorkspace(currentUser);
      return saved;
    } catch (err) {
      alert(`שגיאה בשמירה: ${(err as Error).message}`);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const launchSession = async (mode: 'live' | 'self') => {
    const saved = await saveGame();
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

    if (error) {
      alert(`שגיאה בפתיחת המשחק: ${error.message}`);
      return;
    }
    setLiveSession(data as GameSession);
  };

  const handleImageUpload = async (
    file: File | undefined,
    folder: 'questions' | 'options' | 'stages',
    key: string,
    onUrl: (url: string) => void
  ) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const url = await uploadImageAsset(file, folder);
      onUrl(url);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeGame) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const { stages, questions } = importQuestionsFromCsv(String(reader.result || ''));
        setActiveGame({
          ...activeGame,
          stages: stages.length ? stages : activeGame.stages,
          questions: [...activeGame.questions, ...questions],
        });
        alert(`נטענו בהצלחה ${questions.length} שאלות! כעת ניתן לערוך ולהוסיף תמונות מהמחשב.`);
      } catch (err) {
        alert(`שגיאה בקריאת הקובץ: ${(err as Error).message}`);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  // עזר לעדכון שאלה
  const updateQuestion = (qIdx: number, patch: Partial<Question>) => {
    if (!activeGame) return;
    const next = [...activeGame.questions];
    next[qIdx] = { ...next[qIdx], ...patch };
    setActiveGame({ ...activeGame, questions: next });
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    if (!activeGame) return;
    const target = idx + dir;
    if (target < 0 || target >= activeGame.questions.length) return;
    const next = [...activeGame.questions];
    [next[idx], next[target]] = [next[target], next[idx]];
    setActiveGame({ ...activeGame, questions: next });
  };

  const insertQuestionAt = (insertIdx: number) => {
    if (!activeGame) return;
    const defaultStage = activeGame.stages[0]?.id || '';
    const next = [...activeGame.questions];
    next.splice(insertIdx, 0, createEmptyQuestion(defaultStage, 'mc'));
    setActiveGame({ ...activeGame, questions: next });
  };

  // מסך שליטה חי כשהמורה הפעיל משחק
  if (liveSession && activeGame) {
    return (
      <TeacherLiveControl
        game={activeGame}
        initialSession={liveSession}
        onExit={() => setLiveSession(null)}
      />
    );
  }

  // מסך כניסת מורה
  if (!currentUser) {
    return (
      <ThemeBackground themeId="classic" className="flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md bg-white/95 rounded-3xl shadow-2xl p-7 text-center flex flex-col gap-4"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900">כניסת מורים וניהול</h2>
          <p className="text-sm text-slate-600">הזן את סיסמת האדמין או סיסמת המורה האישית שלך</p>
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="סיסמת כניסה..."
            className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-center text-lg font-bold tracking-widest focus:border-indigo-500 focus:outline-none"
          />
          {authError && <div className="text-rose-600 text-sm font-bold">{authError}</div>}
          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold shadow-lg"
          >
            כניסה למערכת
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="text-sm text-slate-500 hover:text-slate-800 font-bold"
          >
            חזרה למסך הראשי
          </button>
        </form>
      </ThemeBackground>
    );
  }

  return (
    <ThemeBackground themeId={activeGame?.theme || 'classic'} className="p-3 sm:p-6">
      <div className="max-w-6xl mx-auto flex flex-col gap-5">
        {/* סרגל עליון */}
        <div className="bg-slate-950/75 backdrop-blur-md text-white rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-white/15">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-lg">
              שלום, {currentUser.label} {currentUser.is_admin && '👑'}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-white/15">
              סביבה: {currentUser.code}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentUser.is_admin && (
              <button
                onClick={() => setShowPassManager(!showPassManager)}
                className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-sm font-extrabold flex items-center gap-1.5"
              >
                <KeyRound className="w-4 h-4" /> ניהול סיסמאות ({passwords.filter((p) => !p.is_admin).length}/5)
              </button>
            )}
            {activeGame && (
              <button
                onClick={() => setActiveGame(null)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-bold flex items-center gap-1"
              >
                <ArrowRight className="w-4 h-4" /> כל המשחקים
              </button>
            )}
            <button
              onClick={() => {
                setCurrentUser(null);
                setActiveGame(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-600/90 text-sm font-bold"
            >
              התנתק
            </button>
          </div>
        </div>

        {/* ניהול 5 סיסמאות נוספות (לאדמין בלבד) */}
        {showPassManager && currentUser.is_admin && (
          <div className="bg-white/95 rounded-3xl p-5 shadow-xl border border-amber-300 text-slate-900">
            <h3 className="font-extrabold text-lg mb-3 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" /> ניהול סיסמאות מורים (עד 5 סיסמאות נוספות)
            </h3>
            <form onSubmit={addTeacherPassword} className="flex flex-wrap gap-2 mb-4">
              <input
                type="text"
                value={newPassCode}
                onChange={(e) => setNewPassCode(e.target.value)}
                placeholder="סיסמה חדשה (למשל T101)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
              <input
                type="text"
                value={newPassLabel}
                onChange={(e) => setNewPassLabel(e.target.value)}
                placeholder="שם המורה"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> הוסף סיסמה
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {passwords.map((pw) => (
                <div key={pw.id} className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border text-sm">
                  <b>{pw.code}</b>
                  <span className="text-slate-600">({pw.label})</span>
                  {!pw.is_admin && (
                    <button onClick={() => deleteTeacherPassword(pw)} className="text-rose-600 hover:text-rose-800">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* רשימת משחקים שמורים בענן */}
        {!activeGame ? (
          <div className="bg-white/95 rounded-3xl p-6 shadow-2xl text-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-2xl font-extrabold">ספריית המשחקים בענן</h2>
                <p className="text-sm text-slate-500">
                  כולל משחקים אישיים ומשחקי תבנית מהאדמין הראשי
                </p>
              </div>
              <button
                onClick={createNewGame}
                className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center gap-2 shadow-lg"
              >
                <Plus className="w-5 h-5" /> צור משחק חדש
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {games.map((g) => (
                <div
                  key={g.id}
                  className="rounded-2xl border-2 border-slate-200 bg-white p-4 flex flex-col justify-between gap-3 shadow-sm hover:border-indigo-400 transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                        קוד: {g.pin_code}
                      </span>
                      <span className="text-xs text-slate-500">
                        {g.owner_code === 'Z0404' && !currentUser.is_admin ? 'תבנית אדמין' : 'אישי'}
                      </span>
                    </div>
                    <h3 className="font-extrabold text-lg">{g.title}</h3>
                    <div className="text-xs text-slate-500 mt-1">
                      {g.stages.length} שלבים • {g.questions.length} שאלות • {THEMES[g.theme]?.name}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setActiveGame(g)}
                      className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold"
                    >
                      ערוך / הפעל
                    </button>
                    {g.owner_code === currentUser.code && (
                      <button
                        onClick={async () => {
                          if (!confirm(`למחוק את "${g.title}"?`)) return;
                          await supabase.from('games').delete().eq('id', g.id);
                          loadWorkspace(currentUser);
                        }}
                        className="p-2 rounded-xl bg-rose-100 text-rose-700 hover:bg-rose-200"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {games.length === 0 && (
                <p className="text-slate-500 col-span-full text-center py-8">
                  אין עדיין משחקים שמורים. לחץ על "צור משחק חדש" כדי להתחיל!
                </p>
              )}
            </div>
          </div>
        ) : (
          /* עורך המשחק המלא */
          <div className="flex flex-col gap-5">
            {/* הגדרות כלליות, שמירה והפעלה */}
            <div className="bg-white/95 rounded-3xl p-5 shadow-xl text-slate-900 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-600">שם המשחק</label>
                  <input
                    type="text"
                    value={activeGame.title}
                    onChange={(e) => setActiveGame({ ...activeGame, title: e.target.value })}
                    className="w-full mt-1 rounded-xl border-2 border-slate-300 px-3 py-2 font-extrabold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">אווירה (ערכת נושא)</label>
                  <select
                    value={activeGame.theme}
                    onChange={(e) => setActiveGame({ ...activeGame, theme: e.target.value as ThemeId })}
                    className="w-full mt-1 rounded-xl border-2 border-slate-300 px-3 py-2 font-bold"
                  >
                    {Object.values(THEMES).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">קוד כניסה (6 ספרות)</label>
                  <div className="mt-1 rounded-xl bg-slate-100 border px-3 py-2 font-mono font-black text-center text-indigo-700">
                    {activeGame.pin_code}
                  </div>
                </div>
              </div>

              {/* גודל פונט, RTL/LTR, CSV, קבצי MP3 */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveGame({
                        ...activeGame,
                        direction: activeGame.direction === 'rtl' ? 'ltr' : 'rtl',
                      })
                    }
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-extrabold"
                  >
                    כיוון טקסט: {activeGame.direction.toUpperCase()}
                  </button>

                  <select
                    value={activeGame.font_size}
                    onChange={(e) =>
                      setActiveGame({ ...activeGame, font_size: e.target.value as FontSizeLevel })
                    }
                    className="rounded-xl bg-slate-100 border px-3 py-2 text-sm font-bold"
                  >
                    <option value="sm">פונט: רגיל</option>
                    <option value="md">פונט: גדול</option>
                    <option value="lg">פונט: גדול מאוד (מומלץ לניקוד)</option>
                    <option value="xl">פונט: ענק</option>
                  </select>

                  <button
                    type="button"
                    onClick={downloadCsvTemplate}
                    className="px-3 py-2 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-sm font-bold flex items-center gap-1"
                  >
                    <Download className="w-4 h-4" /> הורד תבנית CSV
                  </button>

                  <label className="px-3 py-2 rounded-xl bg-purple-50 text-purple-800 border border-purple-200 text-sm font-bold flex items-center gap-1 cursor-pointer">
                    <Upload className="w-4 h-4" /> טען קובץ CSV
                    <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowAudioSettings(!showAudioSettings)}
                    className="px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-sm font-bold flex items-center gap-1"
                  >
                    <Music className="w-4 h-4" /> קבצי MP3 משלי
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={saveGame}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-extrabold flex items-center gap-1.5 shadow"
                  >
                    <Save className="w-4 h-4" /> {saving ? 'שומר...' : 'שמור בענן'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => launchSession('live')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center gap-1.5 shadow"
                  >
                    <Play className="w-4 h-4" /> הפעל משחק כיתתי חי
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => launchSession('self')}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-extrabold"
                  >
                    הפעל חקר אישי
                  </button>
                </div>
              </div>

              {showAudioSettings && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="sm:col-span-2 font-bold text-amber-900">
                    קישורי MP3 חיצוניים אופציונליים (אם ריק — תופעל המוזיקה המובנית של המערכת):
                  </div>
                  {(['middle_east', 'cyber', 'detective', 'classic', 'countdown'] as const).map((k) => (
                    <input
                      key={k}
                      type="url"
                      placeholder={`קישור MP3 עבור ${k}`}
                      value={activeGame.audio_urls?.[k] || ''}
                      onChange={(e) =>
                        setActiveGame({
                          ...activeGame,
                          audio_urls: { ...(activeGame.audio_urls || {}), [k]: e.target.value },
                        })
                      }
                      className="rounded-lg border px-2.5 py-1.5 bg-white"
                    />
                  ))}
                </div>
              )}
            </div>

            {/* ניהול שלבים */}
            <div className="bg-white/95 rounded-3xl p-5 shadow-xl text-slate-900">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-extrabold text-lg flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-600" /> שלבים במשחק
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setActiveGame({
                      ...activeGame,
                      stages: [
                        ...activeGame.stages,
                        {
                          id: `stage_${uid()}`,
                          number: activeGame.stages.length + 1,
                          name: `שלב ${activeGame.stages.length + 1}`,
                        },
                      ],
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-indigo-100 text-indigo-800 text-sm font-bold flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" /> הוסף שלב
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeGame.stages.map((st, sIdx) => (
                  <div key={st.id} className="p-3 rounded-2xl border bg-slate-50 flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-black flex items-center justify-center shrink-0">
                      {st.number}
                    </span>
                    <input
                      type="text"
                      value={st.name}
                      onChange={(e) => {
                        const next = [...activeGame.stages];
                        next[sIdx] = { ...st, name: e.target.value };
                        setActiveGame({ ...activeGame, stages: next });
                      }}
                      className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-sm font-bold bg-white"
                    />
                    <label className="cursor-pointer p-1.5 rounded-lg bg-white border hover:bg-indigo-50" title="העלה אייקון לשלב">
                      {st.imageUrl ? (
                        <img src={st.imageUrl} alt="" className="w-6 h-6 rounded object-cover" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-slate-600" />
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleImageUpload(e.target.files?.[0], 'stages', st.id, (url) => {
                            const next = [...activeGame.stages];
                            next[sIdx] = { ...st, imageUrl: url };
                            setActiveGame({ ...activeGame, stages: next });
                          })
                        }
                      />
                    </label>
                    {activeGame.stages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = activeGame.stages.filter((x) => x.id !== st.id);
                          setActiveGame({ ...activeGame, stages: next });
                        }}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* רשימת השאלות + הוספה בין שאלות */}
            <div className="flex flex-col gap-3">
              {activeGame.questions.map((q, qIdx) => (
                <React.Fragment key={q.id}>
                  <div className="bg-white/95 rounded-3xl p-5 shadow-xl text-slate-900 border-2 border-white flex flex-col gap-3">
                    {/* כותרת שאלה, שלב, סוג, ניקוד וזמן */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-3 py-1 rounded-xl bg-indigo-600 text-white font-black">
                          שאלה {qIdx + 1}
                        </span>
                        <select
                          value={q.stageId}
                          onChange={(e) => updateQuestion(qIdx, { stageId: e.target.value })}
                          className="rounded-xl border px-2.5 py-1.5 text-sm font-bold bg-slate-50"
                        >
                          {activeGame.stages.map((st) => (
                            <option key={st.id} value={st.id}>
                              שלב {st.number}: {st.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={q.type}
                          onChange={(e) => updateQuestion(qIdx, { type: e.target.value as QuestionType })}
                          className="rounded-xl border px-2.5 py-1.5 text-sm font-bold bg-indigo-50 text-indigo-950"
                        >
                          {Object.entries(QUESTION_TYPE_LABELS).map(([val, lbl]) => (
                            <option key={val} value={val}>{lbl}</option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs font-bold flex items-center gap-1">
                          ניקוד:
                          <input
                            type="number"
                            min={10}
                            step={10}
                            value={q.points}
                            onChange={(e) => updateQuestion(qIdx, { points: parseInt(e.target.value, 10) || 100 })}
                            className="w-16 rounded-lg border px-2 py-1 text-center font-bold"
                          />
                        </label>
                        <label className="text-xs font-bold flex items-center gap-1">
                          זמן (שנ׳):
                          <input
                            type="number"
                            min={5}
                            value={q.timeLimit}
                            onChange={(e) => updateQuestion(qIdx, { timeLimit: parseInt(e.target.value, 10) || 20 })}
                            className="w-16 rounded-lg border px-2 py-1 text-center font-bold"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => moveQuestion(qIdx, -1)}
                          disabled={qIdx === 0}
                          className="p-1.5 rounded-lg bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestion(qIdx, 1)}
                          disabled={qIdx === activeGame.questions.length - 1}
                          className="p-1.5 rounded-lg bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveGame({
                              ...activeGame,
                              questions: activeGame.questions.filter((_, i) => i !== qIdx),
                            })
                          }
                          className="p-1.5 rounded-lg bg-rose-100 text-rose-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* טקסט השאלה + תמונה לשאלה */}
                    <div className="flex flex-col sm:flex-row gap-2 items-start">
                      <input
                        type="text"
                        dir={activeGame.direction}
                        value={q.questionText}
                        onChange={(e) => updateQuestion(qIdx, { questionText: e.target.value })}
                        placeholder="כתוב את נוסח השאלה כאן..."
                        className="flex-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2 font-bold tashkeel-safe"
                      />
                      <label className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-indigo-50 border text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0">
                        <ImageIcon className="w-4 h-4" />
                        <span>{uploadingKey === q.id ? 'מעלה...' : q.imageUrl ? 'החלף תמונה' : 'הוסף תמונה'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleImageUpload(e.target.files?.[0], 'questions', q.id, (url) =>
                              updateQuestion(qIdx, { imageUrl: url })
                            )
                          }
                        />
                      </label>
                      {q.imageUrl && (
                        <div className="flex items-center gap-1">
                          <img src={q.imageUrl} alt="" className="w-10 h-10 rounded-lg object-cover border" />
                          <button
                            type="button"
                            onClick={() => updateQuestion(qIdx, { imageUrl: undefined })}
                            className="text-xs text-rose-600 font-bold"
                          >
                            הסר
                          </button>
                        </div>
                      )}
                    </div>

                    {/* עריכה ייעודית לפי סוג שאלה */}
                    {/* 01. רב ברירה */}
                    {q.type === 'mc' && (
                      <div className="flex flex-col gap-2 bg-slate-50 p-3 rounded-2xl">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-600">
                            סמן ב-V את התשובה הנכונה (עד 5 אפשרויות):
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuestion(qIdx, { multiSelect: !q.multiSelect })}
                            className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                              q.multiSelect
                                ? 'bg-indigo-600 text-white border-indigo-700'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            {q.multiSelect ? '✓ מצב ריבוי תשובות נכונות פעיל' : 'הפעל מצב ריבוי תשובות נכונות'}
                          </button>
                        </div>
                        {(q.options || []).map((opt, oIdx) => (
                          <div key={opt.id} className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={opt.isCorrect}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                const nextOpts = (q.options || []).map((o, idx) => {
                                  if (idx === oIdx) return { ...o, isCorrect: checked };
                                  if (!q.multiSelect && checked) return { ...o, isCorrect: false };
                                  return o;
                                });
                                updateQuestion(qIdx, { options: nextOpts });
                              }}
                              className="w-5 h-5 accent-emerald-600 cursor-pointer"
                            />
                            <input
                              type="text"
                              dir={activeGame.direction}
                              value={opt.text}
                              onChange={(e) => {
                                const nextOpts = [...(q.options || [])];
                                nextOpts[oIdx] = { ...opt, text: e.target.value };
                                updateQuestion(qIdx, { options: nextOpts });
                              }}
                              placeholder={`תשובה ${oIdx + 1}`}
                              className="flex-1 rounded-xl border px-3 py-1.5 text-sm font-bold tashkeel-safe bg-white"
                            />
                            <label className="cursor-pointer p-1.5 rounded-lg bg-white border text-xs">
                              {opt.imageUrl ? (
                                <img src={opt.imageUrl} alt="" className="w-6 h-6 rounded object-cover" />
                              ) : (
                                <ImageIcon className="w-4 h-4 text-slate-500" />
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageUpload(e.target.files?.[0], 'options', opt.id, (url) => {
                                    const nextOpts = [...(q.options || [])];
                                    nextOpts[oIdx] = { ...opt, imageUrl: url };
                                    updateQuestion(qIdx, { options: nextOpts });
                                  })
                                }
                              />
                            </label>
                            {(q.options || []).length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(qIdx, {
                                    options: (q.options || []).filter((_, i) => i !== oIdx),
                                  })
                                }
                                className="text-rose-500"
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
                              updateQuestion(qIdx, {
                                options: [...(q.options || []), { id: uid(), text: '', isCorrect: false }],
                              })
                            }
                            className="self-start px-3 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> הוסף אפשרות
                          </button>
                        )}
                      </div>
                    )}

                    {/* 02. השלמת חסר */}
                    {q.type === 'fill_blank' && (
                      <div className="bg-slate-50 p-3 rounded-2xl flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-600 font-bold">
                            כדי למקם קו השלמה בתוך המשפט כתוב <code>___</code> (3 קווים תחתונים):
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuestion(qIdx, { questionText: `${q.questionText} ___ ` })}
                            className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold"
                          >
                            + הוסף ___ למשפט
                          </button>
                        </div>
                        <input
                          type="text"
                          dir={activeGame.direction}
                          value={(q.blankAnswers || []).join('|')}
                          onChange={(e) =>
                            updateQuestion(qIdx, {
                              blankAnswers: e.target.value.split('|').map((s) => s.trim()),
                            })
                          }
                          placeholder="תשובות מתקבלות מופרדות ב- | (למשל: מזרח|המזרח)"
                          className="rounded-xl border px-3 py-1.5 text-sm font-bold bg-white tashkeel-safe"
                        />
                      </div>
                    )}

                    {/* 03. אמת / שקר */}
                    {q.type === 'true_false' && (
                      <div className="flex gap-2 bg-slate-50 p-3 rounded-2xl">
                        <button
                          type="button"
                          onClick={() => updateQuestion(qIdx, { trueFalseAnswer: true })}
                          className={`px-4 py-1.5 rounded-xl font-bold text-sm ${
                            q.trueFalseAnswer ? 'bg-emerald-600 text-white' : 'bg-white border'
                          }`}
                        >
                          תשובה נכונה: אמת / נכון
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQuestion(qIdx, { trueFalseAnswer: false })}
                          className={`px-4 py-1.5 rounded-xl font-bold text-sm ${
                            !q.trueFalseAnswer ? 'bg-rose-600 text-white' : 'bg-white border'
                          }`}
                        >
                          תשובה נכונה: שקר / לא נכון
                        </button>
                      </div>
                    )}

                    {/* 04. שאלה פתוחה */}
                    {q.type === 'open_ended' && (
                      <div className="bg-slate-50 p-3 rounded-2xl">
                        <input
                          type="text"
                          dir={activeGame.direction}
                          value={(q.openAcceptedAnswers || []).join('|')}
                          onChange={(e) =>
                            updateQuestion(qIdx, {
                              openAcceptedAnswers: e.target.value.split('|').map((s) => s.trim()),
                            })
                          }
                          placeholder="מילות מפתח לאישור אוטומטי מופרדות ב- | (לא חובה — ניתן לאשר ידנית בזמן אמת)"
                          className="w-full rounded-xl border px-3 py-1.5 text-sm bg-white tashkeel-safe"
                        />
                      </div>
                    )}

                    {/* 05. קטע קריאה + תת-שאלות */}
                    {q.type === 'passage' && (
                      <div className="bg-amber-50 p-3 rounded-2xl flex flex-col gap-3 border border-amber-200">
                        <textarea
                          rows={4}
                          dir={activeGame.direction}
                          value={q.passageText || ''}
                          onChange={(e) => updateQuestion(qIdx, { passageText: e.target.value })}
                          placeholder="הדבק כאן את הטקסט הארוך לקריאה..."
                          className="w-full rounded-xl border p-2.5 text-sm bg-white tashkeel-safe"
                        />
                        {(q.subQuestions || []).map((sq, sqIdx) => (
                          <div key={sq.id} className="bg-white p-3 rounded-xl border flex flex-col gap-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-xs text-indigo-700">תת-שאלה {sqIdx + 1}</span>
                              <div className="flex items-center gap-2">
                                <select
                                  value={sq.type}
                                  onChange={(e) => {
                                    const nextSubs = [...(q.subQuestions || [])];
                                    nextSubs[sqIdx] = { ...sq, type: e.target.value as SubQuestion['type'] };
                                    updateQuestion(qIdx, { subQuestions: nextSubs });
                                  }}
                                  className="rounded border px-2 py-1 text-xs font-bold"
                                >
                                  <option value="mc">רב ברירה</option>
                                  <option value="true_false">אמת / שקר</option>
                                  <option value="fill_blank">השלמת חסר</option>
                                  <option value="open_ended">שאלה פתוחה</option>
                                </select>
                                <input
                                  type="number"
                                  min={5}
                                  value={sq.timeLimit}
                                  onChange={(e) => {
                                    const nextSubs = [...(q.subQuestions || [])];
                                    nextSubs[sqIdx] = { ...sq, timeLimit: parseInt(e.target.value, 10) || 20 };
                                    updateQuestion(qIdx, { subQuestions: nextSubs });
                                  }}
                                  className="w-14 rounded border px-1.5 py-0.5 text-xs text-center"
                                  title="זמן בשניות"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(qIdx, {
                                      subQuestions: (q.subQuestions || []).filter((_, i) => i !== sqIdx),
                                    })
                                  }
                                  className="text-rose-500"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                            <input
                              type="text"
                              dir={activeGame.direction}
                              value={sq.questionText}
                              onChange={(e) => {
                                const nextSubs = [...(q.subQuestions || [])];
                                nextSubs[sqIdx] = { ...sq, questionText: e.target.value };
                                updateQuestion(qIdx, { subQuestions: nextSubs });
                              }}
                              placeholder="נוסח תת-השאלה..."
                              className="rounded-lg border px-2.5 py-1.5 text-sm font-bold tashkeel-safe"
                            />
                            {sq.type === 'mc' && (
                              <div className="flex flex-col gap-1.5">
                                {sq.options.map((opt, oIdx) => (
                                  <div key={opt.id} className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={opt.isCorrect}
                                      onChange={(e) => {
                                        const nextSubs = [...(q.subQuestions || [])];
                                        const opts = sq.options.map((o, i) =>
                                          i === oIdx ? { ...o, isCorrect: e.target.checked } : o
                                        );
                                        nextSubs[sqIdx] = { ...sq, options: opts };
                                        updateQuestion(qIdx, { subQuestions: nextSubs });
                                      }}
                                    />
                                    <input
                                      type="text"
                                      value={opt.text}
                                      onChange={(e) => {
                                        const nextSubs = [...(q.subQuestions || [])];
                                        const opts = [...sq.options];
                                        opts[oIdx] = { ...opt, text: e.target.value };
                                        nextSubs[sqIdx] = { ...sq, options: opts };
                                        updateQuestion(qIdx, { subQuestions: nextSubs });
                                      }}
                                      placeholder={`אפשרות ${oIdx + 1}`}
                                      className="flex-1 rounded border px-2 py-1 text-xs"
                                    />
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextSubs = [...(q.subQuestions || [])];
                                    nextSubs[sqIdx] = {
                                      ...sq,
                                      options: [...sq.options, { id: uid(), text: '', isCorrect: false }],
                                    };
                                    updateQuestion(qIdx, { subQuestions: nextSubs });
                                  }}
                                  className="self-start text-xs text-indigo-700 font-bold"
                                >
                                  + אפשרות
                                </button>
                              </div>
                            )}
                            {sq.type === 'true_false' && (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextSubs = [...(q.subQuestions || [])];
                                    nextSubs[sqIdx] = { ...sq, trueFalseAnswer: true };
                                    updateQuestion(qIdx, { subQuestions: nextSubs });
                                  }}
                                  className={`px-3 py-1 rounded text-xs font-bold ${sq.trueFalseAnswer ? 'bg-emerald-600 text-white' : 'bg-slate-100'}`}
                                >
                                  אמת
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextSubs = [...(q.subQuestions || [])];
                                    nextSubs[sqIdx] = { ...sq, trueFalseAnswer: false };
                                    updateQuestion(qIdx, { subQuestions: nextSubs });
                                  }}
                                  className={`px-3 py-1 rounded text-xs font-bold ${!sq.trueFalseAnswer ? 'bg-rose-600 text-white' : 'bg-slate-100'}`}
                                >
                                  שקר
                                </button>
                              </div>
                            )}
                            {sq.type === 'fill_blank' && (
                              <input
                                type="text"
                                value={(sq.blankAnswers || []).join('|')}
                                onChange={(e) => {
                                  const nextSubs = [...(q.subQuestions || [])];
                                  nextSubs[sqIdx] = { ...sq, blankAnswers: e.target.value.split('|') };
                                  updateQuestion(qIdx, { subQuestions: nextSubs });
                                }}
                                placeholder="תשובה להשלמה..."
                                className="rounded border px-2 py-1 text-xs"
                              />
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(qIdx, {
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
                                  points: 100,
                                  timeLimit: 20,
                                },
                              ],
                            })
                          }
                          className="self-start px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> הוסף תת-שאלה לקטע
                        </button>
                      </div>
                    )}

                    {/* 06. התאמת זוגות */}
                    {q.type === 'match' && (
                      <div className="bg-slate-50 p-3 rounded-2xl flex flex-col gap-2">
                        {(q.matchPairs || []).map((pair, pIdx) => (
                          <div key={pair.id} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={pair.left}
                              onChange={(e) => {
                                const next = [...(q.matchPairs || [])];
                                next[pIdx] = { ...pair, left: e.target.value };
                                updateQuestion(qIdx, { matchPairs: next });
                              }}
                              placeholder="מושג א׳"
                              className="flex-1 rounded-xl border px-3 py-1.5 text-sm bg-white"
                            />
                            <span>↔</span>
                            <input
                              type="text"
                              value={pair.right}
                              onChange={(e) => {
                                const next = [...(q.matchPairs || [])];
                                next[pIdx] = { ...pair, right: e.target.value };
                                updateQuestion(qIdx, { matchPairs: next });
                              }}
                              placeholder="התאמה ב׳"
                              className="flex-1 rounded-xl border px-3 py-1.5 text-sm bg-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(qIdx, {
                                  matchPairs: (q.matchPairs || []).filter((_, i) => i !== pIdx),
                                })
                              }
                              className="text-rose-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(qIdx, {
                              matchPairs: [...(q.matchPairs || []), { id: uid(), left: '', right: '' }],
                            })
                          }
                          className="self-start px-3 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> הוסף זוג
                        </button>
                      </div>
                    )}

                    {/* 07. סידור מחדש */}
                    {q.type === 'reorder' && (
                      <div className="bg-slate-50 p-3 rounded-2xl flex flex-col gap-2">
                        <span className="text-xs font-bold text-slate-600">הזן את הפריטים בסדר הנכון (המשחק יערבב אותם אוטומטית):</span>
                        {(q.reorderItems || []).map((item, rIdx) => (
                          <div key={rIdx} className="flex items-center gap-2">
                            <span className="font-bold text-xs w-5">{rIdx + 1}.</span>
                            <input
                              type="text"
                              value={item}
                              onChange={(e) => {
                                const next = [...(q.reorderItems || [])];
                                next[rIdx] = e.target.value;
                                updateQuestion(qIdx, { reorderItems: next });
                              }}
                              className="flex-1 rounded-xl border px-3 py-1.5 text-sm bg-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(qIdx, {
                                  reorderItems: (q.reorderItems || []).filter((_, i) => i !== rIdx),
                                })
                              }
                              className="text-rose-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(qIdx, { reorderItems: [...(q.reorderItems || []), ''] })
                          }
                          className="self-start px-3 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> הוסף פריט
                        </button>
                      </div>
                    )}

                    {/* 08. גרירה והשלמה ממחסן מילים */}
                    {q.type === 'drag_drop' && (
                      <div className="bg-slate-50 p-3 rounded-2xl flex flex-col gap-2">
                        <textarea
                          rows={2}
                          dir={activeGame.direction}
                          value={q.dragDropText || ''}
                          onChange={(e) => updateQuestion(qIdx, { dragDropText: e.target.value })}
                          placeholder="כתוב כאן משפט שלם, ולאחר מכן לחץ למטה על המילים שייכנסו למחסן המילים:"
                          className="rounded-xl border p-2.5 text-sm bg-white tashkeel-safe"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {(q.dragDropText || '')
                            .split(/\s+/)
                            .filter(Boolean)
                            .map((word, wIdx) => {
                              const selected = (q.dragDropWordIndices || []).includes(wIdx);
                              return (
                                <button
                                  key={wIdx}
                                  type="button"
                                  onClick={() => {
                                    const cur = q.dragDropWordIndices || [];
                                    const next = selected
                                      ? cur.filter((x) => x !== wIdx)
                                      : [...cur, wIdx].sort((a, b) => a - b);
                                    updateQuestion(qIdx, { dragDropWordIndices: next });
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                    selected
                                      ? 'bg-amber-400 text-slate-950 border-amber-600'
                                      : 'bg-white text-slate-700 border-slate-300'
                                  }`}
                                >
                                  {word}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* 09. מיון פריטים */}
                    {q.type === 'categorize' && (
                      <div className="bg-slate-50 p-3 rounded-2xl flex flex-col gap-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {(q.categories || []).map((cat, cIdx) => (
                            <div key={cat.id} className="bg-white p-3 rounded-xl border flex flex-col gap-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={cat.name}
                                  onChange={(e) => {
                                    const next = [...(q.categories || [])];
                                    next[cIdx] = { ...cat, name: e.target.value };
                                    updateQuestion(qIdx, { categories: next });
                                  }}
                                  placeholder="שם קטגוריה"
                                  className="flex-1 rounded-lg border px-2 py-1 text-sm font-extrabold"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(qIdx, {
                                      categories: (q.categories || []).filter((_, i) => i !== cIdx),
                                    })
                                  }
                                  className="text-rose-500"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                              {cat.items.map((it, iIdx) => (
                                <div key={iIdx} className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={it}
                                    onChange={(e) => {
                                      const next = [...(q.categories || [])];
                                      const items = [...cat.items];
                                      items[iIdx] = e.target.value;
                                      next[cIdx] = { ...cat, items };
                                      updateQuestion(qIdx, { categories: next });
                                    }}
                                    placeholder="ערך בקטגוריה"
                                    className="flex-1 rounded-lg border px-2 py-1 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...(q.categories || [])];
                                      next[cIdx] = {
                                        ...cat,
                                        items: cat.items.filter((_, i) => i !== iIdx),
                                      };
                                      updateQuestion(qIdx, { categories: next });
                                    }}
                                    className="text-rose-400"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...(q.categories || [])];
                                  next[cIdx] = { ...cat, items: [...cat.items, ''] };
                                  updateQuestion(qIdx, { categories: next });
                                }}
                                className="self-start text-xs text-indigo-700 font-bold flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" /> הוסף ערך
                              </button>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(qIdx, {
                              categories: [
                                ...(q.categories || []),
                                { id: uid(), name: 'קטגוריה חדשה', items: [''] },
                              ],
                            })
                          }
                          className="self-start px-3 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> הוסף קטגוריה
                        </button>
                      </div>
                    )}

                    {/* משוב ורמז אופציונלי */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        dir={activeGame.direction}
                        value={q.feedback || ''}
                        onChange={(e) => updateQuestion(qIdx, { feedback: e.target.value })}
                        placeholder="טקסט פידבק שיוצג לשחקן בתום המענה (לא חובה)"
                        className="rounded-xl border px-3 py-1.5 text-xs bg-slate-50 tashkeel-safe"
                      />
                      <input
                        type="text"
                        dir={activeGame.direction}
                        value={q.hint || ''}
                        onChange={(e) => updateQuestion(qIdx, { hint: e.target.value })}
                        placeholder="רמז אופציונלי (Hint)"
                        className="rounded-xl border px-3 py-1.5 text-xs bg-slate-50 tashkeel-safe"
                      />
                    </div>
                  </div>

                  {/* כפתור + קטן להוספת שאלה בין שתי שאלות */}
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => insertQuestionAt(qIdx + 1)}
                      className="px-3 py-1 rounded-full bg-white/85 hover:bg-white text-indigo-700 text-xs font-extrabold shadow flex items-center gap-1 border border-indigo-200"
                    >
                      <Plus className="w-3.5 h-3.5" /> הוסף שאלה כאן
                    </button>
                  </div>
                </React.Fragment>
              ))}

              {activeGame.questions.length === 0 && (
                <button
                  type="button"
                  onClick={() => insertQuestionAt(0)}
                  className="mx-auto px-6 py-3 rounded-2xl bg-emerald-600 text-white font-extrabold flex items-center gap-2 shadow-lg"
                >
                  <Plus className="w-5 h-5" /> הוסף שאלה ראשונה
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </ThemeBackground>
  );
};
