
import { useEffect, useState } from 'react';
import ProfileModal from '../components/ProfileModal';

import { useNavigate } from 'react-router-dom';
import axios from 'axios';

type Score = {
  technicalAccuracyScore?: number;
  communicationScore?: number;
  problemSolvingScore?: number;
  relevanceScore?: number;
  confidenceScore?: number;
  overallScore?: number;
  feedback?: string[];
  strengths?: string[];
  improvements?: string[];
  summary?: string;
  detailedFeedback?: string;
  improvedAnswer?: string;
};

type Question = {
  question: string;
  answer?: string;
  score?: Score | null;
  answeredAt?: string | null;
};

type Session = {
  _id?: string;
  id?: string;
  name?: string;
  role: string;
  difficulty: string;
  type: string;
  question?: string;
  answer?: string;
  score?: Score | null;
  questions?: Question[];
  questionCount?: number;
  currentQuestionIndex?: number;
  status?: 'in-progress' | 'completed';
  overallScore?: number | null;
  completedAt?: string | null;
  createdAt?: string;
};

const API = '/api/interview';

export default function DashboardPage() {
  const navigate = useNavigate();

  const [user, setUser] = useState<{ name: string; email: string } | null>(null);

  // Interview configuration
  const [role, setRole] = useState('Software Engineer');
  const [difficulty, setDifficulty] = useState('medium');
  const [type, setType] = useState('technical');
  const [questionCount, setQuestionCount] = useState(5);

  // Interview state
  const [answer, setAnswer] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [history, setHistory] = useState<Session[]>([]);
  const [latestEvaluation, setLatestEvaluation] = useState<Score | null>(null);
  const [selectedQuestionIndex, setSelectedQuestionIndex] = useState(0);

  // UI state
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showProfile, setShowProfile] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(
  localStorage.getItem('profile_photo') || ''
);


  const token = localStorage.getItem('token');

  function getSessionId(item: Session) {
    return item._id || item.id;
  }


  const authHeaders = {
  Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
};


  const interviewsDone = history.filter(
  (item) => item.score && typeof item.score.overallScore === 'number'
).length;

const averageScore = interviewsDone > 0
  ? Math.round(
      history
        .filter(
          (item) => item.score && typeof item.score.overallScore === 'number'
        )
        .reduce((total, item) => total + (item.score?.overallScore || 0), 0) /
      interviewsDone
    )
  : 0;

function updateProfile(updatedUser: {
  name: string;
  email: string;
  phone?: string;
  role?: string;
  bio?: string;
  createdAt?: string;
}) {
  setUser(updatedUser);
  setProfilePhoto(localStorage.getItem('profile_photo') || '');
}



  function getHeaders() {
    return {
      Authorization: `Bearer ${localStorage.getItem('token') || ''}`
    };
  }

  function getQuestions(item: Session | null) {
    if (!item) return [];
    return Array.isArray(item.questions) ? item.questions : [];
  }

  const questions = getQuestions(session);
  const currentQuestionIndex = session?.currentQuestionIndex ?? 0;
  const isCompleted = session?.status === 'completed';
  const totalQuestions = session?.questionCount || questions.length || questionCount;

  const selectedQuestion = questions[selectedQuestionIndex];

  const displayedQuestion =
    selectedQuestion?.question ||
    session?.question ||
    '';

  const isAnsweringCurrentQuestion =
    !!session &&
    !isCompleted &&
    selectedQuestionIndex === currentQuestionIndex &&
    !!displayedQuestion;

  const canDownloadReport =
    !!session &&
    (session.status === 'completed' || (!!session.score && !questions.length));

  // Load user and previous interview sessions
  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    const savedToken = localStorage.getItem('token');

    if (!savedUser || !savedToken) {
      navigate('/login');
      return;
    }

    try {
      setUser(JSON.parse(savedUser));
    } catch {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      navigate('/login');
      return;
    }

    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);


  useEffect(() => {
  async function loadHistory() {
    try {
      const response = await axios.get('/api/interview/sessions', {
        headers: authHeaders,
      });

      setHistory(response.data.sessions || []);
    } catch (error) {
      console.error('Could not load interview history:', error);
    }
  }

  if (token) {
    loadHistory();
  }
}, [token]);



  async function loadHistory() {
    setHistoryLoading(true);

    try {
      const response = await axios.get(`${API}/sessions`, {
        headers: getHeaders()
      });

      const sessions = response.data.sessions || [];
      setHistory(sessions);
    } catch (err) {
      console.error('LOAD HISTORY ERROR:', err);

      if (axios.isAxiosError(err) && err.response?.status === 401) {
        logout();
      }
    } finally {
      setHistoryLoading(false);
    }
  }

  // Start a new multi-question interview
  async function startInterview() {
    if (!role.trim()) {
      setError('Please enter a job role.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    setLatestEvaluation(null);
    setSelectedQuestionIndex(0);
    setAnswer('');
    setSession(null);

    try {
      const response = await axios.post(
        `${API}/start`,
        {
          name: user?.name || 'Candidate',
          role: role.trim(),
          difficulty,
          type,
          questionCount
        },
        { headers: getHeaders() }
      );

      const newSession: Session = response.data.session;

      setSession(newSession);
      setSelectedQuestionIndex(0);
      setAnswer('');

      setHistory((current) => [
        newSession,
        ...current.filter(
          (item) => getSessionId(item) !== getSessionId(newSession)
        )
      ]);

      setSuccess(
        `${questionCount} interview questions are ready. Good luck!`
      );
    } catch (err) {
      console.error('START INTERVIEW ERROR:', err);

      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.error || 'Could not start the interview.'
          : 'Something went wrong while starting the interview.'
      );
    } finally {
      setLoading(false);
    }
  }

  // Submit one answer and automatically move to the next question
  async function submitAnswer() {
    const sessionId = session ? getSessionId(session) : undefined;

    if (!sessionId) {
      setError('Interview session ID is missing. Please start a new interview.');
      return;
    }

    if (!answer.trim()) {
      setError('Please enter your answer before submitting.');
      return;
    }

    if (!isAnsweringCurrentQuestion) {
      setError('Select the current unanswered question to continue.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await axios.post(
        `${API}/answer`,
        {
          sessionId,
          answer: answer.trim(),
          type
        },
        { headers: getHeaders() }
      );

      const updatedSession: Session = response.data.session;
      const evaluation: Score | null = response.data.score || null;
      const completed: boolean = response.data.completed;

      setSession(updatedSession);
      setLatestEvaluation(evaluation);
      setAnswer('');

      const nextIndex =
        response.data.currentQuestionIndex ??
        updatedSession.currentQuestionIndex ??
        0;

      if (completed) {
        setSelectedQuestionIndex(
          Math.max(0, (updatedSession.questions?.length || 1) - 1)
        );

        setSuccess(
          `Congratulations! You completed all ${response.data.totalQuestions || totalQuestions} questions. Your final score is ${response.data.finalScore?.overallScore ?? updatedSession.overallScore ?? 'ready'}.`
        );
      } else {
        setSelectedQuestionIndex(nextIndex);

        setSuccess(
          `Answer evaluated successfully! Moving to question ${nextIndex + 1}.`
        );
      }

      setHistory((current) => [
        updatedSession,
        ...current.filter(
          (item) => getSessionId(item) !== getSessionId(updatedSession)
        )
      ]);

      // Refresh history from the database
      loadHistory();
    } catch (err) {
      console.error('SUBMIT ANSWER ERROR:', err);

      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.error || 'Could not evaluate your answer.'
          : 'Something went wrong while evaluating your answer.'
      );
    } finally {
      setLoading(false);
    }
  }

  // Open a previous session and load its complete details
  async function viewSession(item: Session) {
    const sessionId = getSessionId(item);

    if (!sessionId) {
      setError('Session ID is missing.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    setLatestEvaluation(null);

    try {
      const response = await axios.get(`${API}/sessions/${sessionId}`, {
        headers: getHeaders()
      });

      const selectedSession: Session =
        response.data.session || response.data;

      setSession(selectedSession);
      setType(selectedSession.type || 'technical');

      const selectedQuestions = selectedSession.questions || [];
      const index =
        selectedSession.status === 'completed'
          ? Math.max(0, selectedQuestions.length - 1)
          : selectedSession.currentQuestionIndex || 0;

      setSelectedQuestionIndex(index);

      const question = selectedQuestions[index];
      setAnswer(
        selectedSession.status === 'completed'
          ? question?.answer || ''
          : ''
      );

      if (question?.score) {
        setLatestEvaluation(question.score);
      } else {
        setLatestEvaluation(selectedSession.score || null);
      }

      setSuccess(
        selectedSession.status === 'completed'
          ? 'Previous completed interview loaded.'
          : 'Your interview has been restored. Continue answering!'
      );
    } catch (err) {
      console.error('VIEW SESSION ERROR:', err);

      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.error || 'Could not load this session.'
          : 'Something went wrong while loading the session.'
      );
    } finally {
      setLoading(false);
    }
  }

  // Download the complete interview PDF
  async function downloadReport() {
    const sessionId = session ? getSessionId(session) : undefined;

    if (!sessionId || !canDownloadReport) {
      setError('Complete the interview before downloading the final report.');
      return;
    }

    setDownloading(true);
    setError('');
    setSuccess('');

    try {
      const response = await axios.get(
        `${API}/report/download/${sessionId}`,
        {
          headers: getHeaders(),
          responseType: 'blob'
        }
      );

      const blob = new Blob([response.data], {
        type: 'application/pdf'
      });

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = downloadUrl;
      link.download = `interview-report-${sessionId}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(downloadUrl);

      setSuccess('Your complete interview report has been downloaded!');
    } catch (err) {
      console.error('DOWNLOAD REPORT ERROR:', err);
      setError('Unable to download the report. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  function logout() {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    navigate('/login');
  }

  if (!user) {
    return null;
  }

  const finalScore =
    session?.score?.overallScore ??
    session?.overallScore ??
    null;

  const evaluationToShow =
    latestEvaluation ||
    selectedQuestion?.score ||
    session?.score ||
    null;

  return (
    <div className="min-h-screen bg-[#F4F6FC] text-slate-800">
      {/* Top navigation */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-xl text-white shadow-lg shadow-violet-200">
              ✦
            </div>

            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Interview<span className="text-violet-600">AI</span>
              </h1>
              <p className="text-xs text-slate-500">
                Your personal career coach
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
  <div className="hidden text-right sm:block">
    <p className="text-sm font-semibold">{user.name}</p>
    <p className="text-xs text-slate-500">{user.email}</p>
  </div>

  <button
    onClick={() => setShowProfile(true)}
    className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-lg font-bold text-violet-700 transition hover:ring-2 hover:ring-violet-400"
    title="My Profile"
  >
    {profilePhoto ? (
      <img
        src={profilePhoto}
        alt="Profile"
        className="h-full w-full object-cover"
      />
    ) : (
      user.name?.charAt(0).toUpperCase() || 'U'
    )}
  </button>

  <button
    onClick={logout}
    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium transition hover:bg-slate-100"
  >
    Logout
  </button>
</div>


        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-7 px-5 py-8 lg:px-8">
        {/* Welcome banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#25165C] via-[#4930A5] to-[#2866C8] p-7 text-white shadow-xl shadow-indigo-200 md:p-10">
          <div className="absolute -right-10 -top-20 h-64 w-64 rounded-full border-[35px] border-white/10" />
          <div className="absolute -bottom-28 right-48 h-64 w-64 rounded-full bg-blue-400/20 blur-3xl" />

          <div className="relative z-10 max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              AI INTERVIEW WORKSPACE
            </div>

            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Welcome back, {user.name.split(' ')[0]}!
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-7 text-indigo-100 md:text-base">
              Every interview is an opportunity to improve. Practice your
              skills, get intelligent feedback, and become interview-ready.
            </p>
          </div>
        </section>

        {/* Notifications */}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {/* Main dashboard */}
        <div className="grid items-start gap-7 lg:grid-cols-[1.5fr_0.85fr]">
          {/* Interview workspace */}
          <section className="space-y-6">
            {/* Interview configuration */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-violet-600">
                    Practice session
                  </p>

                  <h3 className="mt-2 text-2xl font-bold text-slate-900">
                    Configure your interview
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Customize your role, interview type, difficulty, and number
                    of questions.
                  </p>
                </div>

                <div className="hidden h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-2xl sm:flex">
                  🎯
                </div>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Job role
                  <input
                    type="text"
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                    placeholder="e.g. Java Developer"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  />
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Difficulty
                  <select
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value)}
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Interview type
                  <select
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    value={type}
                    onChange={(event) => setType(event.target.value)}
                  >
                    <option value="technical">Technical</option>
                    <option value="behavioral">Behavioral</option>
                    <option value="hr">HR</option>
                    <option value="coding">Coding</option>
                    <option value="system-design">System Design</option>
                    <option value="managerial">Managerial</option>
                    <option value="situational">Situational</option>
                    <option value="mixed">Mixed</option>
                  </select>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Number of questions
                  <select
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    value={questionCount}
                    onChange={(event) =>
                      setQuestionCount(Number(event.target.value))
                    }
                  >
                    <option value={5}>5 Questions</option>
                    <option value={10}>10 Questions</option>
                    <option value={15}>15 Questions</option>
                    <option value={20}>20 Questions</option>
                  </select>
                </label>
              </div>

              <button
                onClick={startInterview}
                disabled={loading || downloading}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-3.5 font-semibold text-white shadow-lg shadow-violet-200 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {loading ? 'Preparing interview...' : '✦ Start interview'}
              </button>
            </div>

            {/* Question and answer workspace */}
            {session && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-violet-600">
                      Your interview
                    </p>

                    <h3 className="mt-2 text-xl font-bold text-slate-900">
                      {isCompleted ? 'Interview completed' : "Let's test your skills"}
                    </h3>
                  </div>

                  <span className="rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold capitalize text-violet-700">
                    {session.difficulty}
                  </span>
                </div>

                {/* Progress */}
                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Interview progress</span>
                    <span>
                      {isCompleted
                        ? totalQuestions
                        : Math.min(currentQuestionIndex + 1, totalQuestions)}{' '}
                      / {totalQuestions}
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all"
                      style={{
                        width: `${
                          totalQuestions > 0
                            ? ((isCompleted
                                ? totalQuestions
                                : currentQuestionIndex) /
                                totalQuestions) *
                              100
                            : 0
                        }%`
                      }}
                    />
                  </div>
                </div>

                {/* Question navigation */}
                {questions.length > 1 && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {questions.map((question, index) => {
                      const answered = !!question.answer?.trim();

                      return (
                        <button
                          key={index}
                          onClick={() => {
                            setSelectedQuestionIndex(index);
                            setAnswer(question.answer || '');
                            setLatestEvaluation(question.score || null);
                            setError('');
                            setSuccess('');
                          }}
                          className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold transition ${
                            selectedQuestionIndex === index
                              ? 'bg-violet-600 text-white'
                              : answered
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-600 hover:bg-violet-100'
                          }`}
                          title={`Question ${index + 1}`}
                        >
                          {index + 1}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mt-5 rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-blue-50 p-5">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-violet-600">
                    Question {selectedQuestionIndex + 1}
                  </p>

                  <p className="text-base leading-8 text-slate-800">
                    {displayedQuestion || 'No question is available.'}
                  </p>
                </div>

                <label className="mt-6 block text-sm font-semibold text-slate-800">
                  {isCompleted ? 'Your submitted answer' : 'Your answer'}

                  <textarea
                    className="mt-2 min-h-40 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-7 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:opacity-70"
                    placeholder="Explain your approach, write your answer, and show your understanding..."
                    value={answer}
                    disabled={!isAnsweringCurrentQuestion || loading}
                    onChange={(event) => setAnswer(event.target.value)}
                  />
                </label>

                <div className="mt-4 flex flex-wrap gap-3">
                  {isAnsweringCurrentQuestion && (
                    <button
                      onClick={submitAnswer}
                      disabled={loading || downloading || !answer.trim()}
                      className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {loading ? 'Evaluating answer...' : 'Submit answer →'}
                    </button>
                  )}

                  {canDownloadReport && (
                    <button
                      onClick={downloadReport}
                      disabled={downloading || loading}
                      className="rounded-xl border border-violet-200 bg-violet-50 px-5 py-3 text-sm font-semibold text-violet-700 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {downloading ? 'Downloading...' : '↓ Download PDF report'}
                    </button>
                  )}
                </div>

                {!isCompleted && (
                  <p className="mt-3 text-xs text-slate-400">
                    Your answer will be evaluated by AI. The next question will
                    appear automatically after evaluation.
                  </p>
                )}

                {isCompleted && (
                  <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                    <p className="font-bold text-emerald-800">
                      ✓ Interview successfully completed!
                    </p>
                    <p className="mt-1 text-sm leading-6 text-emerald-700">
                      You have answered all questions. Your final evaluation
                      and complete PDF report are ready.
                    </p>
                    {typeof finalScore === 'number' && (
                      <p className="mt-3 text-2xl font-bold text-emerald-800">
                        {finalScore}/100
                        <span className="ml-2 text-xs font-medium">
                          Final score
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Latest evaluation */}
            {evaluationToShow && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-7">
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
                  AI evaluation
                </p>

                <h3 className="mt-2 text-xl font-bold text-slate-900">
                  Your performance insights
                </h3>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {[
                    ['Technical accuracy', evaluationToShow.technicalAccuracyScore],
                    ['Communication', evaluationToShow.communicationScore],
                    ['Problem solving', evaluationToShow.problemSolvingScore],
                    ['Confidence', evaluationToShow.confidenceScore],
                    ['Relevance', evaluationToShow.relevanceScore]
                  ].map(([label, value]) => (
                    <div
                      key={String(label)}
                      className="rounded-xl bg-slate-50 p-4"
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-600">
                          {label}
                        </span>
                        <span className="font-bold text-slate-900">
                          {typeof value === 'number' ? `${value}/100` : 'N/A'}
                        </span>
                      </div>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500"
                          style={{
                            width: `${
                              typeof value === 'number'
                                ? Math.min(100, Math.max(0, value))
                                : 0
                            }%`
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                  <p className="text-sm font-bold text-emerald-800">
                    {isCompleted ? 'Final interview summary' : 'Answer summary'}
                  </p>

                  <p className="mt-2 text-sm leading-7 text-emerald-900">
                    {evaluationToShow.summary ||
                      evaluationToShow.detailedFeedback ||
                      'Your evaluation is ready.'}
                  </p>

                  {typeof evaluationToShow.overallScore === 'number' && (
                    <p className="mt-3 text-2xl font-bold text-emerald-800">
                      {evaluationToShow.overallScore}/100
                      <span className="ml-2 text-xs font-medium">
                        {isCompleted ? 'Final score' : 'Answer score'}
                      </span>
                    </p>
                  )}
                </div>

                {evaluationToShow.strengths &&
                  evaluationToShow.strengths.length > 0 && (
                    <div className="mt-5">
                      <h4 className="font-semibold text-slate-900">
                        ✦ Your strengths
                      </h4>

                      <ul className="mt-3 space-y-2">
                        {evaluationToShow.strengths.map((item, index) => (
                          <li
                            key={index}
                            className="flex gap-2 text-sm leading-6 text-slate-600"
                          >
                            <span className="text-emerald-600">✓</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {evaluationToShow.improvements &&
                  evaluationToShow.improvements.length > 0 && (
                    <div className="mt-5">
                      <h4 className="font-semibold text-slate-900">
                        ↗ Areas to improve
                      </h4>

                      <ul className="mt-3 space-y-2">
                        {evaluationToShow.improvements.map((item, index) => (
                          <li
                            key={index}
                            className="flex gap-2 text-sm leading-6 text-slate-600"
                          >
                            <span className="text-amber-500">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {evaluationToShow.improvedAnswer && (
                  <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
                    <h4 className="font-semibold text-blue-900">
                      Suggested improved answer
                    </h4>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-blue-800">
                      {evaluationToShow.improvedAnswer}
                    </p>
                  </div>
                )}

                {evaluationToShow.feedback &&
                  evaluationToShow.feedback.length > 0 && (
                    <div className="mt-5">
                      <h4 className="font-semibold text-slate-900">
                        Additional feedback
                      </h4>
                      <ul className="mt-3 space-y-2">
                        {evaluationToShow.feedback.map((item, index) => (
                          <li
                            key={index}
                            className="text-sm leading-6 text-slate-600"
                          >
                            • {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            )}
          </section>

          {/* Right sidebar */}
          <aside className="space-y-6">
            {/* AI Coach */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">AI Coach</h3>

                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  ● Ready
                </span>
              </div>

              <div className="mt-5 flex h-32 items-center justify-center rounded-2xl bg-gradient-to-br from-[#25165C] to-[#356BD1] text-5xl text-white">
                ✧
              </div>

              <p className="mt-4 text-sm leading-6 text-slate-500">
                Your AI coach analyzes every answer and provides actionable
                feedback to help you improve your interview performance.
              </p>

              {evaluationToShow ? (
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
                    <span className="text-sm text-slate-600">
                      Communication
                    </span>
                    <strong>
                      {evaluationToShow.communicationScore ?? 'N/A'}
                      {typeof evaluationToShow.communicationScore === 'number'
                        ? '/100'
                        : ''}
                    </strong>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
                    <span className="text-sm text-slate-600">Confidence</span>
                    <strong>
                      {evaluationToShow.confidenceScore ?? 'N/A'}
                      {typeof evaluationToShow.confidenceScore === 'number'
                        ? '/100'
                        : ''}
                    </strong>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
                    <span className="text-sm text-slate-600">Relevance</span>
                    <strong>
                      {evaluationToShow.relevanceScore ?? 'N/A'}
                      {typeof evaluationToShow.relevanceScore === 'number'
                        ? '/100'
                        : ''}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="mt-5 rounded-xl bg-violet-50 p-4 text-sm leading-6 text-violet-800">
                  Your feedback will appear here after you submit an interview
                  answer.
                </div>
              )}
            </div>

            {/* Session history */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">
                  Recent sessions
                </h3>

                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {history.length} sessions
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {historyLoading ? (
                  <p className="py-5 text-center text-sm text-slate-400">
                    Loading your sessions...
                  </p>
                ) : history.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center">
                    <div className="text-3xl">📋</div>

                    <p className="mt-2 text-sm font-medium text-slate-700">
                      No sessions yet
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Start your first interview to see it here.
                    </p>
                  </div>
                ) : (
                  history.map((item) => {
                    const id = getSessionId(item);
                    const completed = item.status === 'completed';

                    return (
                      <div
                        key={id}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-800">
                            {item.role}
                          </p>

                          <span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-medium capitalize text-blue-700">
                            {item.difficulty}
                          </span>
                        </div>

                        <p className="mt-1 text-xs capitalize text-slate-500">
                          {item.type} interview
                        </p>

                        <div className="mt-2 flex items-center justify-between">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${
                              completed
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {completed ? 'Completed' : 'In progress'}
                          </span>

                          {typeof item.overallScore === 'number' && (
                            <span className="text-sm font-semibold text-emerald-700">
                              Score: {item.overallScore}/100
                            </span>
                          )}
                        </div>

                        <p className="mt-2 text-xs text-slate-500">
                          {item.questions?.length || item.questionCount || 1}{' '}
                          questions
                        </p>

                        <button
                          onClick={() => viewSession(item)}
                          disabled={loading}
                          className="mt-3 text-xs font-semibold text-violet-700 hover:text-violet-900 disabled:opacity-50"
                        >
                          View session →
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>
        </div>

        <footer className="pb-4 pt-2 text-center text-xs text-slate-400">
          InterviewAI · Practice with purpose. Prepare with confidence.
        </footer>
      </main>
      <ProfileModal
  isOpen={showProfile}
  onClose={() => setShowProfile(false)}
  user={user}
  onSave={updateProfile}
  interviewsDone={interviewsDone}
  averageScore={averageScore}
/>
    </div>
  );
}
