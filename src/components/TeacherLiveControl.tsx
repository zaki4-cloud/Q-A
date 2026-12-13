import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Monitor,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { ThemeBackground } from './ThemeBackground';
import { AnimalAvatar } from './AnimalAvatar';
import { QuestionRenderer } from './QuestionRenderer';
import { THEMES } from '../data/themes';
import { audioEngine } from '../lib/audioEngine';
import { supabase } from '../lib/supabase';
import {
  flattenPlayableItems,
  GameRecord,
  GameSession,
  PlayerAnswer,
  SessionPlayer,
} from '../types';

interface TeacherLiveControlProps {
  game: GameRecord;
  initialSession: GameSession;
  onExit: () => void;
}

export const TeacherLiveControl: React.FC<TeacherLiveControlProps> = ({
  game,
  initialSession,
  onExit,
}) => {
  const [session, setSession] = useState<GameSession>(initialSession);
  const [players, setPlayers] = useState<SessionPlayer[]>([]);
  const [answers, setAnswers] = useState<PlayerAnswer[]>([]);
  const [activeTab, setActiveTab] = useState<'main' | 'monitor'>('main');
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [prevRanks, setPrevRanks] = useState<Record<string, number>>({});
  const [muted, setMuted] = useState(audioEngine.getMuted());
  const [volume, setVolume] = useState(audioEngine.getVolume());
  const [copied, setCopied] = useState(false);

  const playableItems = useMemo(() => flattenPlayableItems(game), [game]);
  const currentItem = playableItems[session.current_question_index];
  const theme = THEMES[session.selected_theme || game.theme] || THEMES.classic;

  const joinUrl = `${window.location.origin}/?pin=${game.pin_code}`;

  // טעינה ראשונית + סנכרון Realtime
  const fetchSessionData = async () => {
    const [{ data: pData }, { data: aData }] = await Promise.all([
      supabase
        .from('session_players')
        .select('*')
        .eq('session_id', session.id)
        .eq('is_removed', false)
        .order('score', { ascending: false }),
      supabase
        .from('player_answers')
        .select('*')
        .eq('session_id', session.id),
    ]);
    if (pData) setPlayers(pData as SessionPlayer[]);
    if (aData) setAnswers(aData as PlayerAnswer[]);
  };

  useEffect(() => {
    fetchSessionData();
    audioEngine.setCustomUrls(game.audio_urls);

    const ch = supabase
      .channel(`teacher_live_${session.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'session_players', filter: `session_id=eq.${session.id}` },
        () => fetchSessionData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_answers', filter: `session_id=eq.${session.id}` },
        () => fetchSessionData()
      )
      .subscribe();

    return () => {
      audioEngine.stopMusic();
      supabase.removeChannel(ch);
    };
  }, [session.id]);

  // ספירה לאחור 3..2..1 בתחילת משחק
  useEffect(() => {
    if (session.status !== 'countdown') return;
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
    const t3 = window.setTimeout(async () => {
      audioEngine.playCountdownBeep(0);
      audioEngine.startMusic(session.selected_theme || game.theme);
      await updateSession({
        status: 'question',
        current_question_index: 0,
        question_started_at: new Date().toISOString(),
      });
    }, 3000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [session.status]);

  // טיימר לשאלה חיה + מעבר אוטומטי כשכולם ענו או נגמר הזמן
  useEffect(() => {
    if (session.status !== 'question' || !currentItem || session.mode !== 'live') return;
    const limit = currentItem.question.timeLimit || 20;
    setTimeLeft(limit);

    const interval = window.setInterval(() => {
      if (!session.question_started_at) return;
      const elapsed = Math.floor((Date.now() - new Date(session.question_started_at).getTime()) / 1000);
      const rem = Math.max(0, limit - elapsed);
      setTimeLeft(rem);
      if (rem === 0) {
        clearInterval(interval);
        revealQuestionResults();
      }
    }, 250);

    return () => clearInterval(interval);
  }, [session.status, session.current_question_index, session.question_started_at]);

  const currentQuestionAnswers = useMemo(
    () => (currentItem ? answers.filter((a) => a.question_id === currentItem.id) : []),
    [answers, currentItem?.id]
  );

  useEffect(() => {
    if (
      session.mode === 'live' &&
      session.status === 'question' &&
      players.length > 0 &&
      currentQuestionAnswers.length >= players.length
    ) {
      revealQuestionResults();
    }
  }, [currentQuestionAnswers.length, players.length, session.status]);

  // קונפטי בפודיום סיום
  useEffect(() => {
    if (session.status === 'finished') {
      audioEngine.stopMusic();
      audioEngine.playFanfare();
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
    }
  }, [session.status]);

  const updateSession = async (patch: Partial<GameSession>) => {
    const { data, error } = await supabase
      .from('game_sessions')
      .update(patch)
      .eq('id', session.id)
      .select()
      .single();
    if (!error && data) setSession(data as GameSession);
  };

  const startLiveGame = async () => {
    if (playableItems.length === 0) return alert('אין שאלות במשחק!');
    audioEngine.unlock();
    await updateSession({ status: 'countdown', current_question_index: 0 });
  };

  const revealQuestionResults = async () => {
    if (session.status !== 'question') return;
    await updateSession({ status: 'review' });
  };

  const showTop3Leaderboard = async () => {
    const rankMap: Record<string, number> = {};
    [...players]
      .sort((a, b) => b.score - a.score)
      .forEach((p, idx) => {
        rankMap[p.id] = idx + 1;
      });
    setPrevRanks(rankMap);
    await updateSession({ status: 'leaderboard' });
  };

  const goToNextQuestion = async () => {
    const nextIdx = session.current_question_index + 1;
    if (nextIdx >= playableItems.length) {
      await updateSession({ status: 'finished' });
    } else {
      await updateSession({
        status: 'question',
        current_question_index: nextIdx,
        question_started_at: new Date().toISOString(),
      });
    }
  };

  const resetGameFromLobby = async () => {
    if (!confirm('לאפס את המשחק ולהתחיל מחדש עם אותן שאלות?')) return;
    await supabase.from('player_answers').delete().eq('session_id', session.id);
    await supabase.from('session_players').delete().eq('session_id', session.id);
    setPrevRanks({});
    await updateSession({
      status: 'lobby',
      current_question_index: 0,
      question_started_at: null,
    });
    fetchSessionData();
  };

  const removePlayer = async (player: SessionPlayer) => {
    if (!confirm(`להסיר את ${player.nickname} מהמשחק?`)) return;
    await supabase.from('session_players').update({ is_removed: true }).eq('id', player.id);
    fetchSessionData();
  };

  // אישור ידני מהיר לשאלה פתוחה
  const handleManualApprove = async (ans: PlayerAnswer, approve: boolean) => {
    const q = playableItems.find((it) => it.id === ans.question_id)?.question;
    const pts = approve ? q?.points || 100 : 0;
    const delta = pts - (ans.points_awarded || 0);

    await supabase
      .from('player_answers')
      .update({
        is_correct: approve,
        partial_ratio: approve ? 1 : 0,
        points_awarded: pts,
        needs_manual_review: false,
        manually_approved: approve,
      })
      .eq('id', ans.id);

    if (delta !== 0) {
      const pl = players.find((p) => p.id === ans.player_id);
      if (pl) {
        await supabase
          .from('session_players')
          .update({
            score: Math.max(0, pl.score + delta),
            coins: approve ? pl.coins + 10 : pl.coins,
          })
          .eq('id', pl.id);
      }
    }
    fetchSessionData();
  };

  // 3 המהירים שענו נכון בשאלה הנוכחית
  const fastestCorrectTop3 = useMemo(() => {
    return currentQuestionAnswers
      .filter((a) => a.is_correct)
      .sort((a, b) => a.response_time_ms - b.response_time_ms)
      .slice(0, 3)
      .map((a) => ({
        answer: a,
        player: players.find((p) => p.id === a.player_id),
      }))
      .filter((x) => x.player);
  }, [currentQuestionAnswers, players]);

  // מובילים כלליים 1-3 עם אינדיקציית עלייה/ירידה
  const overallTop3 = useMemo(() => {
    return [...players]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((p, idx) => {
        const newRank = idx + 1;
        const oldRank = prevRanks[p.id];
        const diff = oldRank ? oldRank - newRank : 0;
        return { player: p, rank: newRank, diff };
      });
  }, [players, prevRanks]);

  // שאלות שבהן טעו יותר מ-2 שחקנים (עבור מסך השליטה למטה)
  const strugglingQuestions = useMemo(() => {
    const grouped: Record<string, { itemTitle: string; wrongNames: string[] }> = {};
    answers
      .filter((a) => !a.is_correct && a.manually_approved !== true)
      .forEach((a) => {
        const pl = players.find((p) => p.id === a.player_id);
        const item = playableItems.find((it) => it.id === a.question_id);
        if (!pl || !item) return;
        if (!grouped[a.question_id]) {
          grouped[a.question_id] = { itemTitle: item.question.questionText, wrongNames: [] };
        }
        if (!grouped[a.question_id].wrongNames.includes(pl.nickname)) {
          grouped[a.question_id].wrongNames.push(pl.nickname);
        }
      });
    return Object.entries(grouped)
      .filter(([, info]) => info.wrongNames.length > 2)
      .map(([id, info]) => ({ id, ...info }));
  }, [answers, players, playableItems]);

  return (
    <ThemeBackground themeId={session.selected_theme || game.theme} className="p-3 sm:p-6">
      <div className="max-w-6xl mx-auto flex flex-col gap-4">
        {/* סרגל עליון של המורה */}
        <header className={`rounded-2xl border backdrop-blur-md px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${theme.headerBgClass}`}>
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-lg sm:text-xl">{game.title}</span>
            <span className="px-3 py-1 rounded-full bg-white/15 font-mono font-bold text-sm">
              קוד: {game.pin_code}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveTab('main')}
              className={`px-3 py-1.5 rounded-xl text-sm font-bold flex items-center gap-1.5 ${
                activeTab === 'main' ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              <Monitor className="w-4 h-4" /> מסך ראשי
            </button>
            <button
              onClick={() => setActiveTab('monitor')}
              className={`px-3 py-1.5 rounded-xl text-sm font-bold flex items-center gap-1.5 ${
                activeTab === 'monitor' ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              <Users className="w-4 h-4" /> מעקב התקדמות ({players.length})
            </button>

            <div className="flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-xl">
              <button
                onClick={() => {
                  const m = !muted;
                  setMuted(m);
                  audioEngine.setMuted(m);
                }}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  audioEngine.setVolume(v);
                }}
                className="w-16 accent-amber-400"
              />
            </div>

            <button
              onClick={resetGameFromLobby}
              className="px-3 py-1.5 rounded-xl bg-amber-500/90 hover:bg-amber-400 text-slate-950 text-sm font-bold flex items-center gap-1"
            >
              <RotateCcw className="w-4 h-4" /> איפוס
            </button>
            <button
              onClick={onExit}
              className="px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-sm font-bold"
            >
              יציאה
            </button>
          </div>
        </header>

        {/* לשונית מעקב התקדמות שחקנים + שאלות עם >2 טעויות */}
        {activeTab === 'monitor' ? (
          <div className={`rounded-3xl border p-5 flex flex-col gap-5 ${theme.cardBgClass}`}>
            <h2 className="text-2xl font-extrabold">מעקב שחקנים בזמן אמת</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {players.map((p) => {
                const pItem = playableItems[p.current_question_index];
                return (
                  <div key={p.id} className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
                    <div className="flex items-center gap-3">
                      <AnimalAvatar animalId={p.animal_id} size={46} />
                      <div>
                        <div className="font-extrabold">{p.nickname}</div>
                        <div className="text-xs text-slate-500">
                          {pItem ? `שלב ${pItem.stageNumber} • שאלה ${p.current_question_index + 1}/${playableItems.length}` : 'סיום'}
                        </div>
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="font-extrabold text-indigo-700">{p.score} נק׳</div>
                      <div className="text-xs text-amber-600">רצף: {p.streak}</div>
                    </div>
                  </div>
                );
              })}
              {players.length === 0 && <p className="text-slate-500">עדיין לא הצטרפו שחקנים.</p>}
            </div>

            {/* בדיקת שאלות פתוחות שדורשות אישור */}
            {answers.some((a) => a.needs_manual_review) && (
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-slate-900">
                <h3 className="font-extrabold mb-2">תשובות פתוחות הממתינות לאישור מהיר:</h3>
                <div className="flex flex-col gap-2">
                  {answers
                    .filter((a) => a.needs_manual_review)
                    .map((a) => {
                      const pl = players.find((p) => p.id === a.player_id);
                      const text = (a.answer_payload as { text?: string })?.text || '';
                      return (
                        <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-xl border">
                          <div>
                            <span className="font-bold">{pl?.nickname}: </span>
                            <span className="tashkeel-safe">{text}</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleManualApprove(a, true)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-sm font-bold flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-4 h-4" /> אשר תשובה
                            </button>
                            <button
                              onClick={() => handleManualApprove(a, false)}
                              className="px-3 py-1 rounded-lg bg-rose-600 text-white text-sm font-bold flex items-center gap-1"
                            >
                              <XCircle className="w-4 h-4" /> דחה
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* פאנל תחתון: שאלות שבהן טעו יותר מ-2 שחקנים */}
            <div className="mt-2 p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-950">
              <div className="flex items-center gap-2 font-extrabold text-lg mb-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <span>שאלות בהן טעו יותר מ-2 שחקנים:</span>
              </div>
              {strugglingQuestions.length === 0 ? (
                <p className="text-sm text-rose-800/80">כרגע אין שאלות עם יותר מ-2 טעויות.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {strugglingQuestions.map((sq) => (
                    <div key={sq.id} className="bg-white/90 rounded-xl p-3 border border-rose-200">
                      <div className="font-bold tashkeel-safe">{sq.itemTitle}</div>
                      <div className="text-sm text-rose-700 mt-1">
                        כמות שחקנים שטעו: <b>{sq.wrongNames.length}</b> ({sq.wrongNames.join(', ')})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* לשונית מסך ראשי */
          <>
            {/* לובי המתנה */}
            {session.status === 'lobby' && (
              <div className={`rounded-3xl border p-6 flex flex-col gap-6 ${theme.cardBgClass}`}>
                <div className="flex flex-col md:flex-row items-center justify-between gap-6 bg-slate-900/5 p-5 rounded-2xl">
                  <div className="text-center md:text-start">
                    <div className="text-sm font-bold opacity-75">היכנסו עם הקוד בן 6 הספרות:</div>
                    <div className="text-5xl sm:text-6xl font-black tracking-widest text-indigo-700 my-2 font-mono">
                      {game.pin_code}
                    </div>
                    <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(joinUrl);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-900 text-xs font-bold flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" /> {copied ? 'הועתק!' : 'העתק קישור ישיר'}
                      </button>
                      {session.mode === 'live' ? (
                        <button
                          onClick={startLiveGame}
                          className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center gap-2 shadow-lg"
                        >
                          <Play className="w-5 h-5" /> התחל משחק כיתתי חי ({players.length})
                        </button>
                      ) : (
                        <span className="px-4 py-2 rounded-xl bg-indigo-100 text-indigo-900 font-bold text-sm">
                          מצב חקר אישי פעיל — התלמידים משחקים בקצב שלהם
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="bg-white p-3 rounded-2xl shadow-md flex flex-col items-center gap-1">
                    <QRCodeSVG value={joinUrl} size={150} />
                    <span className="text-xs font-bold text-slate-600">סרקו להצטרפות ישירה</span>
                  </div>
                </div>

                <div>
                  <h3 className="font-extrabold text-lg mb-3">
                    שחקנים בלובי ({players.length}) — לחיצה על שחקן תסיר אותו:
                  </h3>
                  <div className="flex flex-wrap gap-3">
                    {players.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => removePlayer(p)}
                        title="לחץ להסרת השחקן"
                        className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border-2 border-slate-200 hover:border-rose-400 hover:bg-rose-50 text-slate-900 shadow-sm transition-all"
                      >
                        <AnimalAvatar animalId={p.animal_id} size={40} />
                        <span className="font-extrabold">{p.nickname}</span>
                      </button>
                    ))}
                    {players.length === 0 && (
                      <p className="text-sm opacity-70">ממתין להצטרפות תלמידים...</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ספירה לאחור */}
            {session.status === 'countdown' && (
              <div className={`rounded-3xl border p-12 text-center ${theme.cardBgClass}`}>
                <div className="text-2xl font-bold mb-2">מתחילים בעוד...</div>
                <div className="text-8xl font-black text-indigo-600 animate-bounce">{countdownNum}</div>
              </div>
            )}

            {/* הצגת שאלה חיה + תצוגת תשובה נכונה */}
            {(session.status === 'question' || session.status === 'review') && currentItem && (
              <div className={`rounded-3xl border p-5 sm:p-7 flex flex-col gap-5 ${theme.cardBgClass}`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3">
                  <div className="flex items-center gap-2">
                    {currentItem.stageImageUrl && (
                      <img src={currentItem.stageImageUrl} alt="" className="w-9 h-9 rounded-lg object-cover" />
                    )}
                    <span className={`px-3 py-1 rounded-full text-sm font-extrabold ${theme.accentBadgeClass}`}>
                      שלב {currentItem.stageNumber}: {currentItem.stageName}
                    </span>
                    <span className="text-sm font-bold opacity-75">
                      שאלה {session.current_question_index + 1} מתוך {playableItems.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {session.status === 'question' && (
                      <div className={`px-4 py-1.5 rounded-2xl font-black text-2xl ${timeLeft <= 5 ? 'bg-rose-600 text-white animate-pulse' : 'bg-indigo-100 text-indigo-900'}`}>
                        ⏱ {timeLeft}
                      </div>
                    )}
                    <span className="text-sm font-bold">
                      ענו: {currentQuestionAnswers.length}/{players.length}
                    </span>
                  </div>
                </div>

                <QuestionRenderer
                  question={currentItem.question}
                  parentPassageText={currentItem.parentPassageText}
                  direction={game.direction}
                  fontSize={game.font_size}
                  mode="review"
                  disabled
                  onSubmit={() => {}}
                />

                {/* תצוגת 3 המהירים שענו נכון + אישור מהיר לשאלה פתוחה */}
                {session.status === 'review' && (
                  <div className="flex flex-col gap-4 pt-3 border-t border-slate-200">
                    {currentItem.question.type === 'open_ended' && (
                      <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-slate-900">
                        <div className="font-extrabold mb-2">בדיקת תשובות פתוחות (אישור ידני מהיר):</div>
                        <div className="flex flex-col gap-2">
                          {currentQuestionAnswers.map((a) => {
                            const pl = players.find((p) => p.id === a.player_id);
                            const txt = (a.answer_payload as { text?: string })?.text || '';
                            return (
                              <div key={a.id} className="flex items-center justify-between bg-white p-2.5 rounded-xl border">
                                <div>
                                  <b>{pl?.nickname}: </b>
                                  <span className="tashkeel-safe">{txt}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  {a.is_correct ? (
                                    <span className="text-emerald-700 font-bold text-sm">אושר ✓</span>
                                  ) : (
                                    <button
                                      onClick={() => handleManualApprove(a, true)}
                                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-sm font-bold"
                                    >
                                      אשר תשובה
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-slate-900">
                      <div className="font-extrabold text-amber-900 mb-2 flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-amber-500" />
                        <span>3 המהירים ביותר שענו נכון לשאלה זו:</span>
                      </div>
                      {fastestCorrectTop3.length === 0 ? (
                        <div className="text-sm text-slate-600">אף שחקן לא ענה נכון בשאלה זו.</div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {fastestCorrectTop3.map((entry, idx) => (
                            <div key={entry.player!.id} className="flex items-center gap-2.5 bg-white p-2.5 rounded-xl border shadow-sm">
                              <span className="w-7 h-7 rounded-full bg-amber-400 font-black flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <AnimalAvatar animalId={entry.player!.animal_id} size={36} />
                              <div>
                                <div className="font-bold">{entry.player!.nickname}</div>
                                <div className="text-xs text-slate-500">
                                  {(entry.answer.response_time_ms / 1000).toFixed(1)} שנ׳
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* כפתורי שליטה של המורה */}
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  {session.status === 'question' ? (
                    <>
                      <button
                        onClick={revealQuestionResults}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
                      >
                        הצג תשובה נכונה עכשיו
                      </button>
                      <button
                        onClick={goToNextQuestion}
                        className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 font-bold flex items-center gap-1"
                      >
                        <SkipForward className="w-4 h-4" /> דלג על שאלה
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={showTop3Leaderboard}
                        className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold flex items-center gap-1.5"
                      >
                        <Trophy className="w-4 h-4" /> לוח מובילים (מקומות 1-3)
                      </button>
                      <button
                        onClick={goToNextQuestion}
                        className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold"
                      >
                        {session.current_question_index + 1 >= playableItems.length ? 'סיים והצג פודיום' : 'שאלה הבאה ←'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* לוח מובילים ביניים 1-3 עם אנימציית עלייה/ירידה */}
            {session.status === 'leaderboard' && (
              <div className={`rounded-3xl border p-6 text-center flex flex-col gap-5 ${theme.cardBgClass}`}>
                <h2 className="text-3xl font-black flex items-center justify-center gap-2">
                  <Trophy className="w-8 h-8 text-amber-500" />
                  <span>שלושת המובילים במשחק</span>
                </h2>
                <div className="max-w-xl mx-auto w-full flex flex-col gap-3">
                  {overallTop3.map(({ player, rank, diff }) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between p-4 rounded-2xl bg-white text-slate-900 border-2 border-amber-300 shadow-md transition-all duration-500"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-full bg-amber-400 font-black text-xl flex items-center justify-center">
                          {rank}
                        </span>
                        <AnimalAvatar animalId={player.animal_id} size={52} />
                        <span className="font-extrabold text-xl">{player.nickname}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        {diff > 0 && (
                          <span className="text-emerald-600 font-bold text-sm flex items-center animate-bounce">
                            <ArrowUp className="w-4 h-4" /> עלה {diff}
                          </span>
                        )}
                        {diff < 0 && (
                          <span className="text-rose-500 font-bold text-sm flex items-center">
                            <ArrowDown className="w-4 h-4" /> ירד {Math.abs(diff)}
                          </span>
                        )}
                        <span className="font-black text-2xl text-indigo-700">{player.score}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-center gap-3">
                  <button
                    onClick={goToNextQuestion}
                    className="px-8 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-lg shadow-lg"
                  >
                    {session.current_question_index + 1 >= playableItems.length ? 'לפודיום הסיום 🏆' : 'לשאלה הבאה ←'}
                  </button>
                </div>
              </div>
            )}

            {/* פודיום סיום + קונפטי */}
            {session.status === 'finished' && (
              <div className={`rounded-3xl border p-8 text-center flex flex-col gap-6 ${theme.cardBgClass}`}>
                <h2 className="text-4xl font-black">🏆 פודיום המנצחים! 🏆</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end max-w-3xl mx-auto w-full pt-4">
                  {[1, 0, 2].map((pIdx) => {
                    const winner = overallTop3[pIdx];
                    if (!winner) return <div key={pIdx} />;
                    const heights = ['h-48 bg-amber-300', 'h-36 bg-slate-200', 'h-28 bg-orange-200'];
                    return (
                      <div key={winner.player.id} className="flex flex-col items-center gap-2">
                        <AnimalAvatar animalId={winner.player.animal_id} size={78} />
                        <div className="font-extrabold text-xl">{winner.player.nickname}</div>
                        <div className="font-bold text-indigo-700">{winner.player.score} נק׳</div>
                        <div className={`w-full rounded-t-2xl flex items-center justify-center font-black text-3xl text-slate-900 shadow-lg ${heights[pIdx]}`}>
                          #{winner.rank}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  onClick={resetGameFromLobby}
                  className="self-center px-8 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold shadow-lg"
                >
                  התחל משחק חדש עם אותן שאלות
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </ThemeBackground>
  );
};