export type ThemeId = 'middle_east' | 'cyber' | 'detective' | 'classic';
export type TextDirection = 'rtl' | 'ltr';
export type FontSizeLevel = 'sm' | 'md' | 'lg' | 'xl';

export type QuestionType =
  | 'mc'
  | 'fill_blank'
  | 'true_false'
  | 'open_ended'
  | 'passage'
  | 'match'
  | 'reorder'
  | 'drag_drop'
  | 'categorize'
  | 'video';

export interface Stage {
  id: string;
  number: number;
  name: string;
  imageUrl?: string;
}

export interface MCOption {
  id: string;
  text: string;
  imageUrl?: string;
  isCorrect: boolean;
}

export interface MatchPair {
  id: string;
  left: string;
  right: string;
}

export interface CategoryGroup {
  id: string;
  name: string;
  items: string[];
}

export interface SubQuestion {
  id: string;
  type: 'mc' | 'fill_blank' | 'true_false' | 'open_ended';
  questionText: string;
  imageUrl?: string;
  options: MCOption[];
  multiSelect?: boolean;
  blankAnswers?: string[];
  trueFalseAnswer?: boolean;
  openAcceptedAnswers?: string[];
  feedback?: string;
  hint?: string;
  points: number;
  timeLimit: number;
}

export interface Question {
  id: string;
  stageId: string;
  type: QuestionType;
  questionText: string;
  imageUrl?: string;
  videoUrl?: string;
  points: number;
  timeLimit: number;
  feedback?: string;
  hint?: string;

  options?: MCOption[];
  multiSelect?: boolean;
  blankAnswers?: string[];
  trueFalseAnswer?: boolean;
  openAcceptedAnswers?: string[];
  passageText?: string;
  subQuestions?: SubQuestion[];
  matchPairs?: MatchPair[];
  reorderItems?: string[];
  dragDropText?: string;
  dragDropWordIndices?: number[];
  categories?: CategoryGroup[];
}

export interface AudioUrls {
  middle_east?: string;
  cyber?: string;
  detective?: string;
  classic?: string;
  countdown?: string;
  showTotalQuestions?: boolean;
}

export interface GameRecord {
  id: string;
  pin_code: string;
  title: string;
  owner_code: string;
  theme: ThemeId;
  direction: TextDirection;
  font_size: FontSizeLevel;
  audio_urls: AudioUrls;
  stages: Stage[];
  questions: Question[];
  created_at?: string;
  updated_at?: string;
}

export interface TeacherPassword {
  id: string;
  code: string;
  label: string;
  is_admin: boolean;
  created_at: string;
}

export type SessionStatus = 'lobby' | 'countdown' | 'question' | 'review' | 'leaderboard' | 'finished';

export interface GameSession {
  id: string;
  game_id: string;
  pin_code: string;
  mode: 'live' | 'self';
  status: SessionStatus;
  current_question_index: number;
  question_started_at: string | null;
  selected_theme: ThemeId;
  created_at: string;
}

export interface PowerUps {
  fiftyFifty: number;
  shield: number;
  hint: number;
}

export interface SessionPlayer {
  id: string;
  session_id: string;
  client_token: string;
  nickname: string;
  animal_id: number;
  score: number;
  coins: number;
  streak: number;
  current_question_index: number;
  powerups: PowerUps;
  is_removed: boolean;
  joined_at: string;
}

export interface PlayerAnswer {
  id: string;
  session_id: string;
  player_id: string;
  question_id: string;
  question_index: number;
  answer_payload: unknown;
  is_correct: boolean;
  partial_ratio: number;
  points_awarded: number;
  response_time_ms: number;
  needs_manual_review: boolean;
  manually_approved: boolean | null;
  created_at: string;
}

export interface PlayableItem {
  id: string;
  stageId: string;
  stageNumber: number;
  stageName: string;
  stageImageUrl?: string;
  parentPassageText?: string;
  parentQuestionTitle?: string;
  question: Question;
}

export function flattenPlayableItems(game: GameRecord): PlayableItem[] {
  const stageMap = new Map<string, Stage>();
  game.stages.forEach((s) => stageMap.set(s.id, s));

  const items: PlayableItem[] = [];
  for (const q of game.questions) {
    const st = stageMap.get(q.stageId) || game.stages[0] || { id: 's1', number: 1, name: 'שלב 1' };
    if (q.type === 'passage' && q.subQuestions && q.subQuestions.length > 0) {
      q.subQuestions.forEach((sub, idx) => {
        const subAsQuestion: Question = {
          id: `${q.id}__sub_${sub.id}`,
          stageId: st.id,
          type: sub.type,
          questionText: sub.questionText,
          imageUrl: sub.imageUrl || q.imageUrl,
          points: sub.points || q.points || 100,
          timeLimit: sub.timeLimit || q.timeLimit || 20,
          feedback: sub.feedback || q.feedback,
          hint: sub.hint || q.hint,
          options: sub.options,
          multiSelect: sub.multiSelect,
          blankAnswers: sub.blankAnswers,
          trueFalseAnswer: sub.trueFalseAnswer,
          openAcceptedAnswers: sub.openAcceptedAnswers,
        };
        items.push({
          id: subAsQuestion.id,
          stageId: st.id,
          stageNumber: st.number,
          stageName: st.name,
          stageImageUrl: st.imageUrl,
          parentPassageText: q.passageText || '',
          parentQuestionTitle: q.questionText || `קטע קריאה (${idx + 1}/${q.subQuestions!.length})`,
          question: subAsQuestion,
        });
      });
    } else {
      items.push({
        id: q.id,
        stageId: st.id,
        stageNumber: st.number,
        stageName: st.name,
        stageImageUrl: st.imageUrl,
        question: q,
      });
    }
  }
  return items;
}
