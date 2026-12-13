
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';

import {
  buildInterviewQuestions,
  evaluateAnswer,
  calculateFinalScore,
  generatePdfReport
} from './interviewService.js';

import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import { authMiddleware } from './middleware/authMiddleware.js';
import Interview from './models/Interview.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// ===============================
// MIDDLEWARE
// ===============================

app.use(helmet());

app.use(cors({
  origin: true,
  credentials: true
}));

app.use(express.json({ limit: '1mb' }));

app.use(morgan('dev'));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false
  })
);

// ===============================
// PUBLIC ROUTES
// ===============================

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    message: 'AI Interview Coach API is running'
  });
});

app.use('/api/auth', authRoutes);

// ===============================
// PROTECTED INTERVIEW ROUTES
// ===============================

app.use('/api/interview', authMiddleware);

// ===============================
// START INTERVIEW
// ===============================

app.post('/api/interview/start', async (req, res) => {
  try {
    const {
      role,
      difficulty = 'medium',
      type = 'technical',
      questionCount = 5
    } = req.body;

    // Validate role
    if (
      typeof role !== 'string' ||
      !role.trim() ||
      role.trim().length > 100
    ) {
      return res.status(400).json({
        error: 'Please provide a valid role (maximum 100 characters).'
      });
    }

    // Validate difficulty
    if (!['easy', 'medium', 'hard'].includes(difficulty)) {
      return res.status(400).json({
        error: 'Difficulty must be easy, medium, or hard.'
      });
    }

    // Validate interview type
    if (
      typeof type !== 'string' ||
      !type.trim() ||
      type.trim().length > 50
    ) {
      return res.status(400).json({
        error: 'Please provide a valid interview type.'
      });
    }

    // Validate requested number of questions
    const count = Number(questionCount);

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 20
    ) {
      return res.status(400).json({
        error: 'Question count must be between 1 and 20.'
      });
    }

    // Generate all questions using Groq
    const generatedQuestions = await buildInterviewQuestions({
      role: role.trim(),
      difficulty,
      type: type.trim(),
      count
    });

    // Save the complete question list in MongoDB
    const session = await Interview.create({
      userId: req.user.userId,
      role: role.trim(),
      difficulty,
      type: type.trim(),

      questions: generatedQuestions.map((question) => ({
        question,
        answer: '',
        score: null
      })),

      questionCount: count,
      currentQuestionIndex: 0,
      status: 'in-progress',

      // Keep legacy fields compatible
      question: generatedQuestions[0],
      answer: '',
      score: null
    });

    return res.status(201).json({
      ok: true,
      message: `${count} interview questions generated successfully.`,

      session,

      currentQuestion: session.questions[0],
      currentQuestionIndex: 0,
      totalQuestions: count,
      completed: false
    });

  } catch (error) {
    console.error('Interview start error:', error);

    return res.status(500).json({
      error: error.message || 'Could not start interview.'
    });
  }
});

// ===============================
// SUBMIT ANSWER AND GET NEXT QUESTION
// ===============================

app.post('/api/interview/answer', async (req, res) => {
  try {
    const { sessionId, answer } = req.body;

    if (
      !sessionId ||
      !/^[a-fA-F0-9]{24}$/.test(sessionId)
    ) {
      return res.status(400).json({
        error: 'A valid interview session ID is required.'
      });
    }

    if (
      typeof answer !== 'string' ||
      !answer.trim()
    ) {
      return res.status(400).json({
        error: 'Please enter your answer before submitting.'
      });
    }

    if (answer.trim().length > 15000) {
      return res.status(400).json({
        error: 'Your answer is too long. Please keep it under 15,000 characters.'
      });
    }

    // Find the session belonging to the logged-in user
    const session = await Interview.findOne({
      _id: sessionId,
      userId: req.user.userId
    });

    if (!session) {
      return res.status(404).json({
        error: 'Interview session not found.'
      });
    }

    // Prevent answers after completion
    if (session.status === 'completed') {
      return res.status(400).json({
        error: 'This interview has already been completed.',
        completed: true
      });
    }

    if (!session.questions || session.questions.length === 0) {
      return res.status(400).json({
        error: 'This is an older single-question session. Start a new interview to use the multiple-question workflow.'
      });
    }

    const currentIndex = session.currentQuestionIndex;

    // Ensure the current question exists
    if (
      currentIndex >= session.questions.length
    ) {
      return res.status(400).json({
        error: 'No unanswered questions are available.'
      });
    }

    const currentQuestion = session.questions[currentIndex];

    // Prevent duplicate submissions
    if (currentQuestion.answer || currentQuestion.score) {
      return res.status(409).json({
        error: 'This question has already been answered. Refresh the session to continue.'
      });
    }

    // Evaluate the current answer using Groq
    const evaluation = await evaluateAnswer({
      question: currentQuestion.question,
      answer: answer.trim(),
      role: session.role,
      difficulty: session.difficulty,
      type: session.type
    });

    // Save answer and evaluation for this question
    currentQuestion.answer = answer.trim();

    currentQuestion.score = {
      technicalAccuracyScore: evaluation.technicalAccuracyScore,
      communicationScore: evaluation.communicationScore,
      problemSolvingScore: evaluation.problemSolvingScore,
      relevanceScore: evaluation.relevanceScore,
      confidenceScore: evaluation.confidenceScore,
      overallScore: evaluation.overallScore,
      strengths: evaluation.strengths,
      improvements: evaluation.improvements,
      detailedFeedback: evaluation.detailedFeedback,
      improvedAnswer: evaluation.improvedAnswer,
      summary: evaluation.summary,
      feedback: evaluation.feedback || []
    };

    currentQuestion.answeredAt = new Date();

    // Keep the latest evaluation in legacy fields
    session.question = currentQuestion.question;
    session.answer = answer.trim();
    session.score = currentQuestion.score;

    // Move the index to the next question
    session.currentQuestionIndex = currentIndex + 1;

    const completed =
      session.currentQuestionIndex >= session.questions.length;

    let finalScore = null;
    let nextQuestion = null;

    if (completed) {
      // Calculate final average from all evaluated answers
      finalScore = calculateFinalScore(session.questions);

      session.score = finalScore;
      session.overallScore = finalScore.overallScore;
      session.status = 'completed';
      session.completedAt = new Date();
    } else {
      // Return the next question automatically
      nextQuestion = session.questions[
        session.currentQuestionIndex
      ];
    }

    // Save everything in MongoDB
    await session.save();

    return res.json({
      ok: true,

      message: completed
        ? 'Interview completed successfully!'
        : 'Answer evaluated successfully. Next question is ready.',

      score: evaluation,

      session,

      completed,

      currentQuestion: nextQuestion,

      currentQuestionIndex: session.currentQuestionIndex,

      totalQuestions: session.questions.length,

      finalScore
    });

  } catch (error) {
    console.error('Answer evaluation error:', error);

    return res.status(500).json({
      error: error.message || 'Could not evaluate answer.'
    });
  }
});

// ===============================
// GET USER INTERVIEW HISTORY
// ===============================

app.get('/api/interview/sessions', async (req, res) => {
  try {
    const sessions = await Interview.find({
      userId: req.user.userId
    })
      .sort({ createdAt: -1 })
      .select(
        'role difficulty type question answer score questions questionCount currentQuestionIndex status overallScore completedAt createdAt updatedAt'
      )
      .lean();

    return res.json({
      ok: true,
      count: sessions.length,
      sessions
    });

  } catch (error) {
    console.error('Fetch sessions error:', error);

    return res.status(500).json({
      error: 'Could not fetch interview history.'
    });
  }
});

// ===============================
// GET ONE INTERVIEW SESSION
// ===============================

app.get('/api/interview/sessions/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;

    if (!/^[a-fA-F0-9]{24}$/.test(sessionId)) {
      return res.status(400).json({
        error: 'Invalid interview session ID.'
      });
    }

    const session = await Interview.findOne({
      _id: sessionId,
      userId: req.user.userId
    }).lean();

    if (!session) {
      return res.status(404).json({
        error: 'Interview session not found.'
      });
    }

    return res.json({
      ok: true,
      session
    });

  } catch (error) {
    console.error('Fetch individual session error:', error);

    return res.status(500).json({
      error: 'Could not load this interview session.'
    });
  }
});

// ===============================
// HELPER: GENERATE REPORT
// ===============================

async function createSessionReport(session) {
  const isLegacySession =
    !session.questions || session.questions.length === 0;

  if (isLegacySession) {
    if (!session.score || !session.answer) {
      throw new Error('Complete the interview evaluation before generating a report.');
    }
  } else {
    if (
      session.status !== 'completed' ||
      session.questions.some(
        (item) => !item.answer || !item.score
      )
    ) {
      throw new Error('Please complete all interview questions before generating the final report.');
    }
  }

  const reportScore = isLegacySession
    ? session.score
    : calculateFinalScore(session.questions);

  return generatePdfReport({
    name: 'Candidate',
    role: session.role,
    difficulty: session.difficulty,
    type: session.type,

    question: session.question,
    answer: session.answer,

    questions: isLegacySession
      ? []
      : session.questions,

    score: reportScore,

    feedback: reportScore.feedback,
    strengths: reportScore.strengths,
    improvements: reportScore.improvements,
    detailedFeedback: reportScore.detailedFeedback,
    improvedAnswer: reportScore.improvedAnswer,
    summary: reportScore.summary
  });
}

// ===============================
// GENERATE PDF REPORT
// ===============================

app.post('/api/interview/report', async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (
      !sessionId ||
      !/^[a-fA-F0-9]{24}$/.test(sessionId)
    ) {
      return res.status(400).json({
        error: 'A valid interview session ID is required.'
      });
    }

    const session = await Interview.findOne({
      _id: sessionId,
      userId: req.user.userId
    });

    if (!session) {
      return res.status(404).json({
        error: 'Interview session not found.'
      });
    }

    const result = await createSessionReport(session);

    return res.json({
      ok: true,
      message: 'Complete interview report generated successfully.',
      reportPath: result.outputPath,
      fileName: result.fileName,
      overallScore: session.questions.length
        ? calculateFinalScore(session.questions).overallScore
        : session.score.overallScore
    });

  } catch (error) {
    console.error('Report generation error:', error);

    return res.status(400).json({
      error: error.message || 'Report generation failed.'
    });
  }
});

// ===============================
// DOWNLOAD PDF REPORT
// ===============================

app.get(
  '/api/interview/report/download/:sessionId',
  async (req, res) => {
    try {
      const { sessionId } = req.params;

      if (!/^[a-fA-F0-9]{24}$/.test(sessionId)) {
        return res.status(400).json({
          error: 'Invalid interview session ID.'
        });
      }

      const session = await Interview.findOne({
        _id: sessionId,
        userId: req.user.userId
      });

      if (!session) {
        return res.status(404).json({
          error: 'Interview session not found.'
        });
      }

      const result = await createSessionReport(session);

      return res.download(
        result.outputPath,
        result.fileName,
        (error) => {
          if (error) {
            console.error('PDF download error:', error);

            if (!res.headersSent) {
              res.status(500).json({
                error: 'Could not download the PDF report.'
              });
            }
          }
        }
      );

    } catch (error) {
      console.error('PDF download route error:', error);

      return res.status(400).json({
        error: error.message || 'PDF download failed.'
      });
    }
  }
);

// ===============================
// 404 HANDLER
// ===============================

app.use((req, res) => {
  res.status(404).json({
    error: 'API route not found.'
  });
});

// ===============================
// SERVER STARTUP
// ===============================

async function startServer() {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`Backend listening on http://localhost:${PORT}`);
    });

  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
}

startServer();
