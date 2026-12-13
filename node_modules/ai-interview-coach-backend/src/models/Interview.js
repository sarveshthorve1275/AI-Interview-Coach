
import mongoose from 'mongoose';

// Evaluation details for each interview question
const evaluationSchema = new mongoose.Schema(
  {
    technicalAccuracyScore: Number,
    communicationScore: Number,
    problemSolvingScore: Number,
    relevanceScore: Number,
    confidenceScore: Number,
    overallScore: Number,

    strengths: {
      type: [String],
      default: []
    },

    improvements: {
      type: [String],
      default: []
    },

    detailedFeedback: String,
    improvedAnswer: String,
    summary: String,

    feedback: {
      type: [String],
      default: []
    }
  },
  { _id: false }
);

// One question, its answer, and its evaluation
const questionSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: true
    },

    answer: {
      type: String,
      default: ''
    },

    score: {
      type: evaluationSchema,
      default: null
    },

    answeredAt: {
      type: Date,
      default: null
    }
  },
  { _id: false }
);

const interviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },

    role: {
      type: String,
      required: true,
      trim: true
    },

    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium'
    },

    type: {
      type: String,
      default: 'technical'
    },

    // All questions and their individual answers/evaluations
    questions: {
      type: [questionSchema],
      default: []
    },

    // Total number of questions requested
    questionCount: {
      type: Number,
      default: 1,
      min: 1,
      max: 20
    },

    // Index of the question currently being answered (starts at 0)
    currentQuestionIndex: {
      type: Number,
      default: 0,
      min: 0
    },

    // Interview progress
    status: {
      type: String,
      enum: ['in-progress', 'completed'],
      default: 'in-progress'
    },

    // Final average score after all questions are evaluated
    overallScore: {
      type: Number,
      default: null
    },

    completedAt: {
      type: Date,
      default: null
    },

    // Legacy fields retained for compatibility with existing sessions
    question: {
      type: String,
      required: true
    },

    answer: {
      type: String,
      default: ''
    },

    score: {
      type: evaluationSchema,
      default: null
    }
  },
  { timestamps: true }
);

const Interview = mongoose.model('Interview', interviewSchema);

export default Interview;
