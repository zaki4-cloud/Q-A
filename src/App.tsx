import React, { useEffect, useState } from 'react';
import { GraduationCap, Gamepad2, Sparkles } from 'lucide-react';
import { ThemeBackground } from './components/ThemeBackground';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentPortal } from './components/StudentPortal';
import { audioEngine } from './lib/audioEngine';

type AppView = 'home' | 'teacher' | 'student';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [initialPin, setInitialPin] = useState<string>('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pinFromUrl = params.get('pin')?.trim() || '';
    if (pinFromUrl) {
      setInitialPin(pinFromUrl);
      setView('student');
      return;
    }

    const savedSession = localStorage.getItem('eduplay_active_session');
    if (savedSession) {
      setView('student');
    }
  }, []);

  const enterStudent = () => {
    audioEngine.unlock();
    setView('student');
  };

  const enterTeacher = () => {
    audioEngine.unlock();
    setView('teacher');
  };

  if (view === 'teacher') {
    return <TeacherDashboard onBackHome={() => setView('home')} />;
  }

  if (view === 'student') {
    return (
      <StudentPortal
        initialPin={initialPin}
        onBackHome={() => {
          setInitialPin('');
          setView('home');
        }}
      />
    );
  }

  return (
    <ThemeBackground themeId="classic" className="flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-white/60 p-6 sm:p-10 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-100 text-indigo-800 font-bold text-sm mb-4">
          <Sparkles className="w-4 h-4" />
          <span>פלטפורמת משחקים אינטראקטיבית בענן</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 mb-3">
          זירת המשחק החינוכית
        </h1>
        <p className="text-slate-600 text-base sm:text-lg mb-8 max-w-xl mx-auto">
          משחקי כיתה חיים, משימות חקר אישיות, 9 סוגי אתגרים אינטראקטיביים ותמיכה מלאה בעברית ובערבית מנוקדת.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            onClick={enterStudent}
            className="group flex flex-col items-center justify-center gap-3 p-7 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.99] transition-all"
          >
            <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center group-hover:rotate-6 transition-transform">
              <Gamepad2 className="w-9 h-9" />
            </div>
            <div className="text-2xl font-extrabold">כניסת משתתפים</div>
            <div className="text-sm text-emerald-50">הזנת קוד בן 6 ספרות ובחירת דמות</div>
          </button>

          <button
            onClick={enterTeacher}
            className="group flex flex-col items-center justify-center gap-3 p-7 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.99] transition-all"
          >
            <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center group-hover:-rotate-6 transition-transform">
              <GraduationCap className="w-9 h-9" />
            </div>
            <div className="text-2xl font-extrabold">ממשק ניהול והוראה</div>
            <div className="text-sm text-indigo-100">בניית משחקים, שלבים, CSV וניהול כיתה חי</div>
          </button>
        </div>
      </div>
    </ThemeBackground>
  );
}