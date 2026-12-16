import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertCircle,
  Award,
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
  Wand2,
  X,
} from 'lucide-react';
import { ThemeBackground } from './ThemeBackground';
import { AnimalAvatar } from './AnimalAvatar';
import { QuestionRenderer, QuestionSubmissionResult } from './QuestionRenderer';
import { ANIMALS_PRESET } from '../data/animals';
import { THEMES } from '../data/themes';
import { audioEngine } from '../lib/audioEngine';
import { loadGlobalThemeAudioUrls, mergeAudioUrls, supabase } from '../lib/supabase';
import {
  flattenPlayableItems,
  GameRecord,
  GameSession,
  PlayerAnswer,
  Question,
  SessionPlayer,
  ThemeId,
} from '../types';

// =========================================================================
// טקסטים לעריכה מהירה - ניתן לשנות כאן כל כיתוב שמופיע במסך הכניסה
// =========================================================================
const STUDENT_SCREEN_TEXTS = {
  title: 'כניסה למשחק',
  pinLabel: 'קוד משחק (6 ספרות)',
  nicknameLabel: 'שם / כינוי למשחק',
  nicknamePlaceholder: 'איך לקרוא לך במשחק?',
  themeLabel: 'בחירת אווירת משחק (בתרגול אישי הבחירה שלך!)',
  animalLabel: 'בחירת דמות מלווה',
  joinButton: 'כניסה למשחק!',
  backButton: 'חזרה',
};

interface StudentPortalProps {
  initialPin?: string;
  onBackHome: () => void;
}

const STORAGE_TOKEN_KEY = 'eduplay_client_token';
const STORAGE_ACTIVE_SESSION = 'eduplay_active_session';

function getOrCreateClientToken(): string {
  let tok = localStorage.getItem(STORAGE_TOKEN_KEY);
  if (!tok) {
    tok = `tok_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(STORAGE_TOKEN_KEY, tok);
  }
  return tok;
}

function getCorrectAnswerText(q: Question): string {
  switch (q.type) {
    case 'mc':
    case 'video':
      return (q.options || []).filter((o) => o.isCorrect).map((o) => o.text).join(' | ');
    case 'fill_blank':
      return (q.blankAnswers || []).filter(Boolean).join(' / ');
    case 'true_false':
      return q.trueFalseAnswer ? 'נכון (אמת)' : 'לא נכון (שקר)';
    case 'open_ended':
      return (q.openAcceptedAnswers || []).filter(Boolean).join(' / ') || 'נבדק ע״י המורה';
    case 'match':
      return (q.matchPairs || []).map((p) => `${p.left} ↔ ${p.right}`).join(' | ');
    case 'reorder':
      return (q.reorderItems || []).join(' → ');
    case 'drag_drop': {
      const toks = (q.dragDropText || '').split(/\s+/).filter(Boolean);
      return (q.dragDropWordIndices || []).map((i) => toks[i]).filter(Boolean).join(' , ');
    }
    case 'categorize':
      return (q.categories || []).map((c) => `${c.name}: ${c.items.join(', ')}`).join(' | ');
    default:
      return '';
  }
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ initialPin = '', onBackHome }) => {
  const [pinInput, setPinInput] = useState(initialPin);
  const [nickname, setNickname] = useState('');
  const [selectedAnimalId, setSelectedAnimalId] = useState<number>(0);
  const [personalTheme, setPersonalTheme] = useState<ThemeId>('classic');
  const [detectedMode, setDetectedMode] = useState<'live' | 'self' | null>(null);
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  const [game, setGame] = useState<GameRecord | null>(null);
  const [session, setSession] = useState<GameSession | null>(null);
  const [player, setPlayer] = useState<SessionPlayer | null>(null);
  const [allPlayers, setAllPlayers] = useState<SessionPlayer[]>([]);
  const [myAnswers, setMyAnswers] = useState<PlayerAnswer[]>([]);

  const [selfIndex, setSelfIndex] = useState<number>(0);
  const [selfCountdown, setSelfCountdown] = useState<number | null>(null);
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [hasAnswered, setHasAnswered] = useState<boolean>(false);
  const [floatingPts, setFloatingPts] = useState<number | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    isCorrect: boolean;
    partialRatio: number;
    correctSummary: string;
    teacherFeedback?: string;
    needsReview?: boolean;
  } | null>(null);

  const [stageTransition, setStageTransition] = useState<{ stageNum: number; stageName: string } | null>(null);
  const prevStageIdRef = useRef<string | null>(null);

  const [hiddenOptionIds, setHiddenOptionIds] = useState<string[]>([]);
  const [shieldActive, setShieldActive] = useState<boolean>(false);
  const [showHintActive, setShowHintActive] = useState<boolean>(false);

  const [showMistakesModal, setShowMistakesModal] = useState(false);
  const [muted, setMuted] = useState(audioEngine.getMuted());

  const localQStartRef = useRef<number>(Date.now());
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const stageTimerRef = useRef<number | null>(null);
  const lastLiveQKeyRef = useRef<string>('');
  const prevLiveStatusRef = useRef<string>('');

  const playableItems = useMemo(() => (game ? flattenPlayableItems(game) : []), [game]);
  const activeIndex = session?.mode === 'live' ? session.current_question_index : selfIndex;
  const currentItem = playableItems[activeIndex];
  const activeThemeId: ThemeId =
    session?.mode === 'self' ? personalTheme : session?.selected_theme || game?.theme || 'classic';
  const theme = THEMES[activeThemeId] || THEMES.classic;

  const isFinished =
    !!session &&
    !!game &&
    ((session.mode === 'live' && session.status === 'finished') ||
      (session.mode === 'self' && selfIndex >= playableItems.length && playableItems.length > 0));

  useEffect(() => {
    const clean = pinInput.trim();
    if (clean.length !== 6) {
      setDetectedMode(null);
      return;
    }
    supabase
      .from('game_sessions')
      .select('mode, selected_theme')
      .eq('pin_code', clean)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setDetectedMode(data.mode as 'live' | 'self');
          if (data.mode === 'self' && data.selected_theme) {
            setPersonalTheme(data.selected_theme as ThemeId);
          }
        }
      });
  }, [pinInput]);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_ACTIVE_SESSION);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as {
        sessionId: string;
        gameId: string;
        playerId: string;
        personalTheme?: ThemeId;
      };
      restoreSession(saved.sessionId, saved.gameId, saved.playerId, saved.personalTheme);
    } catch {
      localStorage.removeItem(STORAGE_ACTIVE_SESSION);
    }
  }, []);

  const restoreSession = async (
    sessionId: string,
    gameId: string,
    playerId: string,
    savedTheme?: ThemeId
  ) => {
    const [{ data: gData }, { data: sData }, { data: pData }, { data: aData }, globalUrls] = await Promise.all([
      supabase.from('games').select('*').eq('id', gameId).maybeSingle(),
      supabase.from('game_sessions').select('*').eq('id', sessionId).maybeSingle(),
      supabase.from('session_players').select('*').eq('id', playerId).maybeSingle(),
      supabase.from('player_answers').select('*').eq('session_id', sessionId).eq('player_id', playerId),
      loadGlobalThemeAudioUrls(),
    ]);

    if (!gData || !sData || !pData || (pData as SessionPlayer).is_removed) {
      localStorage.removeItem(STORAGE_ACTIVE_SESSION);
      return;
    }

    const loadedGame = gData as GameRecord;
    const loadedSession = sData as GameSession;
    const loadedPlayer = pData as SessionPlayer;

    audioEngine.setCustomUrls(mergeAudioUrls(globalUrls, loadedGame.audio_urls));
    setGame(loadedGame);
    setSession(loadedSession);
    setPlayer(loadedPlayer);
    if (savedTheme) setPersonalTheme(savedTheme);
    else setPersonalTheme(loadedSession.selected_theme || loadedGame.theme);
    setSelfIndex(loadedPlayer.current_question_index || 0);
    if (aData) setMyAnswers(aData as PlayerAnswer[]);
  };

  useEffect(() => {
    if (!session?.id || !player?.id) return;

    const syncAll = async () => {
      const [{ data: sData }, { data: pList }, { data: myP }] = await Promise.all([
        supabase.from('game_sessions').select('*').eq('id', session.id).maybeSingle(),
        supabase
          .from('session_players')
          .select('*')
          .eq('session_id', session.id)
          .eq('is_removed', false)
          .order('score', { ascending: false }),
        supabase.from('session_players').select('*').eq('id', player.id).maybeSingle(),
      ]);

      if (myP && (myP as SessionPlayer).is_removed) {
        alert('המשתתף הוסר מהמשחק הנוכחי.');
        exitGame();
        return;
      }
      if (myP) setPlayer(myP as SessionPlayer);
      if (pList) setAllPlayers(pList as SessionPlayer[]);
      if (sData) setSession(sData as GameSession);
    };

    syncAll();

    const ch = supabase
      .channel(`student_room_${session.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'game_sessions', filter: `id=eq.${session.id}` },
        (payload) => setSession(payload.new as GameSession)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'session_players', filter: `session_id=eq.${session.id}` },
        () => syncAll()
      )
      .subscribe();

    const poll = window.setInterval(syncAll, 1500);
    return () => {
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [session?.id, player?.id]);

  // איפוס מצב מקומי בכל מעבר שאלה + אנימציית מעבר שלב (5.2 שניות)
  useEffect(() => {
    if (!currentItem || selfCountdown !== null) return;
    const key = `${activeIndex}_${session?.mode === 'live' ? session.status : 'self'}`;
    if (session?.mode === 'live' && session.status !== 'question') return;
    if (lastLiveQKeyRef.current === key) return;
    lastLiveQKeyRef.current = key;

    setHasAnswered(false);
    setFeedbackBanner(null);
    setHiddenOptionIds([]);
    setShieldActive(false);
    setShowHintActive(false);
    localQStartRef.current = Date.now();

    if (prevStageIdRef.current && prevStageIdRef.current !== currentItem.stageId) {
      setStageTransition({ stageNum: currentItem.stageNumber, stageName: currentItem.stageName });
      audioEngine.playPowerUp();
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.65 } });
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
      stageTimerRef.current = window.setTimeout(() => setStageTransition(null), 5200);
    }
    prevStageIdRef.current = currentItem.stageId;
  }, [activeIndex, session?.status, currentItem?.id, selfCountdown]);

  // ספירה לאחור 3..2..1 במצב חי
  useEffect(() => {
    if (session?.mode !== 'live' || session?.status !== 'countdown') return;
    setCountdownNum(3);
    audioEngine.playCountdownBeep(3);
    const t1 = window.setTimeout(() => {
      setCountdownNum(2);
      audioEngine.playCountdownBeep(2);
    }, 1000);
    const t2 = window.setTimeout(() => {
      setCountdownNum(1);
      audioEngine.playCountdownBeep(1);
    }, 2000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [session?.status, session?.mode]);

  // ספירה לאחור 3..2..1 בכניסה לתרגול אישי
  useEffect(() => {
    if (selfCountdown === null) return;
    audioEngine.playCountdownBeep(selfCountdown);
    const t = window.setTimeout(() => {
      if (selfCountdown > 1) {
        setSelfCountdown(selfCountdown - 1);
      } else {
        audioEngine.playCountdownBeep(0);
        setSelfCountdown(null);
        localQStartRef.current = Date.now();
        audioEngine.startMusic(activeThemeId);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [selfCountdown, activeThemeId]);

  // הפעלת מוזיקת האווירה (MP3 שהועלה) בצורה יציבה מיד כשהשאלות פעילות
  useEffect(() => {
    if (!session || !game || isFinished) return;
    if (session.mode === 'live') {
      if (prevLiveStatusRef.current === 'countdown' && session.status === 'question') {
        audioEngine.playCountdownBeep(0);
      }
      prevLiveStatusRef.current = session.status;

      if (session.status === 'question' || session.status === 'review' || session.status === 'leaderboard') {
        audioEngine.startMusic(activeThemeId);
      }
    } else if (session.mode === 'self' && selfCountdown === null) {
      audioEngine.startMusic(activeThemeId);
    }
  }, [session?.status, session?.mode, activeThemeId, isFinished, selfCountdown, game]);

  useEffect(() => {
    if (!session || session.mode !== 'live' || session.status !== 'question' || !currentItem) return;
    const limit = currentItem.question.timeLimit || 20;
    setTimeLeft(limit);

    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - localQStartRef.current) / 1000);
      setTimeLeft(Math.max(0, limit - elapsed));
    }, 250);

    return () => clearInterval(interval);
  }, [session?.status, session?.current_question_index, currentItem?.id]);

  useEffect(() => {
    if (isFinished) {
      audioEngine.stopMusic();
      audioEngine.playFanfare();
      confetti({ particleCount: 110, spread: 80, origin: { y: 0.6 } });
    }
  }, [isFinished]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    const cleanPin = pinInput.trim();
    const cleanName = nickname.trim();
    if (cleanPin.length !== 6) return setJoinError('יש להזין קוד משחק בן 6 ספרות.');
    if (!cleanName) return setJoinError('יש להזין שם או כינוי.');

    setJoining(true);
    audioEngine.unlock();

    try {
      const [{ data: gData, error: gErr }, globalUrls] = await Promise.all([
        supabase.from('games').select('*').eq('pin_code', cleanPin).maybeSingle(),
        loadGlobalThemeAudioUrls(),
      ]);

      if (gErr || !gData) {
        setJoinError('לא נמצא משחק עם הקוד הזה.');
        return;
      }

      const loadedGame = gData as GameRecord;
      const { data: sessList } = await supabase
        .from('game_sessions')
        .select('*')
        .eq('game_id', loadedGame.id)
        .order('created_at', { ascending: false })
        .limit(1);

      let activeSession = sessList?.[0] as GameSession | undefined;
      if (!activeSession || activeSession.status === 'finished') {
        const { data: newSess, error: nsErr } = await supabase
          .from('game_sessions')
          .insert({
            game_id: loadedGame.id,
            pin_code: loadedGame.pin_code,
            mode: 'self',
            status: 'question',
            current_question_index: 0,
            selected_theme: personalTheme,
          })
          .select()
          .single();
        if (nsErr || !newSess) throw nsErr;
        activeSession = newSess as GameSession;
      }

      const clientToken = getOrCreateClientToken();
      const { data: upsertedPlayer, error: pErr } = await supabase
        .from('session_players')
        .upsert(
          {
            session_id: activeSession.id,
            client_token: clientToken,
            nickname: cleanName,
            animal_id: selectedAnimalId,
            is_removed: false,
          },
          { onConflict: 'session_id,client_token' }
        )
        .select()
        .single();

      if (pErr || !upsertedPlayer) throw pErr;
      const loadedPlayer = upsertedPlayer as SessionPlayer;
      const chosenTheme: ThemeId =
        activeSession.mode === 'self' ? personalTheme : activeSession.selected_theme || loadedGame.theme;

      localStorage.setItem(
        STORAGE_ACTIVE_SESSION,
        JSON.stringify({
          sessionId: activeSession.id,
          gameId: loadedGame.id,
          playerId: loadedPlayer.id,
          personalTheme: chosenTheme,
        })
      );

      audioEngine.setCustomUrls(mergeAudioUrls(globalUrls, loadedGame.audio_urls));
      setGame(loadedGame);
      setSession(activeSession);
      setPlayer(loadedPlayer);
      setPersonalTheme(chosenTheme);
      setSelfIndex(loadedPlayer.current_question_index || 0);

      // הפעלת ספירה לאחור 3..2..1 עם צלילים בכניסה לתרגול אישי
      if (activeSession.mode === 'self') {
        setSelfCountdown(3);
      }
    } catch (err) {
      setJoinError(`תקלה בהצטרפות: ${(err as Error).message}`);
    } finally {
      setJoining(false);
    }
  };

  const exitGame = () => {
    if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
    audioEngine.stopMusic();
    localStorage.removeItem(STORAGE_ACTIVE_SESSION);
    setSelfCountdown(null);
    setGame(null);
    setSession(null);
    setPlayer(null);
    onBackHome();
  };

  const advanceSelfQuestion = async () => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (!player) return;
    const next = selfIndex + 1;
    setSelfIndex(next);
    setHasAnswered(false);
    setFeedbackBanner(null);
    await supabase.from('session_players').update({ current_question_index: next }).eq('id', player.id);
  };

  const handleSubmitAnswer = async (res: QuestionSubmissionResult) => {
    if (!currentItem || !player || !session || hasAnswered) return;
    audioEngine.unlock();
    setHasAnswered(true);

    const elapsedMs = Math.max(200, Date.now() - localQStartRef.current);
    const basePoints = currentItem.question.points || 100;
    const ratio = res.partialRatio;

    let awarded = 0;
    let nextStreak = player.streak;
    let nextCoins = player.coins;

    if (ratio > 0) {
      const speedBonus =
        session.mode === 'live'
          ? Math.round((timeLeft / Math.max(1, currentItem.question.timeLimit || 20)) * 30)
          : 0;
      awarded = Math.round(basePoints * ratio) + speedBonus + (res.isCorrect ? player.streak * 10 : 0);
      nextStreak = res.isCorrect ? player.streak + 1 : player.streak;
      nextCoins += res.isCorrect ? 15 : 5;
      audioEngine.playCorrect();
      setFloatingPts(awarded);
      setTimeout(() => setFloatingPts(null), 1300);
    } else {
      audioEngine.playWrong();
      if (!shieldActive) {
        nextStreak = 0;
      }
    }

    const nextScore = player.score + awarded;

    const { data: savedAns } = await supabase
      .from('player_answers')
      .upsert(
        {
          session_id: session.id,
          player_id: player.id,
          question_id: currentItem.id,
          question_index: activeIndex,
          answer_payload: res.payload,
          is_correct: res.isCorrect,
          partial_ratio: ratio,
          points_awarded: awarded,
          response_time_ms: elapsedMs,
          needs_manual_review: !!res.needsManualReview,
        },
        { onConflict: 'session_id,player_id,question_id' }
      )
      .select()
      .single();

    if (savedAns) {
      setMyAnswers((prev) => [...prev.filter((a) => a.question_id !== currentItem.id), savedAns as PlayerAnswer]);
    }

    await supabase
      .from('session_players')
      .update({
        score: nextScore,
        coins: nextCoins,
        streak: nextStreak,
        current_question_index: session.mode === 'live' ? activeIndex : selfIndex,
      })
      .eq('id', player.id);

    setPlayer((p) => (p ? { ...p, score: nextScore, coins: nextCoins, streak: nextStreak } : p));

    setFeedbackBanner({
      isCorrect: res.isCorrect,
      partialRatio: ratio,
      correctSummary: res.correctSummaryText,
      teacherFeedback: currentItem.question.feedback,
      needsReview: res.needsManualReview,
    });

    if (session.mode === 'self' && res.isCorrect) {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        advanceSelfQuestion();
      }, 4200);
    }
  };

  const useFiftyFifty = async () => {
    if (!player || !currentItem || player.powerups.fiftyFifty <= 0 || currentItem.question.type !== 'mc') return;
    const wrongOpts = (currentItem.question.options || []).filter((o) => !o.isCorrect).slice(0, 2);
    if (wrongOpts.length === 0) return;
    audioEngine.playPowerUp();
    setHiddenOptionIds(wrongOpts.map((o) => o.id));
    const nextPu = { ...player.powerups, fiftyFifty: player.powerups.fiftyFifty - 1 };
    setPlayer({ ...player, powerups: nextPu });
    await supabase.from('session_players').update({ powerups: nextPu }).eq('id', player.id);
  };

  const useShield = async () => {
    if (!player || player.powerups.shield <= 0 || shieldActive) return;
    audioEngine.playPowerUp();
    setShieldActive(true);
    const nextPu = { ...player.powerups, shield: player.powerups.shield - 1 };
    setPlayer({ ...player, powerups: nextPu });
    await supabase.from('session_players').update({ powerups: nextPu }).eq('id', player.id);
  };

  const useHint = async () => {
    if (!player || !currentItem || player.powerups.hint <= 0 || !currentItem.question.hint || showHintActive) return;
    audioEngine.playPowerUp();
    setShowHintActive(true);
    const nextPu = { ...player.powerups, hint: player.powerups.hint - 1 };
    setPlayer({ ...player, powerups: nextPu });
    await supabase.from('session_players').update({ powerups: nextPu }).eq('id', player.id);
  };

  // 1. מסך כניסה
  if (!game || !session || !player) {
    return (
      <ThemeBackground themeId={personalTheme} className="flex flex-col items-center p-3 sm:p-6">
        <form
          onSubmit={handleJoin}
          className="my-auto w-full max-w-2xl bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl p-5 sm:p-7 text-slate-900 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h1 className="text-2xl sm:text-3xl font-black">{STUDENT_SCREEN_TEXTS.title}</h1>
            <button type="button" onClick={onBackHome} className="text-sm font-bold text-slate-500 hover:text-slate-800">
              {STUDENT_SCREEN_TEXTS.backButton}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600">{STUDENT_SCREEN_TEXTS.pinLabel}</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full rounded-xl border-2 border-slate-300 px-3.5 py-2.5 text-xl font-mono font-black tracking-widest text-center focus:border-indigo-500 focus:outline-none mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">{STUDENT_SCREEN_TEXTS.nicknameLabel}</label>
              <input
                type="text"
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={STUDENT_SCREEN_TEXTS.nicknamePlaceholder}
                className="w-full rounded-xl border-2 border-slate-300 px-3.5 py-2.5 text-lg font-bold focus:border-indigo-500 focus:outline-none mt-1"
              />
            </div>
          </div>

          {detectedMode !== 'live' && (
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1.5">{STUDENT_SCREEN_TEXTS.themeLabel}</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.values(THEMES).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPersonalTheme(t.id)}
                    className={`p-2 rounded-xl border-2 text-xs font-extrabold transition-all ${
                      personalTheme === t.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 scale-[1.02]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1.5">{STUDENT_SCREEN_TEXTS.animalLabel}</label>
            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5 max-h-48 overflow-y-auto p-1.5 rounded-2xl bg-slate-100 border border-slate-200">
              {ANIMALS_PRESET.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAnimalId(a.id)}
                  className={`p-1 rounded-xl flex items-center justify-center transition-all ${
                    selectedAnimalId === a.id
                      ? 'bg-indigo-600 ring-2 ring-amber-400 scale-105'
                      : 'bg-white hover:bg-indigo-50'
                  }`}
                >
                  <AnimalAvatar animalId={a.id} size={40} animate={selectedAnimalId === a.id} />
                </button>
              ))}
            </div>
          </div>

          {joinError && <div className="text-sm font-bold text-rose-600 text-center">{joinError}</div>}

          <button
            type="submit"
            disabled={joining}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 text-white font-black text-xl shadow-lg"
          >
            {joining ? 'מתחברים...' : STUDENT_SCREEN_TEXTS.joinButton}
          </button>
        </form>
      </ThemeBackground>
    );
  }

  const sortedPlayers = [...allPlayers].sort((a, b) => b.score - a.score);
  const myRank = sortedPlayers.findIndex((p) => p.id === player.id) + 1;
  const showTotalQuestions = game.audio_urls?.showTotalQuestions !== false;
  const totalStages = Math.max(1, game.stages.length);

  // 2. לובי המתנה
  if (session.mode === 'live' && session.status === 'lobby') {
    return (
      <ThemeBackground themeId={activeThemeId} className="flex flex-col items-center p-4">
        <div className={`my-auto w-full max-w-md rounded-3xl border p-8 text-center flex flex-col items-center gap-4 ${theme.cardBgClass}`}>
          <AnimalAvatar animalId={player.animal_id} size={96} />
          <h2 className="text-3xl font-black">{player.nickname}</h2>
          <p className="font-bold opacity-80">התחברות הצליחה! ממתינים לתחילת המשחק...</p>
          <div className="px-4 py-2 rounded-full bg-indigo-100 text-indigo-900 font-bold text-sm">
            משתתפים בלובי: {allPlayers.length}
          </div>
          <button onClick={exitGame} className="text-xs font-bold text-rose-600 underline mt-2">
            יציאה מהלובי
          </button>
        </div>
      </ThemeBackground>
    );
  }

  // 3. ספירה לאחור (משותף גם למשחק חי וגם לתרגול אישי בכניסה!)
  if ((session.mode === 'live' && session.status === 'countdown') || selfCountdown !== null) {
    const shownNum = session.mode === 'live' ? countdownNum : selfCountdown;
    return (
      <ThemeBackground themeId={activeThemeId} className="flex flex-col items-center p-4">
        <div className={`my-auto w-full max-w-md rounded-3xl border p-10 text-center shadow-2xl ${theme.cardBgClass}`}>
          <div className="text-2xl font-extrabold mb-3">מתחילים!</div>
          <div className="text-8xl font-black text-indigo-600 animate-bounce">{shownNum}</div>
        </div>
      </ThemeBackground>
    );
  }

  // 4. מסך סיכום
  if (isFinished) {
    const wrongAnswers = myAnswers.filter((a) => !a.is_correct && a.manually_approved !== true);
    return (
      <ThemeBackground themeId={activeThemeId} className="flex flex-col items-center p-3 sm:p-6">
        <div className={`my-auto w-full max-w-2xl rounded-3xl border p-5 sm:p-8 text-center flex flex-col gap-5 ${theme.cardBgClass}`}>
          <div className="flex flex-col items-center gap-2">
            <AnimalAvatar animalId={player.animal_id} size={84} />
            <h2 className="text-3xl font-black">כל הכבוד, {player.nickname}!</h2>
            <p className="text-sm font-bold opacity-75">המשחק הסתיים</p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-950 border border-indigo-200">
              <div className="text-xs font-bold">ניקוד סופי</div>
              <div className="text-2xl font-black">{player.score}</div>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50 text-amber-950 border border-amber-200">
              <div className="text-xs font-bold">מטבעות</div>
              <div className="text-2xl font-black">{player.coins}</div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-950 border border-emerald-200">
              <div className="text-xs font-bold">{session.mode === 'live' ? 'דירוג' : 'שלבים'}</div>
              <div className="text-2xl font-black">
                {session.mode === 'live' ? `#${myRank || 1}` : `${totalStages}/${totalStages}`}
              </div>
            </div>
          </div>

          {session.mode === 'live' && (
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-slate-900">
              <div className="font-extrabold mb-3 flex items-center justify-center gap-1.5">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>פודיום המובילים (1-3)</span>
              </div>
              <div className="grid grid-cols-3 gap-2 items-end">
                {[1, 0, 2].map((idx) => {
                  const p = sortedPlayers[idx];
                  if (!p) return <div key={idx} />;
                  const barH = ['h-24 bg-amber-300', 'h-16 bg-slate-200', 'h-12 bg-orange-200'][idx];
                  return (
                    <div key={p.id} className="flex flex-col items-center gap-1">
                      <AnimalAvatar animalId={p.animal_id} size={46} />
                      <div className="text-xs font-extrabold truncate max-w-full">{p.nickname}</div>
                      <div className="text-[11px] font-bold text-indigo-700">{p.score}</div>
                      <div className={`w-full rounded-t-xl flex items-center justify-center font-black ${barH}`}>
                        #{idx + 1}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setShowMistakesModal(true)}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold flex items-center gap-1.5"
            >
              <AlertCircle className="w-4 h-4" /> במה טעיתי? ({wrongAnswers.length})
            </button>
            <button
              onClick={exitGame}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold"
            >
              חזרה למסך הראשי
            </button>
          </div>
        </div>

        {showMistakesModal && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white text-slate-900 rounded-3xl max-w-lg w-full max-h-[85dvh] flex flex-col p-4 sm:p-5 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b shrink-0">
                <h3 className="text-lg sm:text-xl font-black">סקירת שאלות לשיפור ({wrongAnswers.length})</h3>
                <button onClick={() => setShowMistakesModal(false)} className="p-1">
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 py-3 flex flex-col gap-3">
                {wrongAnswers.length === 0 ? (
                  <p className="text-center font-bold text-emerald-700 py-6">
                    אין טעויות! ביצוע מושלם! 🎉
                  </p>
                ) : (
                  wrongAnswers.map((ans) => {
                    const item = playableItems.find((it) => it.id === ans.question_id);
                    if (!item) return null;
                    const rightAns = getCorrectAnswerText(item.question);
                    return (
                      <div key={ans.id} className="p-3 rounded-2xl border border-rose-200 bg-rose-50/60 text-start">
                        <div className="font-bold tashkeel-safe text-sm sm:text-base">{item.question.questionText}</div>
                        {rightAns && (
                          <div className="mt-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 text-xs sm:text-sm font-bold flex items-center gap-1.5 tashkeel-safe">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>התשובה הנכונה: {rightAns}</span>
                          </div>
                        )}
                        {item.question.feedback && (
                          <div className="text-xs text-slate-700 mt-1.5 tashkeel-safe">
                            הסבר: {item.question.feedback}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </ThemeBackground>
    );
  }

  // 5. מסך משחק פעיל
  const stageProgressPct = currentItem
    ? Math.round((currentItem.stageNumber / totalStages) * 100)
    : 0;
  const isLiveReview = session.mode === 'live' && (session.status === 'review' || session.status === 'leaderboard');
  const qDisabled = hasAnswered || isLiveReview;

  return (
    <ThemeBackground themeId={activeThemeId} className="mobile-fit-screen flex flex-col p-1.5 sm:p-4">
      <div className="max-w-4xl lg:max-w-6xl mx-auto w-full h-full flex flex-col gap-1.5 sm:gap-3 min-h-0">
        <header className={`shrink-0 rounded-2xl border backdrop-blur-md px-2.5 py-1.5 sm:px-4 sm:py-2 flex flex-col gap-1 ${theme.headerBgClass}`}>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <AnimalAvatar animalId={player.animal_id} size={26} />
              <span className="font-extrabold text-xs sm:text-base truncate">
                {player.nickname}
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[10px] sm:text-xs font-bold shrink-0">
                שלב {currentItem?.stageNumber || 1}/{totalStages}
              </span>
              {showTotalQuestions && (
                <span className="text-[10px] sm:text-xs font-bold opacity-85 shrink-0">
                  ש׳ {activeIndex + 1}/{playableItems.length}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {session.mode === 'live' && session.status === 'question' && (
                <span className={`px-2 py-0.5 rounded-lg font-black text-xs sm:text-sm ${timeLeft <= 5 ? 'bg-rose-600 text-white animate-pulse' : 'bg-white text-slate-900'}`}>
                  ⏱ {timeLeft}
                </span>
              )}
              <button
                type="button"
                disabled={qDisabled || player.powerups.hint <= 0 || !currentItem?.question.hint || showHintActive}
                onClick={useHint}
                className="px-1.5 py-0.5 rounded-lg bg-amber-500/95 disabled:opacity-35 text-slate-950 text-[10px] sm:text-xs font-extrabold flex items-center gap-0.5"
                title="רמז"
              >
                <HelpCircle className="w-3 h-3" /> רמז ({player.powerups.hint})
              </button>
              <button
                onClick={() => {
                  const m = !muted;
                  setMuted(m);
                  audioEngine.setMuted(m);
                }}
                className="p-1 rounded-lg bg-white/10"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button onClick={exitGame} className="p-1 rounded-lg bg-rose-500/80 text-white" title="יציאה">
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 shrink-0">
              <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-400/20 font-black text-[11px] sm:text-xs text-amber-200">
                <Trophy className="w-3 h-3 shrink-0" /> {player.score}
              </span>
              <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-yellow-400/15 font-bold text-[11px] sm:text-xs text-yellow-100">
                <Coins className="w-3 h-3 shrink-0" /> {player.coins}
              </span>
              <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-orange-400/20 font-bold text-[11px] sm:text-xs text-orange-200">
                <Flame className="w-3 h-3 shrink-0" /> {player.streak}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {player.powerups.fiftyFifty > 0 && player.score >= 400 && (
                <button
                  type="button"
                  disabled={qDisabled || (currentItem?.question.type !== 'mc' && currentItem?.question.type !== 'video')}
                  onClick={useFiftyFifty}
                  className="px-2 py-0.5 rounded-md bg-purple-500/95 disabled:opacity-35 text-white text-[10px] sm:text-xs font-extrabold flex items-center gap-0.5 shadow"
                >
                  <Wand2 className="w-3 h-3" /> 50/50
                </button>
              )}
              {((player.powerups.shield > 0 && player.streak >= 4) || shieldActive) && (
                <button
                  type="button"
                  disabled={qDisabled || shieldActive}
                  onClick={useShield}
                  className={`px-2 py-0.5 rounded-md text-[10px] sm:text-xs font-extrabold flex items-center gap-0.5 shadow ${
                    shieldActive ? 'bg-cyan-400 text-slate-950' : 'bg-cyan-600/95 text-white disabled:opacity-35'
                  }`}
                >
                  <Shield className="w-3 h-3" /> {shieldActive ? 'מגן פעיל ✓' : 'מגן'}
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-all duration-500"
              style={{ width: `${stageProgressPct}%` }}
            />
          </div>
        </header>

        <main className={`relative flex-1 min-h-0 rounded-2xl sm:rounded-3xl border p-2.5 sm:p-5 lg:p-7 flex flex-col justify-between overflow-hidden ${theme.cardBgClass}`}>
          {floatingPts !== null && (
            <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full bg-emerald-500 text-white font-black text-2xl shadow-xl anim-pop-score">
              +{floatingPts} נק׳!
            </div>
          )}

          {/* כרטיס זכוכית ניגודי וברור למעבר שלב (5.2 שניות) */}
          {stageTransition && (
            <div
              onClick={() => setStageTransition(null)}
              className="absolute inset-0 z-30 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
            >
              <div className="w-full max-w-md rounded-3xl bg-slate-900/95 border-2 border-amber-400/90 shadow-[0_0_50px_rgba(251,191,36,0.35)] p-6 sm:p-8 text-center text-white anim-level-up flex flex-col items-center">
                <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center mb-3">
                  <Award className="w-10 h-10 text-amber-300 animate-bounce" />
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-amber-300 tracking-wide">
                  השלמת שלב בהצלחה!
                </div>
                <div className="text-2xl sm:text-4xl font-black mt-1 text-white drop-shadow">
מתקדמים לשלב {stageTransition.stageNum}{stageTransition.stageName !== `שלב ${stageTransition.stageNum}` ? `: ${stageTransition.stageName}` : ''}                </div>
                <div className="text-xs sm:text-sm text-slate-200 mt-2">
                  כל הכבוד — ממשיכים לאתגר הבא!
                </div>
                <span className="mt-4 px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold shadow">
                  לחיצה להמשך מיידי
                </span>
              </div>
            </div>
          )}

          {currentItem ? (
            <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
              <div className="my-auto w-full min-w-0">
                <QuestionRenderer
                  question={currentItem.question}
                  parentPassageText={currentItem.parentPassageText}
                  direction={game.direction}
                  fontSize={game.font_size}
                  mode={isLiveReview || hasAnswered ? 'review' : 'play'}
                  disabled={qDisabled}
                  hiddenOptionIds={hiddenOptionIds}
                  showHint={showHintActive}
                  onSubmit={handleSubmitAnswer}
                />
              </div>
            </div>
          ) : (
            <div className="text-center font-bold py-10">טוענים את השאלה...</div>
          )}

          {(feedbackBanner || (session.mode === 'live' && session.status === 'review')) && (
            <div
              className={`shrink-0 mt-1 rounded-xl p-1.5 sm:p-2.5 border-2 flex flex-wrap items-center justify-between gap-1.5 max-h-[30dvh] overflow-y-auto ${
                feedbackBanner?.isCorrect
                  ? 'bg-emerald-100 border-emerald-400 text-emerald-950'
                  : feedbackBanner?.partialRatio && feedbackBanner.partialRatio > 0
                  ? 'bg-amber-100 border-amber-400 text-amber-950'
                  : 'bg-rose-100 border-rose-300 text-rose-950'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className={`font-black flex items-center gap-1.5 ${(feedbackBanner?.teacherFeedback?.length || 0) > 65 ? 'text-[11px] sm:text-sm' : 'text-xs sm:text-base'}`}>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {feedbackBanner
                      ? feedbackBanner.isCorrect
                        ? 'תשובה נכונה! כל הכבוד!'
                        : feedbackBanner.needsReview
                        ? 'התשובה נשלחה לבדיקת המורה!'
                        : feedbackBanner.partialRatio > 0
                        ? `הצלחה חלקית (${Math.round(feedbackBanner.partialRatio * 100)}%)`
                        : 'לא מדויק — לומדים מכל ניסיון!'
                      : 'הזמן הסתיים — מציגים את התשובה הנכונה'}
                  </span>
                </div>
                {feedbackBanner && !feedbackBanner.isCorrect && feedbackBanner.correctSummary && (
                  <div className={`font-bold mt-0.5 break-words ${feedbackBanner.correctSummary.length > 55 ? 'text-[10px] sm:text-xs leading-snug' : 'text-xs tashkeel-safe'}`}>
                    התשובה הנכונה: {feedbackBanner.correctSummary}
                  </div>
                )}
                {feedbackBanner?.teacherFeedback && (
                  <div className={`opacity-95 mt-0.5 break-words ${feedbackBanner.teacherFeedback.length > 65 ? 'text-[10px] sm:text-xs leading-snug' : 'text-[11px] sm:text-xs tashkeel-safe'}`}>
                    {feedbackBanner.teacherFeedback}
                  </div>
                )}
              </div>

              {session.mode === 'self' ? (
                <button
                  type="button"
                  onClick={advanceSelfQuestion}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold shrink-0"
                >
                  לשאלה הבאה ←
                </button>
              ) : (
                <span className="text-[11px] font-bold opacity-75 shrink-0">ממתינים לשאלה הבאה...</span>
              )}
            </div>
          )}
        </main>
      </div>
    </ThemeBackground>
  );
};
