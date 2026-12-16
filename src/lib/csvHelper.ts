import { Question, QuestionType, Stage, SubQuestion } from '../types';

const uid = () => Math.random().toString(36).slice(2, 10);

export function downloadCsvTemplate() {
  const headers = [
    'Stage',
    'Stage_Name',
    'Type',
    'Question',
    'Options',
    'Correct',
    'Feedback',
    'Hint',
    'Image_URL',
    'Points',
    'TimeLimit',
    'Passage_Text',
    'Extra',
  ];

  const rows = [
    ['1', 'פתיחה והיכרות', 'mc', 'מהי בירת ישראל?', 'תל אביב|ירושלים|חיפה|אילת', 'ירושלים', 'כל הכבוד! ירושלים היא בירת ישראל.', 'עיר הזהב', '', '100', '20', '', ''],
    ['1', 'פתיחה והיכרות', 'mc', 'סמן את כל המספרים הזוגיים:', '2|5|8|11|14', '2|8|14', 'מצוין! 2, 8 ו-14 הם זוגיים.', 'חפש מספרים המתחלקים ב-2', '', '150', '25', '', 'multi'],
    ['1', 'פתיחה והיכרות', 'fill_blank', 'השמש זורחת ב___ ושוקעת במערב.', '', 'מזרח|המזרח', 'נכון מאוד!', 'הפוך ממערב', '', '100', '20', '', ''],
    ['2', 'חקירה מעמיקה', 'true_false', 'האם כדור הארץ סובב סביב השמש?', '', 'TRUE', 'נכון! כדור הארץ מקיף את השמש.', '', '', '100', '15', '', ''],
    ['2', 'חקירה מעמיקה', 'open_ended', 'הסבר במילים שלך מדוע חשוב לחסוך במים:', '', 'שמירה על משאב טבע|מים נקיים לעתיד', 'תודה על התשובה!', 'חשוב על הטבע והעתיד', '', '150', '30', '', ''],
    ['2', 'חקירה מעמיקה', 'passage', 'מה צבע הדגל המתואר בקטע?', 'אדום|כחול ולבן|ירוק', 'כחול ולבן', 'קריאה מדויקת!', '', '', '100', '25', 'הדגל התנוסס בגאווה בראש התורן בצבעי כחול ולבן, והילדים הריעו בחצר.', 'p1|mc'],
    ['2', 'חקירה מעמיקה', 'passage', 'האם הילדים הריעו בחצר?', '', 'TRUE', 'יפה מאוד!', '', '', '100', '20', 'הדגל התנוסס בגאווה בראש התורן בצבעי כחול ולבן, והילדים הריעו בחצר.', 'p1|true_false'],
    ['3', 'אתגרים מתקדמים', 'match', 'התאם בין מדינה לבירה', 'ישראל:ירושלים|צרפת:פריז|יפן:טוקיו', '', 'התאמה מושלמת!', '', '', '150', '30', '', ''],
    ['3', 'אתגרים מתקדמים', 'reorder', 'סדר את הימים מהראשון לאחרון', 'ראשון|שני|שלישי|רביעי', '', 'סדר מצוין!', '', '', '120', '25', '', ''],
    ['3', 'אתגרים מתקדמים', 'drag_drop', 'השלם את המשפט ממחסן המילים', 'הכלב רץ במהירות אל הפארק הירוק', 'במהירות|הפארק', 'דיוק מרשים!', '', '', '150', '25', '', ''],
    ['3', 'אתגרים מתקדמים', 'categorize', 'מיין את הפריטים לקבוצה המתאימה', 'פירות:תפוח,בננה|ירקות:מלפפון,גזר', '', 'מיון נהדר!', '', '', '150', '30', '', ''],
  ];

  const escapeCell = (cell: string) => `"${(cell ?? '').replace(/"/g, '""')}"`;
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'game_questions_template.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && next === '\n') i++;
        currentRow.push(currentCell.trim());
        if (currentRow.some((c) => c !== '')) rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
  }
  currentRow.push(currentCell.trim());
  if (currentRow.some((c) => c !== '')) rows.push(currentRow);
  return rows;
}

export function importQuestionsFromCsv(csvText: string): { stages: Stage[]; questions: Question[] } {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) throw new Error('קובץ ה-CSV ריק או לא מכיל שורות שאלות.');

  const headers = rows[0].map((h) => h.toLowerCase());
  const col = (row: string[], name: string) => {
    const idx = headers.indexOf(name.toLowerCase());
    return idx >= 0 ? (row[idx] ?? '').trim() : '';
  };

  const stageMap = new Map<number, Stage>();
  const questions: Question[] = [];
  const passageMap = new Map<string, Question>();

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const stageNum = Math.max(1, parseInt(col(row, 'Stage') || '1', 10) || 1);
    const stageName = col(row, 'Stage_Name') || `שלב ${stageNum}`;
    if (!stageMap.has(stageNum)) {
      stageMap.set(stageNum, { id: `stage_${stageNum}_${uid()}`, number: stageNum, name: stageName });
    }
    const stage = stageMap.get(stageNum)!;

    const rawType = (col(row, 'Type') || 'mc').toLowerCase() as QuestionType;
    const questionText = col(row, 'Question');
    const optionsRaw = col(row, 'Options');
    const correctRaw = col(row, 'Correct');
    const feedback = col(row, 'Feedback');
    const hint = col(row, 'Hint');
    const imageUrl = col(row, 'Image_URL');
    const points = parseInt(col(row, 'Points') || '100', 10) || 100;
    const timeLimit = parseInt(col(row, 'TimeLimit') || '20', 10) || 20;
    const passageText = col(row, 'Passage_Text');
    const extra = col(row, 'Extra');

    if (rawType === 'passage') {
      const [groupKeyRaw, subTypeRaw] = extra.split('|');
      const groupKey = `${stageNum}__${groupKeyRaw || passageText.slice(0, 30)}`;
      const subType = (['mc', 'fill_blank', 'true_false', 'open_ended'].includes(subTypeRaw)
        ? subTypeRaw
        : 'mc') as SubQuestion['type'];

      if (!passageMap.has(groupKey)) {
        const parentQ: Question = {
          id: uid(),
          stageId: stage.id,
          type: 'passage',
          questionText: 'קטע קריאה והבנה',
          passageText,
          imageUrl: imageUrl || undefined,
          points,
          timeLimit,
          subQuestions: [],
        };
        passageMap.set(groupKey, parentQ);
        questions.push(parentQ);
      }

      const parent = passageMap.get(groupKey)!;
      const correctSet = new Set(correctRaw.split('|').map((s) => s.trim()).filter(Boolean));
      const subQ: SubQuestion = {
        id: uid(),
        type: subType,
        questionText,
        imageUrl: imageUrl || undefined,
        options: optionsRaw
          ? optionsRaw.split('|').map((txt) => ({
              id: uid(),
              text: txt.trim(),
              isCorrect: correctSet.has(txt.trim()),
            }))
          : [],
        multiSelect: correctSet.size > 1,
        blankAnswers: correctRaw.split('|').map((s) => s.trim()).filter(Boolean),
        trueFalseAnswer: correctRaw.toUpperCase() === 'TRUE' || correctRaw === 'אמת' || correctRaw === 'נכון',
        openAcceptedAnswers: correctRaw.split('|').map((s) => s.trim()).filter(Boolean),
        feedback,
        hint,
        points,
        timeLimit,
      };
      parent.subQuestions!.push(subQ);
      continue;
    }

    const base: Question = {
      id: uid(),
      stageId: stage.id,
      type: rawType,
      questionText,
      imageUrl: imageUrl || undefined,
      points,
      timeLimit,
      feedback,
      hint,
    };

    if (rawType === 'mc' || rawType === 'video') {
      if (rawType === 'video') {
        const parts = extra.split('|');
        const urlPart = parts.find((p) => p.trim().startsWith('http'));
        base.videoUrl = (urlPart || imageUrl || '').trim() || undefined;
      }
      const correctSet = new Set(correctRaw.split('|').map((s) => s.trim()).filter(Boolean));
      base.options = optionsRaw
        .split('|')
        .filter((s) => s.trim())
        .slice(0, 5)
        .map((txt) => ({
          id: uid(),
          text: txt.trim(),
          isCorrect: correctSet.has(txt.trim()),
        }));
      base.multiSelect = extra.toLowerCase().includes('multi') || correctSet.size > 1;
    } else if (rawType === 'fill_blank') {
      base.blankAnswers = correctRaw.split('|').map((s) => s.trim()).filter(Boolean);
    } else if (rawType === 'true_false') {
      base.trueFalseAnswer = correctRaw.toUpperCase() === 'TRUE' || correctRaw === 'אמת' || correctRaw === 'נכון';
    } else if (rawType === 'open_ended') {
      base.openAcceptedAnswers = correctRaw.split('|').map((s) => s.trim()).filter(Boolean);
    } else if (rawType === 'match') {
      base.matchPairs = optionsRaw
        .split('|')
        .map((pair) => {
          const [l, rVal] = pair.split(':');
          return { id: uid(), left: (l || '').trim(), right: (rVal || '').trim() };
        })
        .filter((p) => p.left && p.right);
    } else if (rawType === 'reorder') {
      base.reorderItems = optionsRaw.split('|').map((s) => s.trim()).filter(Boolean);
    } else if (rawType === 'drag_drop') {
      base.dragDropText = optionsRaw || questionText;
      const words = base.dragDropText.split(/\s+/);
      const targets = correctRaw.split('|').map((s) => s.trim()).filter(Boolean);
      const indices: number[] = [];
      words.forEach((w, idx) => {
        const cleanW = w.replace(/[.,!?;:״"]/g, '');
        if (targets.includes(w) || targets.includes(cleanW)) indices.push(idx);
      });
      base.dragDropWordIndices = indices;
    } else if (rawType === 'categorize') {
      base.categories = optionsRaw
        .split('|')
        .map((catStr) => {
          const [catName, itemsStr] = catStr.split(':');
          return {
            id: uid(),
            name: (catName || '').trim(),
            items: (itemsStr || '').split(',').map((s) => s.trim()).filter(Boolean),
          };
        })
        .filter((c) => c.name && c.items.length > 0);
    }

    questions.push(base);
  }

  const stages = Array.from(stageMap.values()).sort((a, b) => a.number - b.number);
  return { stages, questions };
}