import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Flame,
  HelpCircle,
  LogOut,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ThemeBackground } from './ThemeBackground';
import { AnimalAvatar } from './AnimalAvatar';
import { QuestionRenderer, QuestionSubmissionResult } from './QuestionRenderer';
import { ANIMALS_PRESET } from '../data/animals';
import { THEMES } from '../data/themes';
import { audioEngine } from '../lib/audioEngine';
import { supabase } from '../lib/supabase';
import {
  flattenPlayableItems,
  GameRecord,
  GameSession,
  PlayerAnswer,
  SessionPlayer,
  ThemeId,
} from '../types';

interface StudentPortalProps {
  initialPin?: string;
  onBackHome: () => void;
}

interface SavedSessionCache {
  sessionId: string;
  playerId: string;
  clientToken: string;
  pinCode: string;
}

const STORAGE_KEY = 'eduplay_active_session';

function getOrCreateClientToken(): string {
  const existing = localStorage.getItem('eduplay_client_token');
  if (existing) return existing;
  const fresh = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem('eduplay_client_token', fresh);
  return fresh;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ initialPin = '', onBackHome }) => {
  const [pinCode, setPinCode] = useState(initialPin);
  const [nickname, setNickname] = useState('');
  const [selectedAnimalId, setSelectedAnimalId] = useState(0);
  const [selfTheme, setSelfTheme] = useState<ThemeId>('classic');
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  const [game, setGame] = useState<GameRecord | null>(null);
  const [session, setSession] = useState<GameSession | null>(null);
  const [player, setPlayer] = useState<SessionPlayer | null>(null);
  const [allPlayers, setAllPlayers] = useState<SessionPlayer[]>([]);
  const [myAnswers, setMyAnswers] = useState<PlayerAnswer[]>([]);

  // מצבי משחק מקומיים
  const [selfStarted, setSelfStarted] = useState(false);
  const [selfCountdown, setSelfCountdown] = useState<number | null>(null);
  const [liveCountdown, setLiveCountdown] = useState(3);
  const [timeLeft, setTimeLeft] = useState(20);
  const [questionStartMs, setQuestionStartMs] = useState<number>(Date.now());
  const [lastFeedback, setLastFeedback] = useState<{
    isCorrect: boolean;
    points: number;
    correctSummary: string;
    feedbackText?: string;
    needsReview?: boolean;
  } | null>(null);
  const [floatingPoints, setFloatingPoints] = useState<number | null>(null);

  // כוחות-על
  const [hiddenMcIds, setHiddenMcIds] = useState<string[]>([]);
  const [shieldActive, setShieldActive] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [showMistakesModal, setShowMistakesModal] = useState(false);
  const [muted, setMuted] = useState(audioEngine.getMuted());
  const [volume, setVolume] = useState(audioEngine.getVolume());

  const playableItems = useMemo(() => (game ? flattenPlayableItems(game) : []), [game]);
  const activeQIndex =
    session?.mode === 'live'
      ? session.current_question_index
      : player?.current_question_index || 0;
  const currentItem = playableItems[activeQIndex];

  const activeThemeId: ThemeId =
    session?.mode === 'self'
      ? selfTheme
      : session?.selected_theme || game?.theme || 'classic';
  const theme = THEMES[activeThemeId] || THEMES.classic;

  // התאוששות אוטומטית מריענון או ניתוק זמני
  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const cached: SavedSessionCache = JSON.parse(raw);
      if (initialPin && initialPin !== cached.pinCode) return;
      restoreExistingSession(cached);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const restoreExistingSession = async (cached: SavedSessionCache) => {
    const [{ data: sess }, { data: pl }] = await Promise.all([
      supabase.from('game_sessions').select('*').eq('id', cached.sessionId).maybeSingle(),
      supabase.from('session_players').select('*').eq('id', cached.playerId).maybeSingle(),
    ]);

    if (!sess || !pl || (pl as SessionPlayer).is_removed) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }

    const { data: gData } = await supabase.from('games').select('*').eq('id', sess.game_id).single();
    if (!gData) return;

    const { data: ansData } = await supabase
      .from('player_answers')
      .select('*')
      .eq('session_id', sess.id)
      .eq('player_id', pl.id);

    setGame(gData as GameRecord);
    setSession(sess as GameSession);
    setPlayer(pl as SessionPlayer);
    setMyAnswers((ansData as PlayerAnswer[]) || []);
    if (sess.mode === 'self') setSelfStarted(true);
    audioEngine.setCustomUrls((gData as GameRecord).audio_urls);
  };

  // הצטרפות למשחק
  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    audioEngine.unlock();

    const cleanPin = pinCode.trim();
    const cleanName = nickname.trim();
    if (!cleanName) return setJoinError('יש להזין שם משתמש.');
    if (cleanPin.length !== 6) return setJoinError('יש להזין קוד משחק בן 6 ספרות.');

    setJoining(true);
    try {
      const { data: gData, error: gErr } = await supabase
        .from('games')
        .select('*')
        .eq('pin_code', cleanPin)
        .maybeSingle();

      if (gErr || !gData) {
        setJoinError('קוד המשחק לא נמצא. בדוק את המספר ונסה שוב.');
        return;
      }

      const loadedGame = gData as GameRecord;
      audioEngine.setCustomUrls(loadedGame.audio_urls);

      // חיפוש הסשן הפעיל העדכני ביותר למשחק זה, או פתיחת סשן חקר אישי אם אין
      let { data: sess } = await supabase
        .from('game_sessions')
        .select('*')
        .eq('game_id', loadedGame.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!sess) {
        const { data: createdSess, error: sErr } = await supabase
          .from('game_sessions')
          .insert({
            game_id: loadedGame.id,
            pin_code: loadedGame.pin_code,
            mode: 'self',
            status: 'lobby',
            current_question_index: 0,
            selected_theme: selfTheme,
          })
          .select()
          .single();
        if (sErr) throw sErr;
        sess = createdSess;
      }

      const clientToken = getOrCreateClientToken();
      const { data: pl, error: pErr } = await supabase
        .from('session_players')
        .upsert(
          {
            session_id: sess.id,
            client_token: clientToken,
            nickname: cleanName,
            animal_id: selectedAnimalId,
            is_removed: false,
          },
          { onConflict: 'session_id,client_token' }
        )
        .select()
        .single();

      if (pErr) throw pErr;

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          sessionId: sess.id,
          playerId: pl.id,
          clientToken,
          pinCode: cleanPin,
        } satisfies SavedSessionCache)
      );

      setGame(loadedGame);
      setSession(sess as GameSession);
      setPlayer(pl as SessionPlayer);

      if (sess.mode === 'self') {
        startSelfPacedCountdown(selfTheme);
      }
    } catch (err) {
      setJoinError(`שגיאה בהצטרפות: ${(err as Error).message}`);
    } finally {
      setJoining(false);
    }
  };

  // ספירה לאחור למצב חקר אישי מיד אחרי לחיצת כניסה
  const startSelfPacedCountdown = (chosenTheme: ThemeId) => {
    setSelfCountdown(3);
    audioEngine.playCountdownBeep(3);
    setTimeout(() => {
      setSelfCountdown(2);
      audioEngine.playCountdownBeep(2);
    }, 1000);
    setTimeout(() => {
      setSelfCountdown(1);
      audioEngine.playCountdownBeep(1);
    }, 2000);
    setTimeout(() => {
      audioEngine.playCountdownBeep(0);
      setSelfCountdown(null);
      setSelfStarted(true);
      setQuestionStartMs(Date.now());
      audioEngine.startMusic(chosenTheme);
    }, 3000);
  };

  // סנכרון Realtime בזמן משחק
  useEffect(() => {
    if (!session || !player) return;

    const refreshAll = async () => {
      const [{ data: sData }, { data: pList }, { data: ansList }] = await Promise.all([
        supabase.from('game_sessions').select('*').eq('id', session.id).maybeSingle(),
        supabase
          .from('session_players')
          .select('*')
          .eq('session_id', session.id)
          .eq('is_removed', false)
          .order('score', { ascending: false }),
        supabase
          .from('player_answers')
          .select('*')
          .eq('session_id', session.id)
          .eq('player_id', player.id),
      ]);

      if (sData) setSession(sData as GameSession);
      if (pList) {
        const list = pList as SessionPlayer[];
        setAllPlayers(list);
        const me = list.find((x) => x.id === player.id);
        if (!me) {
          // הוסר ע"י המורה מהלובי
          alert('הוסרת מהמשחק על ידי המורה.');
          exitGame();
          return;
        }
        setPlayer(me);
      }
      if (ansList) setMyAnswers(ansList as PlayerAnswer[]);
    };

    refreshAll();

    const ch = supabase
      .channel(`student_live_${session.id}_${player.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_sessions', filter: `id=eq.${session.id}` },
        (payload) => {
          if (payload.new) setSession(payload.new as GameSession);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'session_players', filter: `session_id=eq.${session.id}` },
        () => refreshAll()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_answers', filter: `player_id=eq.${player.id}` },
        () => refreshAll()
      )
      .subscribe();

    return () => {
      audioEngine.stopMusic();
      supabase.removeChannel(ch);
    };
  }, [session?.id, player?.id]);

  // ספירה לאחור במצב חי + מוזיקת רקע
  useEffect(() => {
    if (!session || session.mode !== 'live') return;
    if (session.status === 'countdown') {
      setLiveCountdown(3);
      audioEngine.playCountdownBeep(3);
      const t1 = setTimeout(() => {
        setLiveCountdown(2);
        audioEngine.playCountdownBeep(2);
      }, 1000);
      const t2 = setTimeout(() => {
        setLiveCountdown(1);
        audioEngine.playCountdownBeep(1);
      }, 2000);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
    if (session.status === 'question') {
      audioEngine.startMusic(activeThemeId);
    }
    if (session.status === 'finished') {
      audioEngine.stopMusic();
      audioEngine.playFanfare();
      confetti({ particleCount: 100, spread: 75, origin: { y: 0.65 } });
    }
  }, [session?.status]);

  // איפוס מצב שאלה במעבר לשאלה חדשה + טיימר חי
  useEffect(() => {
    setLastFeedback(null);
    setHiddenMcIds([]);
    setShieldActive(false);
    setHintShown(false);
    setQuestionStartMs(Date.now());

    if (session?.mode !== 'live' || session.status !== 'question' || !currentItem) return;
    const limit = currentItem.question.timeLimit || 20;
    setTimeLeft(limit);

    const interval = setInterval(() => {
      if (!session.question_started_at) return;
      const elapsed = Math.floor((Date.now() - new Date(session.question_started_at).getTime()) / 1000);
      setTimeLeft(Math.max(0, limit - elapsed));
    }, 250);

    return () => clearInterval(interval);
  }, [activeQIndex, session?.status]);

  const exitGame = () => {
    audioEngine.stopMusic();
    localStorage.removeItem(STORAGE_KEY);
    setGame(null);
    setSession(null);
    setPlayer(null);
    onBackHome();
  };

  // שליחת תשובה
  const handleAnswerSubmit = async (res: QuestionSubmissionResult) => {
    if (!session || !player || !currentItem || lastFeedback) return;
    const elapsedMs = Math.max(200, Date.now() - questionStartMs);

    const basePts = currentItem.question.points || 100;
    const speedBonus =
      session.mode === 'live' && res.isCorrect
        ? Math.round(Math.max(0, 1 - elapsedMs / ((currentItem.question.timeLimit || 20) * 1000)) * 50)
        : 0;
    const earnedPoints = Math.round(basePts * res.partialRatio) + (res.partialRatio > 0 ? speedBonus : 0);

    if (res.isCorrect || res.partialRatio >= 0.5) {
      audioEngine.playCorrect();
      setFloatingPoints(earnedPoints);
      setTimeout(() => setFloatingPoints(null), 1300);
    } else {
      audioEngine.playWrong();
    }

    const newStreak = res.isCorrect ? player.streak + 1 : shieldActive ? player.streak : 0;
    const newCoins = player.coins + (res.isCorrect ? 10 + newStreak * 2 : res.partialRatio > 0 ? 5 : 0);
    const newScore = player.score + earnedPoints;

    await supabase.from('player_answers').upsert(
      {
        session_id: session.id,
        player_id: player.id,
        question_id: currentItem.id,
        question_index: activeQIndex,
        answer_payload: res.payload,
        is_correct: res.isCorrect,
        partial_ratio: res.partialRatio,
        points_awarded: earnedPoints,
        response_time_ms: elapsedMs,
        needs_manual_review: !!res.needsManualReview,
      },
      { onConflict: 'session_id,player_id,question_id' }
    );

    await supabase
      .from('session_players')
      .update({
        score: newScore,
        coins: newCoins,
        streak: newStreak,
      })
      .eq('id', player.id);

    setPlayer({ ...player, score: newScore, coins: newCoins, streak: newStreak });
    setLastFeedback({
      isCorrect: res.isCorrect,
      points: earnedPoints,
      correctSummary: res.correctSummaryText,
      feedbackText: currentItem.question.feedback,
      needsReview: res.needsManualReview,
    });
  };

  // התקדמות לשאלה הבאה במצב חקר אישי
  const advanceSelfQuestion = async () => {
    if (!player || !session) return;
    const nextIdx = player.current_question_index + 1;
    await supabase
      .from('session_players')
      .update({ current_question_index: nextIdx })
      .eq('id', player.id);
    setPlayer({ ...player, current_question_index: nextIdx });
    if (nextIdx >= playableItems.length) {
      audioEngine.stopMusic();
      audioEngine.playFanfare();
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.65 } });
    }
  };

  // כוחות-על
  const useFiftyFifty = async () => {
    if (!player || !currentItem || player.powerups.fiftyFifty <= 0) return;
    if (currentItem.question.type !== 'mc') {
      alert('כוח-העל 50/50 פועל בשאלות רב-ברירה!');
      return;
    }
    const wrongOpts = (currentItem.question.options || []).filter((o) => !o.isCorrect);
    const toHide = wrongOpts.slice(0, 2).map((o) => o.id);
    if (toHide.length === 0) return;

    audioEngine.playPowerUp();
    setHiddenMcIds(toHide);
    const nextP = { ...player.powerups, fiftyFifty: player.powerups.fiftyFifty - 1 };
    setPlayer({ ...player, powerups: nextP });
    await supabase.from('session_players').update({ powerups: nextP }).eq('id', player.id);
  };

  const useShield = async () => {
    if (!player || player.powerups.shield <= 0 || shieldActive) return;
    audioEngine.playPowerUp();
    setShieldActive(true);
    const nextP = { ...player.powerups, shield: player.powerups.shield - 1 };
    setPlayer({ ...player, powerups: nextP });
    await supabase.from('session_players').update({ powerups: nextP }).eq('id', player.id);
  };

  const useHint = async () => {
    if (!player || player.powerups.hint <= 0 || hintShown) return;
    audioEngine.playPowerUp();
    setHintShown(true);
    const nextP = { ...player.powerups, hint: player.powerups.hint - 1 };
    setPlayer({ ...player, powerups: nextP });
    await supabase.from('session_players').update({ powerups: nextP }).eq('id', player.id);
  };

  // מסך כניסת תלמיד (קוד + שם + בחירת דמות מתוך 36 + אווירה במצב אישי)
  if (!session || !player || !game) {
    return (
      <ThemeBackground themeId={selfTheme} className="p-3 sm:p-6 flex items-center justify-center">
        <form
          onSubmit={handleJoin}
          className="w-full max-w-3xl bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl p-5 sm:p-8 text-slate-900 flex flex-col gap-5"
        >
          <div className="flex items-center justify-between">
            <h1 className="text-2xl sm:text-3xl font-black">הצטרפות למשחק</h1>
            <button type="button" onClick={onBackHome} className="text-sm font-bold text-slate-500 hover:text-slate-800">
              חזרה
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-extrabold text-slate-600">קוד משחק (6 ספרות)</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full mt-1 rounded-2xl border-2 border-slate-300 px-4 py-3 text-center text-2xl font-mono font-black tracking-widest focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-extrabold text-slate-600">שם משתמש / כינוי</label>
              <input
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="השם שלך..."
                className="w-full mt-1 rounded-2xl border-2 border-slate-300 px-4 py-3 text-lg font-bold focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* בחירת ערכת אווירה למשחק אישי */}
          <div>
            <label className="text-xs font-extrabold text-slate-600 block mb-1.5">
              בחר אווירת משחק (במשחק כיתתי חי המורה קובע, ובאישי הבחירה שלך!):
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.values(THEMES).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelfTheme(t.id)}
                  className={`p-2.5 rounded-2xl border-2 text-xs font-extrabold transition-all ${
                    selfTheme === t.id
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-950 scale-[1.02]'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          {/* בחירת חיה מואנשת מתוך 36 פריסטים */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold text-slate-600">
                בחר את החיה שלך (36 דמויות מונפשות):
              </span>
              <span className="text-xs font-extrabold text-indigo-700">
                נבחר: {ANIMALS_PRESET[selectedAnimalId]?.name}
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-9 gap-2 max-h-52 overflow-y-auto p-2 rounded-2xl bg-slate-100 border">
              {ANIMALS_PRESET.map((animal) => (
                <button
                  key={animal.id}
                  type="button"
                  onClick={() => setSelectedAnimalId(animal.id)}
                  className={`flex flex-col items-center p-1.5 rounded-xl border-2 transition-all ${
                    selectedAnimalId === animal.id
                      ? 'border-indigo-600 bg-white shadow-md scale-105'
                      : 'border-transparent hover:bg-white/70'
                  }`}
                  title={animal.name}
                >
                  <AnimalAvatar animalId={animal.id} size={44} animate={selectedAnimalId === animal.id} />
                  <span className="text-[10px] font-bold truncate w-full text-center mt-0.5">
                    {animal.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {joinError && <div className="text-rose-600 text-sm font-bold text-center">{joinError}</div>}

          <button
            type="submit"
            disabled={joining}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 text-white text-xl font-black shadow-xl"
          >
            {joining ? 'מתחבר...' : 'כנס למשחק! 🚀'}
          </button>
        </form>
      </ThemeBackground>
    );
  }

  // מסך ספירה לאחור (אישי או חי)
  if (selfCountdown !== null || (session.mode === 'live' && session.status === 'countdown')) {
    const num = selfCountdown ?? liveCountdown;
    return (
      <ThemeBackground themeId={activeThemeId} className="mobile-fit-screen flex items-center justify-center p-4">
        <div className="text-center text-white">
          <AnimalAvatar animalId={player.animal_id} size={110} />
          <div className="text-2xl font-extrabold mt-4 mb-2">התכונן, {player.nickname}!</div>
          <div className="text-8xl font-black text-amber-300 animate-bounce">{num}</div>
        </div>
      </ThemeBackground>
    );
  }

  // מסך לובי המתנה במצב כיתתי חי
  if (session.mode === 'live' && session.status === 'lobby') {
    return (
      <ThemeBackground themeId={activeThemeId} className="mobile-fit-screen flex items-center justify-center p-4">
        <div className={`max-w-md w-full rounded-3xl border p-8 text-center flex flex-col items-center gap-4 ${theme.cardBgClass}`}>
          <AnimalAvatar animalId={player.animal_id} size={110} />
          <h2 className="text-3xl font-black">{player.nickname}</h2>
          <p className="font-bold opacity-75">אתה בפנים! רואים את השם שלך על המסך של המורה?</p>
          <div className="px-4 py-2 rounded-full bg-indigo-100 text-indigo-800 text-sm font-extrabold animate-pulse">
            ממתין שהמורה יתחיל את המשחק...
          </div>
          <button onClick={exitGame} className="text-xs font-bold text-rose-600 mt-2">
            יציאה מהמשחק
          </button>
        </div>
      </ThemeBackground>
    );
  }

  // מסך סיום + סיכום + פודיום + כפתור "במה טעיתי"
  const isFinished =
    (session.mode === 'live' && session.status === 'finished') ||
    (session.mode === 'self' && selfStarted && activeQIndex >= playableItems.length);

  if (isFinished) {
    const sorted = [...allPlayers].sort((a, b) => b.score - a.score);
    const myRank = Math.max(1, sorted.findIndex((p) => p.id === player.id) + 1);
    const wrongAnswers = myAnswers.filter((a) => !a.is_correct && a.manually_approved !== true);
    const stagesDone = new Set(myAnswers.map((a) => playableItems[a.question_index]?.stageNumber)).size;

    return (
      <ThemeBackground themeId={activeThemeId} className="min-h-screen p-4 flex items-center justify-center">
        <div className={`max-w-2xl w-full rounded-3xl border p-6 sm:p-8 text-center flex flex-col gap-5 ${theme.cardBgClass}`}>
          <div className="flex flex-col items-center gap-2">
            <AnimalAvatar animalId={player.animal_id} size={96} />
            <h2 className="text-3xl font-black">כל הכבוד, {player.nickname}!</h2>
            <p className="text-sm font-bold opacity-75">השלמת את האתגר בהצלחה</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-950 border">
              <div className="text-xs font-bold opacity-70">נקודות</div>
              <div className="text-2xl font-black">{player.score}</div>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50 text-amber-950 border">
              <div className="text-xs font-bold opacity-70">מטבעות</div>
              <div className="text-2xl font-black">{player.coins}</div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-950 border">
              <div className="text-xs font-bold opacity-70">שלבים</div>
              <div className="text-2xl font-black">{stagesDone}/{game.stages.length}</div>
            </div>
            <div className="p-3 rounded-2xl bg-purple-50 text-purple-950 border">
              <div className="text-xs font-bold opacity-70">מקום בדירוג</div>
              <div className="text-2xl font-black">#{myRank}</div>
            </div>
          </div>

          {/* פודיום 1-3 במשחק כיתתי חי */}
          {session.mode === 'live' && sorted.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-slate-900">
              <h3 className="font-extrabold mb-3 flex items-center justify-center gap-1.5">
                <Trophy className="w-5 h-5 text-amber-500" /> פודיום הכיתה (1-3)
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {sorted.slice(0, 3).map((w, idx) => (
                  <div key={w.id} className="bg-white rounded-xl p-2.5 border shadow-sm flex flex-col items-center">
                    <span className="font-black text-amber-600">#{idx + 1}</span>
                    <AnimalAvatar animalId={w.animal_id} size={46} />
                    <span className="font-bold text-xs truncate max-w-full">{w.nickname}</span>
                    <span className="text-xs font-extrabold text-indigo-700">{w.score}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setShowMistakesModal(true)}
              className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold flex items-center gap-2 shadow"
            >
              <AlertCircle className="w-5 h-5" /> במה טעיתי ({wrongAnswers.length})
            </button>
            <button
              onClick={exitGame}
              className="px-6 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-extrabold"
            >
              סיום ויציאה
            </button>
          </div>
        </div>

        {/* חלון סקירת טעויות */}
        {showMistakesModal && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-white text-slate-900 rounded-3xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="font-black text-xl">במה טעיתי?</h3>
                <button onClick={() => setShowMistakesModal(false)} className="font-bold text-slate-500">
                  סגור ✕
                </button>
              </div>
              {wrongAnswers.length === 0 ? (
                <p className="text-emerald-700 font-bold text-center py-6">מושלם! לא היו לך טעויות במשחק זה 🎉</p>
              ) : (
                wrongAnswers.map((ans) => {
                  const item = playableItems.find((it) => it.id === ans.question_id);
                  if (!item) return null;
                  return (
                    <div key={ans.id} className="p-3 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col gap-1">
                      <div className="font-extrabold tashkeel-safe">{item.question.questionText}</div>
                      {item.question.feedback && (
                        <div className="text-xs text-slate-700 tashkeel-safe">הסבר: {item.question.feedback}</div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </ThemeBackground>
    );
  }

  // מסך משחק פעיל (מותאם לסלולר ללא גלילה כללית - 100dvh)
  const sortedLive = [...allPlayers].sort((a, b) => b.score - a.score);
  const myLiveRank = Math.max(1, sortedLive.findIndex((p) => p.id === player.id) + 1);

  return (
    <ThemeBackground themeId={activeThemeId} className="mobile-fit-screen flex flex-col p-2 sm:p-4">
      {/* סרגל עליון קבוע: מד התקדמות, ניקוד, מטבעות, Streak, כוחות-על וטיימר */}
      <header className={`shrink-0 rounded-2xl border backdrop-blur-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${theme.headerBgClass}`}>
        <div className="flex items-center gap-2">
          <AnimalAvatar animalId={player.animal_id} size={34} />
          <div>
            <div className="text-xs font-extrabold leading-tight">{player.nickname}</div>
            <div className="text-[11px] opacity-80">
              שלב {currentItem?.stageNumber || 1} • {activeQIndex + 1}/{playableItems.length}
            </div>
          </div>
        </div>

        {/* ניקוד, מטבעות, רצף */}
        <div className="flex items-center gap-2 text-xs font-extrabold">
          <span className="px-2 py-1 rounded-lg bg-white/15 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" /> {player.score}
          </span>
          <span className="px-2 py-1 rounded-lg bg-white/15 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-yellow-300" /> {player.coins}
          </span>
          <span className="px-2 py-1 rounded-lg bg-white/15 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-orange-400" /> {player.streak}
          </span>
          {session.mode === 'live' && (
            <span className={`px-2.5 py-1 rounded-lg font-black text-sm ${timeLeft <= 5 ? 'bg-rose-600 text-white animate-pulse' : 'bg-white text-slate-900'}`}>
              ⏱ {timeLeft}
            </span>
          )}
        </div>

        {/* כוחות-על + שמע */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={useFiftyFifty}
            disabled={player.powerups.fiftyFifty <= 0 || !!lastFeedback}
            title="50/50 - הסר 2 תשובות שגויות"
            className="px-2 py-1 rounded-lg bg-purple-600 disabled:opacity-35 text-white text-[11px] font-extrabold flex items-center gap-0.5"
          >
            <Zap className="w-3 h-3" /> 50/50 ({player.powerups.fiftyFifty})
          </button>
          <button
            type="button"
            onClick={useShield}
            disabled={player.powerups.shield <= 0 || shieldActive || !!lastFeedback}
            title="מגן רצף"
            className={`px-2 py-1 rounded-lg disabled:opacity-35 text-white text-[11px] font-extrabold flex items-center gap-0.5 ${shieldActive ? 'bg-emerald-500 ring-2 ring-white' : 'bg-sky-600'}`}
          >
            <Shield className="w-3 h-3" /> ({player.powerups.shield})
          </button>
          <button
            type="button"
            onClick={useHint}
            disabled={player.powerups.hint <= 0 || hintShown || !!lastFeedback}
            title="הצג רמז"
            className="px-2 py-1 rounded-lg bg-amber-500 disabled:opacity-35 text-slate-950 text-[11px] font-extrabold flex items-center gap-0.5"
          >
            <HelpCircle className="w-3 h-3" /> ({player.powerups.hint})
          </button>
          <button
            type="button"
            onClick={() => {
              const m = !muted;
              setMuted(m);
              audioEngine.setMuted(m);
            }}
            className="p-1.5 rounded-lg bg-white/15"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={volume}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              setVolume(v);
              audioEngine.setVolume(v);
            }}
            className="hidden sm:block w-12 accent-amber-400"
          />
          <button onClick={exitGame} className="p-1.5 rounded-lg bg-rose-500/80 text-white" title="יציאה">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* פס התקדמות דק */}
      <div className="shrink-0 w-full h-1.5 bg-white/20 rounded-full my-1.5 overflow-hidden">
        <div
          className="h-full bg-amber-400 transition-all duration-300"
          style={{ width: `${((activeQIndex + 1) / Math.max(1, playableItems.length)) * 100}%` }}
        />
      </div>

      {/* גוף השאלה המרכזי */}
      <main className="flex-1 min-h-0 flex items-center justify-center relative">
        {/* אנימציית נקודות צפה */}
        {floatingPoints !== null && (
          <div className="absolute top-2 z-30 px-4 py-1.5 rounded-full bg-emerald-500 text-white font-black text-2xl shadow-xl anim-pop-score">
            +{floatingPoints} נק׳!
          </div>
        )}

        {session.mode === 'live' && session.status === 'leaderboard' ? (
          <div className={`w-full max-w-lg rounded-3xl border p-6 text-center ${theme.cardBgClass}`}>
            <Trophy className="w-12 h-12 text-amber-500 mx-auto mb-2" />
            <h2 className="text-2xl font-black mb-1">המקום שלך כרגע: #{myLiveRank}</h2>
            <p className="font-bold text-indigo-700 text-xl">{player.score} נקודות</p>
            <p className="text-xs opacity-70 mt-2">הבט למסך המורה לצפייה בלוח המובילים...</p>
          </div>
        ) : currentItem ? (
          <div className={`w-full max-w-3xl max-h-full overflow-y-auto rounded-3xl border p-3 sm:p-6 flex flex-col gap-3 ${theme.cardBgClass}`}>
            <QuestionRenderer
              question={currentItem.question}
              parentPassageText={currentItem.parentPassageText}
              direction={game.direction}
              fontSize={game.font_size}
              mode={lastFeedback ? 'review' : 'play'}
              disabled={!!lastFeedback || (session.mode === 'live' && session.status === 'review')}
              hiddenOptionIds={hiddenMcIds}
              showHint={hintShown}
              onSubmit={handleAnswerSubmit}
            />

            {/* הודעת פידבק לאחר מענה */}
            {lastFeedback && (
              <div
                className={`p-3 rounded-2xl border-2 flex flex-col sm:flex-row items-center justify-between gap-2 ${
                  lastFeedback.isCorrect
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                    : 'bg-rose-50 border-rose-300 text-rose-950'
                }`}
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${lastFeedback.isCorrect ? 'text-emerald-600' : 'text-rose-500'}`} />
                  <div>
                    <div className="font-black text-sm sm:text-base">
                      {lastFeedback.needsReview
                        ? 'תשובתך נשלחה לבדיקת המורה!'
                        : lastFeedback.isCorrect
                        ? `מעולה! צברת +${lastFeedback.points} נקודות!`
                        : `הפעם פחות הצליח — התשובה הנכונה: ${lastFeedback.correctSummary}`}
                    </div>
                    {lastFeedback.feedbackText && (
                      <div className="text-xs sm:text-sm opacity-90 tashkeel-safe">{lastFeedback.feedbackText}</div>
                    )}
                  </div>
                </div>

                {session.mode === 'self' ? (
                  <button
                    onClick={advanceSelfQuestion}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm shrink-0"
                  >
                    {activeQIndex + 1 >= playableItems.length ? 'למסך הסיכום 🏆' : 'לשאלה הבאה ←'}
                  </button>
                ) : (
                  <span className="text-xs font-bold opacity-75 shrink-0">ממתין להמשך המורה...</span>
                )}
              </div>
            )}
          </div>
        ) : null}
      </main>
    </ThemeBackground>
  );
};